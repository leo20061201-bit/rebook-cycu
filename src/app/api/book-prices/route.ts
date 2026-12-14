import { NextRequest, NextResponse } from "next/server";
import { validateISBN } from "@/lib/isbnCore";

export interface GoogleReferenceInfo {
  title: string;
  authors: string[];
  publisher: string | null;
  publishedDate: string | null;
  editionLabel: string | null;
  listPriceTwd: number | null;
}

export interface BookstorePriceItem {
  id: "caves" | "books" | "sanmin" | "eslite" | "kingstone" | "momo";
  name: string;
  subtitle: string;
  price: number | null;
  listPrice: number | null;
  discountText: string | null;
  url: string;
  status: "live" | "fallback";
  isLowest: boolean;
  matchedTitle?: string | null;
  matchedEdition?: string | null;
  editionMatch?: "exact" | "possible_mismatch" | "unknown";
  matchConfidence?: "high" | "medium" | "low";
  mismatchReason?: string | null;
}

interface ParsedStoreResult {
  price: number | null;
  listPrice: number | null;
  productUrl: string;
  matchedTitle?: string | null;
}

interface StoreConfig {
  id: BookstorePriceItem["id"];
  name: string;
  subtitle: string;
  buildSearchUrl: (query: string) => string;
  parseHtml: (html: string, searchUrl: string) => ParsedStoreResult;
}

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
};

function sanitizePrice(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(num) || num < 50 || num > 15000) return null;
  return Math.round(num);
}

function extractDiscountText(
  price: number | null,
  listPrice: number | null
): string | null {
  if (!price || !listPrice || listPrice <= price) return null;
  const pct = Math.round((price / listPrice) * 100);
  if (pct <= 0 || pct >= 100) return null;
  return pct % 10 === 0 ? `${pct / 10}折` : `${pct}折`;
}

function extractFirstValidPrice(
  html: string,
  patterns: RegExp[]
): number | null {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const parsed = sanitizePrice(match[1]);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function decodeHtmlText(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

function extractEditionNumber(text: string): string | null {
  const cnNumMap: Record<string, string> = {
    一: "1",
    二: "2",
    三: "3",
    四: "4",
    五: "5",
    六: "6",
    七: "7",
    八: "8",
    九: "9",
    十: "10",
    十一: "11",
    十二: "12",
    十三: "13",
    十四: "14",
    十五: "15",
  };
  const cnMatch = text.match(/第\s*([一二三四五六七八九十]+|\d+)\s*版/);
  if (cnMatch?.[1]) {
    return cnNumMap[cnMatch[1]] ?? cnMatch[1];
  }
  const enMatch = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:ed\.?|edition)\b/i);
  if (enMatch?.[1]) return enMatch[1];
  return null;
}

