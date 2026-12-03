import { NextRequest, NextResponse } from "next/server";
import { validateISBN } from "@/lib/isbnCore";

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
}

interface StoreConfig {
  id: BookstorePriceItem["id"];
  name: string;
  subtitle: string;
  buildSearchUrl: (query: string) => string;
  parseHtml: (
    html: string,
    searchUrl: string
  ) => { price: number | null; listPrice: number | null; productUrl: string };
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
        /href=["'](https?:\/\/www\.books\.com\.tw\/products\/[^"']+)["']/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch ? prodMatch[1] : searchUrl,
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
        /href=["'](\/product\/index\/[^"']+)["']/i
      );
      return {
        price,
        listPrice,
        productUrl: prodMatch
          ? `https://www.sanmin.com.tw${prodMatch[1]}`
          : searchUrl,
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

async function querySingleStore(
  config: StoreConfig,
  query: string
): Promise<BookstorePriceItem> {
  const searchUrl = config.buildSearchUrl(query);
  try {
    const res = await fetch(searchUrl, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });

    if (!res.ok) {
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
      };
    }

    const html = await res.text();
    const parsed = config.parseHtml(html, searchUrl);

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
    };
  } catch {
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
    };
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawIsbn = searchParams.get("isbn")?.trim() ?? "";
  const rawTitle = searchParams.get("title")?.trim() ?? "";

  const isbnCheck = rawIsbn ? validateISBN(rawIsbn) : null;
  const query =
    (isbnCheck?.valid && isbnCheck.isbn13) || rawTitle || rawIsbn;

  if (!query) {
    return NextResponse.json(
      { error: "請提供 isbn 或 title 查詢參數", items: [], lowestPrice: null },
      { status: 400 }
    );
  }

  const settled = await Promise.allSettled(
    STORE_CONFIGS.map((store) => querySingleStore(store, query))
  );

  const items: BookstorePriceItem[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const cfg = STORE_CONFIGS[idx];
    return {
      id: cfg.id,
      name: cfg.name,
      subtitle: cfg.subtitle,
      price: null,
      listPrice: null,
      discountText: null,
      url: cfg.buildSearchUrl(query),
      status: "fallback",
      isLowest: false,
    };
  });

  // 依抓到的數值價格由低到高排序；無即時標價者排於後方
  items.sort((a, b) => {
    if (a.price !== null && b.price !== null) return a.price - b.price;
    if (a.price !== null) return -1;
    if (b.price !== null) return 1;
    return 0;
  });

  const lowestItem = items.find((item) => item.price !== null) ?? null;
  if (lowestItem) {
    lowestItem.isLowest = true;
  }

  return NextResponse.json({
    query,
    isbn13: isbnCheck?.valid ? isbnCheck.isbn13 : null,
    lowestPrice: lowestItem?.price ?? null,
    lowestStoreName: lowestItem?.name ?? null,
    liveCount: items.filter((i) => i.status === "live").length,
    items,
  });
}
