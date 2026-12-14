import { NextRequest, NextResponse } from "next/server";
import { validateISBN } from "@/lib/isbnCore";

export type BookstoreId = "tenlong" | "sanmin" | "caves" | "books" | "eslite";

export interface GoogleReferenceInfo {
  title: string;
  authors: string[];
  publisher: string | null;
  publishedDate: string | null;
  editionLabel: string | null;
  listPriceTwd: number | null;
}

export interface BookstorePriceItem {
  id: BookstoreId;
  name: string;
  subtitle: string;
  price: number | null;
  listPrice: number | null;
  discountText: string | null;
  url: string;
  searchFallbackUrl: string;
  linkType: "direct" | "search";
  status: "live" | "fallback";
  isLowest: boolean;
  includedInAverage: boolean;
  matchedTitle?: string | null;
  matchedEdition?: string | null;
  editionMatch?: "exact" | "possible_mismatch" | "unknown";
  matchConfidence?: "high" | "medium" | "low";
  mismatchReason?: string | null;
}

export interface BookPriceSummary {
  averagePrice: number | null;
  lowestPrice: number | null;
  lowestStoreName: string | null;
  highestPrice: number | null;
  validPriceCount: number;
  excludedOutlierCount: number;
  hasEditionMismatch: boolean;
  statusMessage: string;
}

export interface BookPricesApiResponse {
  query: string;
  queryType: "isbn13" | "title";
  isbn13: string | null;
  cleanedTitle: string | null;
  expectedEdition: string | null;
  cached: boolean;
  fetchedAt: string;
  summary: BookPriceSummary;
  googleReference: GoogleReferenceInfo | null;
  lowestPrice: number | null;
  lowestStoreName: string | null;
  hasEditionMismatch: boolean;
  liveCount: number;
  items: BookstorePriceItem[];
}

interface ParsedStoreResult {
  price: number | null;
  listPrice: number | null;
  directUrl: string | null;
  matchedTitle?: string | null;
}

interface StoreConfig {
  id: BookstoreId;
  name: string;
  subtitle: string;
  buildSearchUrl: (q: string) => string;
  parseSearchHtml: (
    html: string,
    query: string,
    cleanedTitle: string
  ) => ParsedStoreResult;
}

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
};

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const priceCache = new Map<
  string,
  { expiresAt: number; payload: BookPricesApiResponse }
>();

function sanitizePrice(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw.replace(/,/g, "").trim());
  if (!Number.isFinite(num) || num < 80 || num > 12000) return null;
  return Math.round(num);
}

function cleanTitleForSearch(raw: string): string {
  const withoutParens = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/（[^）]*）/g, " ")
    .replace(/第\s*[一二三四五六七八九十\d]+\s*版/g, " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s*(?:ed\.?|edition)\b/gi, " ")
    .replace(/\b\d+\s*\/\s*e\b/gi, " ");
  const mainSegment = withoutParens.split(/[:：|｜]/)[0] ?? withoutParens;
  const normalized = mainSegment.replace(/\s+/g, " ").trim();
  if (normalized.length > 36) {
    return normalized.slice(0, 36).trim();
  }
  return normalized || raw.trim();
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
    .replace(/&nbsp;/g, " ")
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
  if (cnMatch?.[1]) return cnNumMap[cnMatch[1]] ?? cnMatch[1];

  const slashEdMatch = text.match(/\b(\d{1,2})\s*\/\s*e\b/i);
  if (slashEdMatch?.[1]) return slashEdMatch[1];

  const enMatch = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:ed\.?|edition)\b/i
  );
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
  const expectedEdNum = extractEditionNumber(
    `${expectedTitle} ${expectedEdition}`
  );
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