function extractEditionLabel(text: string): string | null {
  const parts: string[] = [];
  const num = extractEditionNumber(text);
  if (num) parts.push(`第 ${num} 版`);
  if (/global\s*edition|international\s*edition|國際版/i.test(text)) {
    parts.push("國際版");
  }
  if (/中譯本|中文版|翻譯本/.test(text)) {
    parts.push("中文版");
  }
  if (/解答|題解|習題|solution/i.test(text)) {
    parts.push("題解/習題本");
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function evaluateMatchConsistency(params: {
  expectedTitle: string;
  expectedEdition: string;
  matchedTitle: string | null;
  isIsbnQuery: boolean;
  hasPrice: boolean;
}): {
  matchedEdition: string | null;
  editionMatch: "exact" | "possible_mismatch" | "unknown";
  matchConfidence: "high" | "medium" | "low";
  mismatchReason: string | null;
} {
  const { expectedTitle, expectedEdition, matchedTitle, isIsbnQuery, hasPrice } =
    params;
  if (!hasPrice) {
    return {
      matchedEdition: null,
      editionMatch: "unknown",
      matchConfidence: "low",
      mismatchReason: null,
    };
  }

  const matchedEdition = matchedTitle ? extractEditionLabel(matchedTitle) : null;
  const expectedEdNum = extractEditionNumber(`${expectedTitle} ${expectedEdition}`);
  const matchedEdNum = matchedTitle ? extractEditionNumber(matchedTitle) : null;

  if (expectedEdNum && matchedEdNum && expectedEdNum !== matchedEdNum) {
    return {
      matchedEdition,
      editionMatch: "possible_mismatch",
      matchConfidence: "low",
      mismatchReason: `版次不同（目標為第 ${expectedEdNum} 版，書店結果為第 ${matchedEdNum} 版）`,
    };
  }

  if (
    matchedTitle &&
    /解答|題解|solution/i.test(matchedTitle) &&
    !/解答|題解|solution/i.test(expectedTitle)
  ) {
    return {
      matchedEdition,
      editionMatch: "possible_mismatch",
      matchConfidence: "low",
      mismatchReason: "書店結果疑為題解／習題本，非主課本",
    };
  }

  if (isIsbnQuery) {
    return {
      matchedEdition,
      editionMatch: "exact",
      matchConfidence: "high",
      mismatchReason: null,
    };
  }

  return {
    matchedEdition,
    editionMatch:
      expectedEdNum && matchedEdNum && expectedEdNum === matchedEdNum
        ? "exact"
        : "unknown",
    matchConfidence: matchedTitle ? "medium" : "low",
    mismatchReason: null,
  };
}

const STORE_CONFIGS: StoreConfig[] = [
  {
    id: "caves",
    name: "敦煌書局",
    subtitle: "大學原文教科書主力",
    buildSearchUrl: (q) =>
      `https://www.cavesbooks.com.tw/search?q=${encodeURIComponent(q)}`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /price:\s*([\d,]{2,5})/i,
        /優惠價[^0-9]{0,20}([\d,]{2,5})/,
        /售價[^0-9]{0,20}([\d,]{2,5})/,
        /NT\$\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(html, [
        /定價[^0-9]{0,20}([\d,]{2,5})/,
      ]);
      const prodMatch = html.match(
        /href=["'](\/zh\/Shop\/[^"']+\/Goods\/[^"']+)["']/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch
          ? `https://www.cavesbooks.com.tw${prodMatch[1]}`
          : searchUrl,
      };
    },
  },
  {
    id: "books",
    name: "博客來",
    subtitle: "圖書庫存最齊全",
    buildSearchUrl: (q) =>
      `https://search.books.com.tw/search/query/key/${encodeURIComponent(q)}/cat/all`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /優惠價[^0-9]{0,30}<strong>([\d,]{2,5})<\/strong>/i,
        /<b>([\d,]{2,5})<\/b>\s*元/,
        /"price"\s*:\s*"?([\d,]{2,5})"?/i,
      ]);
      const listPrice = extractFirstValidPrice(html, [
        /定價[^0-9]{0,25}([\d,]{2,5})\s*元/,
      ]);
      const prodMatch = html.match(
        /href=["'](https?:\/\/www\.books\.com\.tw\/products\/[^"']+)["'][^>]*title=["']([^"']+)["']/i
      ) ?? html.match(
        /href=["'](https?:\/\/www\.books\.com\.tw\/products\/[^"']+)["']/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch ? prodMatch[1] : searchUrl,
        matchedTitle: decodeHtmlText(prodMatch?.[2]),
      };
    },
  },
  {
    id: "sanmin",
    name: "三民網路書店",
    subtitle: "大專教科書／參考書",
    buildSearchUrl: (q) =>
      `https://www.sanmin.com.tw/search/index?ct=K&qu=${encodeURIComponent(q)}`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /優惠價[^0-9]{0,25}([\d,]{2,5})/,
        /NT\$\s*([\d,]{2,5})/i,
        /class=["'][^"']*price[^"']*["'][^>]*>\s*\$?\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(html, [
        /定價[^0-9]{0,20}([\d,]{2,5})/,
      ]);
      const prodMatch = html.match(
        /href=["'](\/product\/index\/[^"']+)["'][^>]*title=["']([^"']+)["']/i
      ) ?? html.match(
        /href=["'](\/product\/index\/[^"']+)["'][^>]*>([\s\S]{2,120}?)<\/a>/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch
          ? `https://www.sanmin.com.tw${prodMatch[1]}`
          : searchUrl,
        matchedTitle: decodeHtmlText(prodMatch?.[2]),
      };
    },
  },
  {
    id: "eslite",
    name: "誠品線上",
    subtitle: "中文／外文圖書",
    buildSearchUrl: (q) =>
      `https://www.eslite.com/Search?keyword=${encodeURIComponent(q)}`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /"price"\s*:\s*"?([\d,]{2,5})"?/i,
        /NT\$\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(html, [
        /"listPrice"\s*:\s*"?([\d,]{2,5})"?/i,
      ]);
      return { price, listPrice, productUrl: searchUrl };
    },
  },
  {
    id: "kingstone",
    name: "金石堂",
    subtitle: "中文教科書／暢銷書",
    buildSearchUrl: (q) =>
      `https://www.kingstone.com.tw/search/key/${encodeURIComponent(q)}`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /優惠價[^0-9]{0,25}([\d,]{2,5})/,
        /class=["'][^"']*saleprice[^"']*["'][^>]*>[^0-9]*([\d,]{2,5})/i,
        /NT\$\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(html, [
        /定價[^0-9]{0,20}([\d,]{2,5})/,
      ]);
      const prodMatch = html.match(
        /href=["'](\/basic\/[^"']+)["']/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch
          ? `https://www.kingstone.com.tw${prodMatch[1]}`
          : searchUrl,
      };
    },
  },
  {
    id: "momo",
    name: "momo購物網",
    subtitle: "折價券／快速到貨",
    buildSearchUrl: (q) =>
      `https://www.momoshop.com.tw/search/searchShop.jsp?keyword=${encodeURIComponent(q)}`,
    parseHtml: (html, searchUrl) => {
      const price = extractFirstValidPrice(html, [
        /"price"\s*:\s*"?([\d,]{2,5})"?/i,
        /class=["'][^"']*price[^"']*["'][^>]*>\s*\$?\s*([\d,]{2,5})/i,
        /\$\s*([\d,]{2,5})/,
      ]);
      return { price, listPrice: null, productUrl: searchUrl };
    },
  },
];

function buildFallbackItem(
  config: StoreConfig,
  searchUrl: string
): BookstorePriceItem {
  return {
    id: config.id,
    name: config.name,
    subtitle: config.subtitle,
    price: null,
    listPrice: null,
    discountText: null,
    url: searchUrl,
    status: "fallback",
    isLowest: false,
    matchedTitle: null,
    matchedEdition: null,
    editionMatch: "unknown",
    matchConfidence: "low",
    mismatchReason: null,
  };
}

function extractProductDetailFromHtml(html: string): {
  title: string | null;
  price: number | null;
  listPrice: number | null;
} {
  let title: string | null = null;
  let price: number | null = null;
  let listPrice: number | null = null;

  // 1. 嘗試解析 JSON-LD
  const ldMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]) as Record<string, unknown>;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of items) {
        if (!node || typeof node !== "object") continue;
        const n = node as Record<string, unknown>;
        if (typeof n.name === "string" && !title) {
          title = decodeHtmlText(n.name);
        }
        const offers = n.offers as Record<string, unknown> | undefined;
        if (offers && typeof offers === "object") {
          const rawP = String(offers.price ?? offers.lowPrice ?? "");
          const p = sanitizePrice(rawP);
          if (p !== null && price === null) price = p;
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  // 2. og:title / <h1> 備援
  if (!title) {
    const ogMatch = html.match(
      /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i
    );
    const h1Match = html.match(/<h1[^>]*>([\s\S]{2,140}?)<\/h1>/i);
    title = decodeHtmlText(ogMatch?.[1] ?? h1Match?.[1]);
  }

  // 3. 台灣書店常見定價／優惠價樣式
  if (price === null) {
    price = extractFirstValidPrice(html, [
      /優惠價[^0-9]{0,30}(?:<[^>]+>)*\s*([\d,]{2,5})/,
      /售價[^0-9]{0,20}([\d,]{2,5})/,
      /NT\$\s*([\d,]{2,5})/i,
    ]);
  }
  if (listPrice === null) {
    listPrice = extractFirstValidPrice(html, [
      /定價[^0-9]{0,25}(?:<[^>]+>)*\s*([\d,]{2,5})/,
    ]);
  }

  return { title, price, listPrice };
}

async function fetchEsliteJsonApi(query: string): Promise<ParsedStoreResult | null> {
  try {
    const apiUrl = `https://athena.eslite.com/api/v1/search?q=${encodeURIComponent(
      query
    )}&final_price=0,&pageNo=1&pageSize=3`;
    const res = await fetch(apiUrl, {
      headers: {
        ...BROWSER_HEADERS,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hits?: {
        hit?: Array<{
          fields?: {
            name?: string;
            final_price?: number;
            retail_price?: number;
            eslite_sn?: string;
          };
        }>;
      };
    };
    const first = data.hits?.hit?.[0]?.fields;
    if (!first?.name) return null;
    const price = sanitizePrice(String(first.final_price ?? ""));
    const listPrice = sanitizePrice(String(first.retail_price ?? ""));
    return {
      price,
      listPrice,
      matchedTitle: first.name,
      productUrl: first.eslite_sn
        ? `https://www.eslite.com/product/${first.eslite_sn}`
        : `https://www.eslite.com/Search?keyword=${encodeURIComponent(query)}`,
    };
  } catch {
    return null;
  }
}

async function fetchGoogleReference(
  isbn13: string | null,
  rawTitle: string,
  rawAuthor: string
): Promise<GoogleReferenceInfo | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const q = isbn13
    ? `isbn:${isbn13}`
    : [rawTitle, rawAuthor.split(/[/,、]/)[0]?.trim()].filter(Boolean).join(" ");
  if (!q) return null;

  try {
    const url = new URL("https://www.googleapis.com/books/v1/volumes");
    url.searchParams.set("q", q);
    url.searchParams.set("maxResults", "1");
    if (apiKey) url.searchParams.set("key", apiKey);

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: Array<{
        volumeInfo?: {
          title?: string;
          subtitle?: string;
          authors?: string[];
          publisher?: string;
          publishedDate?: string;
        };
        saleInfo?: {
          listPrice?: { amount?: number; currencyCode?: string };
        };
      }>;
    };
    const item = data.items?.[0];
    if (!item?.volumeInfo?.title) return null;

    const fullTitle = item.volumeInfo.subtitle
      ? `${item.volumeInfo.title}: ${item.volumeInfo.subtitle}`
      : item.volumeInfo.title;
    const listPriceTwd =
      item.saleInfo?.listPrice?.currencyCode === "TWD" &&
      typeof item.saleInfo.listPrice.amount === "number"
        ? Math.round(item.saleInfo.listPrice.amount)
        : null;

    return {
      title: fullTitle,
      authors: item.volumeInfo.authors ?? [],
      publisher: item.volumeInfo.publisher ?? null,
      publishedDate: item.volumeInfo.publishedDate ?? null,
      editionLabel: extractEditionLabel(fullTitle),
      listPriceTwd,
    };
  } catch {
    return null;
  }
}

async function querySingleStore(
  config: StoreConfig,
  query: string,
  expectedTitle: string,
  expectedEdition: string,
  isIsbnQuery: boolean
): Promise<BookstorePriceItem> {
  const searchUrl = config.buildSearchUrl(query);
  try {
    if (config.id === "eslite") {
      const apiHit = await fetchEsliteJsonApi(query);
      if (apiHit && apiHit.price !== null) {
        const matchInfo = evaluateMatchConsistency({
          expectedTitle,
          expectedEdition,
          matchedTitle: apiHit.matchedTitle ?? null,
          isIsbnQuery,
          hasPrice: true,
        });
        return {
          id: config.id,
          name: config.name,
          subtitle: config.subtitle,
          price: apiHit.price,
          listPrice: apiHit.listPrice,
          discountText: extractDiscountText(apiHit.price, apiHit.listPrice),
          url: apiHit.productUrl,
          status: "live",
          isLowest: false,
          matchedTitle: apiHit.matchedTitle ?? null,
          matchedEdition: matchInfo.matchedEdition,
          editionMatch: matchInfo.editionMatch,
          matchConfidence: matchInfo.matchConfidence,
          mismatchReason: matchInfo.mismatchReason,
        };
      }
    }

    const res = await fetch(searchUrl, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });

    if (!res.ok) {
      return buildFallbackItem(config, searchUrl);
    }

    const html = await res.text();
    const parsed = config.parseHtml(html, searchUrl);

    // 步驟 2：若已命中單一商品頁 URL，但缺標題或價格，進一步抓取商品詳情頁補齊
    if (
      parsed.productUrl !== searchUrl &&
      (!parsed.matchedTitle || parsed.price === null || parsed.listPrice === null)
    ) {
      try {
        const detailRes = await fetch(parsed.productUrl, {
          headers: BROWSER_HEADERS,
          signal: AbortSignal.timeout(3500),
          cache: "no-store",
        });
        if (detailRes.ok) {
          const detailHtml = await detailRes.text();
          const detail = extractProductDetailFromHtml(detailHtml);
          if (!parsed.matchedTitle && detail.title) {
            parsed.matchedTitle = detail.title;
          }
          if (parsed.price === null && detail.price !== null) {
            parsed.price = detail.price;
          }
          if (parsed.listPrice === null && detail.listPrice !== null) {
            parsed.listPrice = detail.listPrice;
          }
        }
      } catch {
        // ignore secondary detail fetch timeout
      }
    }

    const matchInfo = evaluateMatchConsistency({
      expectedTitle,
      expectedEdition,
      matchedTitle: parsed.matchedTitle ?? null,
      isIsbnQuery,
      hasPrice: parsed.price !== null,
    });

    return {
      id: config.id,
      name: config.name,
      subtitle: config.subtitle,
      price: parsed.price,
      listPrice: parsed.listPrice,
      discountText: extractDiscountText(parsed.price, parsed.listPrice),
      url: parsed.productUrl,
      status: parsed.price !== null ? "live" : "fallback",
      isLowest: false,
      matchedTitle: parsed.matchedTitle ?? null,
      matchedEdition: matchInfo.matchedEdition,
      editionMatch: matchInfo.editionMatch,
      matchConfidence: matchInfo.matchConfidence,
      mismatchReason: matchInfo.mismatchReason,
    };
  } catch {
    return buildFallbackItem(config, searchUrl);
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawIsbn = searchParams.get("isbn")?.trim() ?? "";
  const rawTitle = searchParams.get("title")?.trim() ?? "";
  const rawEdition = searchParams.get("edition")?.trim() ?? "";
  const rawAuthor = searchParams.get("author")?.trim() ?? "";

  const isbnCheck = rawIsbn ? validateISBN(rawIsbn) : null;
  const isIsbnQuery = Boolean(isbnCheck?.valid && isbnCheck.isbn13);
  const titleQuery = [rawTitle, rawAuthor.split(/[/,、]/)[0]?.trim(), rawEdition]
    .filter(Boolean)
    .join(" ")
    .trim();
  const query =
    (isbnCheck?.valid && isbnCheck.isbn13) || titleQuery || rawTitle || rawIsbn;

  if (!query) {
    return NextResponse.json(
      { error: "請提供 isbn 或 title 查詢參數", items: [], lowestPrice: null },
      { status: 400 }
    );
  }

  const [settled, googleReference] = await Promise.all([
    Promise.allSettled(
      STORE_CONFIGS.map((store) =>
        querySingleStore(store, query, rawTitle, rawEdition, isIsbnQuery)
      )
    ),
    fetchGoogleReference(
      isbnCheck?.valid ? isbnCheck.isbn13 : null,
      rawTitle,
      rawAuthor
    ),
  ]);

  const items: BookstorePriceItem[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const cfg = STORE_CONFIGS[idx];
    return buildFallbackItem(cfg, cfg.buildSearchUrl(query));
  });

  // 依「版次相符優先」與「數值價格由低到高」排序；無即時標價者排於後方
  items.sort((a, b) => {
    if (a.price !== null && b.price !== null) {
      const aMismatch = a.editionMatch === "possible_mismatch" ? 1 : 0;
      const bMismatch = b.editionMatch === "possible_mismatch" ? 1 : 0;
      if (aMismatch !== bMismatch) return aMismatch - bMismatch;
      return a.price - b.price;
    }
    if (a.price !== null) return -1;
    if (b.price !== null) return 1;
    return 0;
  });

  // 優先取版次未衝突的最低價作為全網最低價基準
  const lowestItem =
    items.find(
      (item) => item.price !== null && item.editionMatch !== "possible_mismatch"
    ) ??
    items.find((item) => item.price !== null) ??
    null;
  if (lowestItem) {
    lowestItem.isLowest = true;
  }

  return NextResponse.json({
    query,
    isbn13: isbnCheck?.valid ? isbnCheck.isbn13 : null,
    expectedEdition: rawEdition || null,
    googleReference,
    lowestPrice: lowestItem?.price ?? null,
    lowestStoreName: lowestItem?.name ?? null,
    hasEditionMismatch: items.some(
      (i) => i.editionMatch === "possible_mismatch"
    ),
    liveCount: items.filter((i) => i.status === "live").length,
    items,
  });
}