function extractProductDetailFromHtml(html: string): {
  title: string | null;
  price: number | null;
  listPrice: number | null;
} {
  let title: string | null = null;
  let price: number | null = null;
  let listPrice: number | null = null;

  const ldMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]) as Record<string, unknown>;
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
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

  if (!title) {
    const ogMatch = html.match(
      /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i
    );
    const h1Match = html.match(/<h1[^>]*>([\s\S]{2,160}?)<\/h1>/i);
    title = decodeHtmlText(ogMatch?.[1] ?? h1Match?.[1]);
  }

  if (price === null) {
    price = extractFirstValidPrice(html, [
      /優惠價[^0-9]{0,30}(?:<[^>]+>)*\s*([\d,]{2,5})/,
      /特價[^0-9]{0,25}(?:<[^>]+>)*\s*([\d,]{2,5})/,
      /售價[^0-9]{0,25}(?:<[^>]+>)*\s*([\d,]{2,5})/,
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

function htmlContainsTarget(
  html: string,
  query: string,
  cleanedTitle: string
): boolean {
  if (/^\d{13}$/.test(query) && html.includes(query)) return true;
  const anchor = cleanedTitle.slice(0, Math.min(4, cleanedTitle.length));
  return anchor.length >= 2 && html.toLowerCase().includes(anchor.toLowerCase());
}

const STORE_CONFIGS: StoreConfig[] = [
  {
    id: "tenlong",
    name: "天瓏網路書店",
    subtitle: "資工／理工／大專教科書",
    buildSearchUrl: (q) =>
      `https://www.tenlong.com.tw/search?keyword=${encodeURIComponent(q)}`,
    parseSearchHtml: (html) => {
      // 僅匹配主結果區塊中的 /products/... 商品連結，不猜測網址
      const linkMatch =
        html.match(
          /href=["'](\/products\/[^"'?]+)(?:\?[^"']*)?["'][^>]*>[\s\S]{0,240}?alt=["']([^"']+)["']/i
        ) ?? html.match(/href=["'](\/products\/[^"'?]+)(?:\?[^"']*)?["']/i);
      const rawPath = linkMatch?.[1] ?? null;
      const directUrl = rawPath ? `https://www.tenlong.com.tw${rawPath}` : null;
      const matchedTitle = linkMatch?.[2]
        ? decodeHtmlText(linkMatch[2].replace(/-cover$/i, ""))
        : null;

      let price: number | null = null;
      let listPrice: number | null = null;
      if (rawPath) {
        const idx = html.indexOf(rawPath);
        const snippet = idx >= 0 ? html.slice(idx, idx + 900) : html;
        price = extractFirstValidPrice(snippet, [
          /class=["'][^"']*price[^"']*["'][^>]*>[^0-9]{0,12}\$?\s*([\d,]{2,5})/i,
          /\$\s*([\d,]{2,5})/,
        ]);
        listPrice = extractFirstValidPrice(snippet, [
          /定價[^0-9]{0,20}([\d,]{2,5})/,
        ]);
      }

      return { price, listPrice, directUrl, matchedTitle };
    },
  },
  {
    id: "sanmin",
    name: "三民網路書店",
    subtitle: "大專中文／原文教科書",
    buildSearchUrl: (q) =>
      `https://www.sanmin.com.tw/search/index/?ct=K&qu=${encodeURIComponent(q)}`,
    parseSearchHtml: (html) => {
      // 限定從主搜尋結果卡片擷取，避開側邊欄推薦或 JS 樣板字元
      const cardMatch = html.match(
        /<div[^>]+class=["'][^"']*Title[^"']*["'][^>]*>[\s\S]{0,200}?href=["']((?:https?:\/\/www\.sanmin\.com\.tw)?\/product\/index\/\d+[^"']*)["'][^>]*>([\s\S]{0,1400})/i
      );
      if (!cardMatch) {
        return { price: null, listPrice: null, directUrl: null, matchedTitle: null };
      }
      const rawUrl = cardMatch[1];
      const directUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `https://www.sanmin.com.tw${rawUrl}`;
      const block = cardMatch[2];
      const h3Match = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      const matchedTitle = decodeHtmlText(h3Match?.[1]);

      const price = extractFirstValidPrice(block, [
        /優惠價[^0-9]{0,25}([\d,]{2,5})/,
        /售價[^0-9]{0,25}([\d,]{2,5})/,
        /NT\$\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(block, [
        /定價[^0-9]{0,25}([\d,]{2,5})/,
      ]);

      return { price, listPrice, directUrl, matchedTitle };
    },
  },
  {
    id: "caves",
    name: "敦煌書局",
    subtitle: "大學原文／英語教材主力",
    buildSearchUrl: (q) =>
      `https://www.cavesbooks.com.tw/search?q=${encodeURIComponent(q)}`,
    parseSearchHtml: (html, query, cleanedTitle) => {
      // 敦煌全站導覽列含 /Goods，必須確認搜尋頁包含目標 ISBN 或書名且匹配具體商品連結
      if (!htmlContainsTarget(html, query, cleanedTitle)) {
        return { price: null, listPrice: null, directUrl: null, matchedTitle: null };
      }
      const prodMatch = html.match(
        /href=["']((?:https?:\/\/www\.cavesbooks\.com\.tw)?\/zh\/Shop\/[^"']+\/Goods\/(?:Detail[^"']*|\d+[^"']*))["']/i
      );
      if (!prodMatch) {
        return { price: null, listPrice: null, directUrl: null, matchedTitle: null };
      }
      const rawUrl = prodMatch[1];
      const directUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `https://www.cavesbooks.com.tw${rawUrl}`;
      const idx = html.indexOf(rawUrl);
      const snippet = idx >= 0 ? html.slice(Math.max(0, idx - 200), idx + 800) : "";

      const price = extractFirstValidPrice(snippet, [
        /優惠價[^0-9]{0,20}([\d,]{2,5})/,
        /售價[^0-9]{0,20}([\d,]{2,5})/,
        /NT\$\s*([\d,]{2,5})/i,
      ]);
      const listPrice = extractFirstValidPrice(snippet, [
        /定價[^0-9]{0,20}([\d,]{2,5})/,
      ]);
      return { price, listPrice, directUrl, matchedTitle: null };
    },
  },
  {
    id: "books",
    name: "博客來",
    subtitle: "圖書庫存最齊全",
    buildSearchUrl: (q) =>
      `https://search.books.com.tw/search/query/key/${encodeURIComponent(q)}/cat/all`,
    parseSearchHtml: (html) => {
      const prodMatch =
        html.match(
          /href=["'](https?:\/\/www\.books\.com\.tw\/products\/[A-Za-z0-9]+[^"']*)["'][^>]*title=["']([^"']+)["']/i
        ) ??
        html.match(
          /href=["'](https?:\/\/www\.books\.com\.tw\/products\/[A-Za-z0-9]+[^"']*)["']/i
        );
      if (!prodMatch) {
        return { price: null, listPrice: null, directUrl: null, matchedTitle: null };
      }
      const directUrl = prodMatch[1].split("?")[0];
      const idx = html.indexOf(prodMatch[1]);
      const snippet = idx >= 0 ? html.slice(idx, idx + 900) : html;
      const price = extractFirstValidPrice(snippet, [
        /優惠價[^0-9]{0,30}<strong>([\d,]{2,5})<\/strong>/i,
        /<b>([\d,]{2,5})<\/b>\s*元/,
        /"price"\s*:\s*"?([\d,]{2,5})"?/i,
      ]);
      const listPrice = extractFirstValidPrice(snippet, [
        /定價[^0-9]{0,25}([\d,]{2,5})\s*元/,
      ]);
      return {
        price,
        listPrice,
        directUrl,
        matchedTitle: decodeHtmlText(prodMatch[2]),
      };
    },
  },
  {
    id: "eslite",
    name: "誠品線上",
    subtitle: "中文／外文圖書",
    buildSearchUrl: (q) =>
      `https://www.eslite.com/Search?keyword=${encodeURIComponent(q)}`,
    parseSearchHtml: () => ({
      price: null,
      listPrice: null,
      directUrl: null,
      matchedTitle: null,
    }),
  },
];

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
    if (!first?.name || !first.eslite_sn) return null;
    return {
      price: sanitizePrice(String(first.final_price ?? "")),
      listPrice: sanitizePrice(String(first.retail_price ?? "")),
      matchedTitle: first.name,
      directUrl: `https://www.eslite.com/product/${first.eslite_sn}`,
    };
  } catch {
    return null;
  }
}

async function fetchBooksViaGoogleCse(
  query: string
): Promise<ParsedStoreResult | null> {
  const apiKey =
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!apiKey || !cx) return null;

  try {
    const url = new URL("https://www.googleapis.com/customsearch/v1");
    url.searchParams.set("key", apiKey);
    url.searchParams.set("cx", cx);
    url.searchParams.set("q", `site:books.com.tw/products ${query}`);
    url.searchParams.set("num", "3");

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: Array<{ link?: string; title?: string; snippet?: string }>;
    };
    const hit = data.items?.find((item) =>
      /^https?:\/\/www\.books\.com\.tw\/products\/[A-Za-z0-9]+/i.test(
        item.link ?? ""
      )
    );
    if (!hit?.link) return null;

    const snippet = hit.snippet ?? "";
    const price = extractFirstValidPrice(snippet, [
      /優惠價[^0-9]{0,15}([\d,]{2,5})\s*元/,
      /NT\$\s*([\d,]{2,5})/i,
      /([\d,]{2,5})\s*元/,
    ]);
    const listPrice = extractFirstValidPrice(snippet, [
      /定價[^0-9]{0,15}([\d,]{2,5})\s*元/,
    ]);
    const cleaned = hit.title
      ? hit.title.replace(/\s*[-|｜]\s*博客來.*$/, "").trim()
      : null;

    return {
      price,
      listPrice,
      directUrl: hit.link.split("?")[0],
      matchedTitle: cleaned,
    };
  } catch {
    return null;
  }
}

async function fetchGoogleReference(
  isbn13: string | null,
  cleanedTitle: string,
  rawAuthor: string
): Promise<GoogleReferenceInfo | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const q = isbn13
    ? `isbn:${isbn13}`
    : [cleanedTitle, rawAuthor.split(/[/,、]/)[0]?.trim()]
        .filter(Boolean)
        .join(" ");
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

function buildFallbackItem(
  config: StoreConfig,
  searchFallbackUrl: string
): BookstorePriceItem {
  return {
    id: config.id,
    name: config.name,
    subtitle: config.subtitle,
    price: null,
    listPrice: null,
    discountText: null,
    url: searchFallbackUrl,
    searchFallbackUrl,
    linkType: "search",
    status: "fallback",
    isLowest: false,
    includedInAverage: false,
    matchedTitle: null,
    matchedEdition: null,
    editionMatch: "unknown",
    matchConfidence: "low",
    mismatchReason: null,
  };
}

async function querySingleStore(
  config: StoreConfig,
  query: string,
  searchFallbackQuery: string,
  expectedTitle: string,
  cleanedTitle: string,
  expectedEdition: string,
  isIsbnQuery: boolean
): Promise<BookstorePriceItem> {
  const searchUrl = config.buildSearchUrl(query);
  const searchFallbackUrl = config.buildSearchUrl(searchFallbackQuery);

  try {
    let parsed: ParsedStoreResult | null = null;

    if (config.id === "eslite") {
      parsed = await fetchEsliteJsonApi(query);
    } else {
      const res = await fetch(searchUrl, {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      });

      if (res.ok) {
        const html = await res.text();
        parsed = config.parseSearchHtml(html, query, cleanedTitle);
      } else if (config.id === "books") {
        parsed = await fetchBooksViaGoogleCse(query);
      }
    }

    if (!parsed) {
      return buildFallbackItem(config, searchFallbackUrl);
    }

    // 僅在取得經過驗證的商品直達網址時，二次抓取商品頁補齊真實售價／標題
    if (
      parsed.directUrl &&
      (!parsed.matchedTitle || parsed.price === null || parsed.listPrice === null)
    ) {
      try {
        const detailRes = await fetch(parsed.directUrl, {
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
        } else if (detailRes.status === 404) {
          // 直達網址無效時立即退回站內搜尋連結
          parsed.directUrl = null;
          parsed.price = null;
        }
      } catch {
        // 保留既有搜尋頁取得的直達網址或價格
      }
    }

    const matchInfo = evaluateMatchConsistency({
      expectedTitle,
      expectedEdition,
      matchedTitle: parsed.matchedTitle ?? null,
      isIsbnQuery,
      hasPrice: parsed.price !== null,
    });

    const verifiedDirectUrl = parsed.directUrl;
    const finalUrl = verifiedDirectUrl ?? searchFallbackUrl;

    return {
      id: config.id,
      name: config.name,
      subtitle: config.subtitle,
      price: parsed.price,
      listPrice: parsed.listPrice,
      discountText: extractDiscountText(parsed.price, parsed.listPrice),
      url: finalUrl,
      searchFallbackUrl,
      linkType: verifiedDirectUrl ? "direct" : "search",
      status: parsed.price !== null ? "live" : "fallback",
      isLowest: false,
      includedInAverage: false,
      matchedTitle: parsed.matchedTitle ?? null,
      matchedEdition: matchInfo.matchedEdition,
      editionMatch: matchInfo.editionMatch,
      matchConfidence: matchInfo.matchConfidence,
      mismatchReason: matchInfo.mismatchReason,
    };
  } catch {
    return buildFallbackItem(config, searchFallbackUrl);
  }
}

function finalizePricesAndSummary(
  items: BookstorePriceItem[]
): BookPriceSummary {
  const candidates = items.filter(
    (item) => item.price !== null && item.editionMatch !== "possible_mismatch"
  );

  let excludedOutlierCount = 0;
  let validItems = candidates;

  // 當有效價格 >= 3 筆時，使用中位數 ±60% 剔除極端異常值
  if (candidates.length >= 3) {
    const sorted = [...candidates]
      .map((i) => i.price as number)
      .sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 1
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;

    validItems = candidates.filter((item) => {
      const p = item.price as number;
      const isOutlier = p < median * 0.4 || p > median * 1.6;
      if (isOutlier) excludedOutlierCount += 1;
      return !isOutlier;
    });
  }

  const validIdSet = new Set(validItems.map((i) => i.id));
  for (const item of items) {
    item.includedInAverage = validIdSet.has(item.id);
  }

  // 排序：納入均價之低價優先 ➔ 其他有標價者 ➔ 僅備援搜尋連結者
  items.sort((a, b) => {
    if (a.includedInAverage !== b.includedInAverage) {
      return a.includedInAverage ? -1 : 1;
    }
    if (a.price !== null && b.price !== null) return a.price - b.price;
    if (a.price !== null) return -1;
    if (b.price !== null) return 1;
    if (a.linkType !== b.linkType) return a.linkType === "direct" ? -1 : 1;
    return 0;
  });

  const lowestItem =
    validItems.sort((a, b) => (a.price as number) - (b.price as number))[0] ??
    null;
  if (lowestItem) {
    lowestItem.isLowest = true;
  }

  const validPrices = validItems.map((i) => i.price as number);
  const averagePrice =
    validPrices.length > 0
      ? Math.round(validPrices.reduce((s, p) => s + p, 0) / validPrices.length)
      : null;
  const lowestPrice = validPrices.length > 0 ? Math.min(...validPrices) : null;
  const highestPrice = validPrices.length > 0 ? Math.max(...validPrices) : null;
  const hasEditionMismatch = items.some(
    (i) => i.editionMatch === "possible_mismatch"
  );

  const statusMessage =
    validPrices.length > 0 && averagePrice !== null
      ? `已取得 ${validPrices.length} 家書局有效報價，市場參考均價 NT$ ${averagePrice}`
      : "暫無網路書局即時報價，請點擊下方書局連結確認或手動輸入參考價";

  return {
    averagePrice,
    lowestPrice,
    lowestStoreName: lowestItem?.name ?? null,
    highestPrice,
    validPriceCount: validPrices.length,
    excludedOutlierCount,
    hasEditionMismatch,
    statusMessage,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawIsbn = searchParams.get("isbn")?.trim() ?? "";
  const rawTitle = searchParams.get("title")?.trim() ?? "";
  const rawEdition = searchParams.get("edition")?.trim() ?? "";
  const rawAuthor = searchParams.get("author")?.trim() ?? "";
  const bypassCache = searchParams.get("refresh") === "1";

  const isbnCheck = rawIsbn ? validateISBN(rawIsbn) : null;
  const isbn13 = isbnCheck?.valid ? isbnCheck.isbn13 : null;
  const cleanedTitle = rawTitle ? cleanTitleForSearch(rawTitle) : "";
  const query = isbn13 || cleanedTitle || rawTitle || rawIsbn;
  const queryType: "isbn13" | "title" = isbn13 ? "isbn13" : "title";

  if (!query) {
    return NextResponse.json(
      { error: "請提供 isbn 或 title 查詢參數", items: [], lowestPrice: null },
      { status: 400 }
    );
  }

  const cacheKey = `${query}|${cleanedTitle}|${rawEdition}`.toLowerCase();
  if (!bypassCache) {
    const cachedEntry = priceCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
      return NextResponse.json({
        ...cachedEntry.payload,
        cached: true,
      });
    }
  }

  // 第一輪：優先以純數字 ISBN-13（若無則以清洗後書名）並行查詢 5 大書局 + Google Books
  const [settled, googleReference] = await Promise.all([
    Promise.allSettled(
      STORE_CONFIGS.map((store) =>
        querySingleStore(
          store,
          query,
          query,
          rawTitle,
          cleanedTitle || rawTitle,
          rawEdition,
          Boolean(isbn13)
        )
      )
    ),
    fetchGoogleReference(isbn13, cleanedTitle || rawTitle, rawAuthor),
  ]);

  let items: BookstorePriceItem[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const cfg = STORE_CONFIGS[idx];
    return buildFallbackItem(cfg, cfg.buildSearchUrl(query));
  });

  // 步驟二備援：若以 ISBN 查詢後完全無即時報價，改以清洗後書名再並行查一次
  if (
    isbn13 &&
    cleanedTitle &&
    cleanedTitle.length >= 2 &&
    items.every((i) => i.price === null)
  ) {
    const titleSettled = await Promise.allSettled(
      STORE_CONFIGS.map((store) =>
        querySingleStore(
          store,
          cleanedTitle,
          isbn13,
          rawTitle,
          cleanedTitle,
          rawEdition,
          false
        )
      )
    );
    items = items.map((original, idx) => {
      const r = titleSettled[idx];
      if (r?.status === "fulfilled" && r.value.price !== null) {
        return r.value;
      }
      return original;
    });
  }

  const summary = finalizePricesAndSummary(items);
  const payload: BookPricesApiResponse = {
    query,
    queryType,
    isbn13,
    cleanedTitle: cleanedTitle || null,
    expectedEdition: rawEdition || null,
    cached: false,
    fetchedAt: new Date().toISOString(),
    summary,
    googleReference,
    lowestPrice: summary.lowestPrice,
    lowestStoreName: summary.lowestStoreName,
    hasEditionMismatch: summary.hasEditionMismatch,
    liveCount: items.filter((i) => i.status === "live").length,
    items,
  };

  if (priceCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = priceCache.keys().next().value;
    if (firstKey) priceCache.delete(firstKey);
  }
  priceCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });

  return NextResponse.json(payload);
}
