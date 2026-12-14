import { NextRequest, NextResponse } from "next/server";
import { INITIAL_BOOKS } from "@/data/mockCatalog";
import { MOCK_RECOGNITION_PRESETS } from "@/lib/services/bookRecognition";
import {
  getAllCourseOptions,
  matchCoursesByTitle,
  normalizeIsbn,
} from "@/lib/isbn";
import { getServerSupabase } from "@/lib/supabase/server";
import { BookLookupResponse, CourseOption } from "@/types/rebook";

export const dynamic = "force-dynamic";

interface GoogleBooksVolume {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
}

function parseYear(dateStr?: string): number {
  if (!dateStr) return new Date().getFullYear();
  const match = dateStr.match(/\d{4}/);
  return match ? Number(match[0]) : new Date().getFullYear();
}

function toHttpsUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/^http:\/\//i, "https://");
}

async function queryGoogleBooks(
  isbn13: string,
  isbn10?: string | null
): Promise<BookLookupResponse["book"] | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const queries = [`isbn:${isbn13}`, isbn13];
  if (isbn10) queries.push(`isbn:${isbn10}`);

  for (const q of queries) {
    const endpoint = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=3${
      apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""
    }`;

    try {
      const res = await fetch(endpoint, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { items?: GoogleBooksVolume[] };
      const items = data.items ?? [];
      if (items.length === 0) continue;

      const exact = items.find((it) =>
        it.volumeInfo?.industryIdentifiers?.some((id) => {
          const clean = (id.identifier ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();
          return clean === isbn13 || (isbn10 && clean === isbn10);
        })
      );
      const info = (exact ?? items[0])?.volumeInfo;
      if (!info?.title) continue;

      const fullTitle = info.subtitle ? `${info.title}：${info.subtitle}` : info.title;
      return {
        title: fullTitle,
        author: info.authors?.join(" / ") || "",
        publisher: info.publisher || "",
        edition: "第 1 版",
        publishYear: parseYear(info.publishedDate),
        isbn13,
        coverUrl: toHttpsUrl(info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail),
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function queryOpenLibrary(
  isbn13: string,
  isbn10?: string | null
): Promise<BookLookupResponse["book"] | null> {
  const keys = [`ISBN:${isbn13}`];
  if (isbn10) keys.push(`ISBN:${isbn10}`);
  const endpoint = `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(keys.join(","))}&format=json&jscmd=data`;

  try {
    const res = await fetch(endpoint, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<
      string,
      {
        title?: string;
        authors?: Array<{ name?: string }>;
        publishers?: Array<{ name?: string }>;
        publish_date?: string;
        cover?: { large?: string; medium?: string; small?: string };
      }
    >;
    const entry = data[`ISBN:${isbn13}`] ?? (isbn10 ? data[`ISBN:${isbn10}`] : undefined);
    if (!entry?.title) return null;

    return {
      title: entry.title,
      author: entry.authors?.map((a) => a.name).filter(Boolean).join(" / ") || "",
      publisher: entry.publishers?.map((p) => p.name).filter(Boolean).join("、") || "",
      edition: "第 1 版",
      publishYear: parseYear(entry.publish_date),
      isbn13,
      coverUrl: toHttpsUrl(entry.cover?.large || entry.cover?.medium || entry.cover?.small),
    };
  } catch {
    return null;
  }
}

const TW_BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
};

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanBookstoreTitle(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/^(天瓏網路書店|博客來|三民網路書店|誠品線上)\s*[|｜\-–]\s*/i, "")
    .replace(/\s*[-|｜–]\s*(博客來|三民網路書店|敦煌書局|金石堂|誠品線上|天瓏網路書店).*$/i, "")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function parseTenlongProductHtml(
  html: string,
  isbn13: string
): BookLookupResponse["book"] | null {
  const ldMatches = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]) as {
        "@type"?: string;
        name?: string;
        author?: string | { name?: string } | Array<{ name?: string }>;
        publisher?: string | { name?: string };
        datePublished?: string;
        image?: string;
      };
      if (parsed["@type"] === "Book" && parsed.name) {
        const author =
          typeof parsed.author === "string"
            ? parsed.author
            : Array.isArray(parsed.author)
              ? parsed.author.map((a) => a.name).filter(Boolean).join(" / ")
              : parsed.author?.name ?? "";
        const publisher =
          typeof parsed.publisher === "string"
            ? parsed.publisher
            : parsed.publisher?.name ?? "";
        return {
          title: cleanBookstoreTitle(parsed.name),
          author: decodeHtmlEntities(author),
          publisher: decodeHtmlEntities(publisher),
          edition: "第 1 版",
          publishYear: parseYear(parsed.datePublished),
          isbn13,
          coverUrl: toHttpsUrl(parsed.image),
        };
      }
    } catch {
      // ignore malformed ld+json block
    }
  }
  const ogTitle = html.match(
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
  )?.[1];
  const title = cleanBookstoreTitle(ogTitle ?? "");
  if (!title || /找不到|404|天瓏網路書店/i.test(title)) return null;
  const ogImg = html.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
  )?.[1];
  return {
    title,
    author: "",
    publisher: "",
    edition: "第 1 版",
    publishYear: new Date().getFullYear(),
    isbn13,
    coverUrl: toHttpsUrl(ogImg),
  };
}

async function queryTaiwanBookstores(isbn13: string): Promise<BookLookupResponse["book"] | null> {
  const candidates: Array<() => Promise<BookLookupResponse["book"] | null>> = [
    // 1. 天瓏網路書店商品直達頁（含完整 JSON-LD 書目資料，無 Cloudflare 阻擋）
    async () => {
      const url = `https://www.tenlong.com.tw/products/${encodeURIComponent(isbn13)}`;
      const res = await fetch(url, { headers: TW_BROWSER_HEADERS, signal: AbortSignal.timeout(4500) });
      if (!res.ok) return null;
      return parseTenlongProductHtml(await res.text(), isbn13);
    },
    // 2. 天瓏網路書店搜尋備援（找到商品 slug 後抓商品頁完整 JSON-LD）
    async () => {
      const url = `https://www.tenlong.com.tw/search?keyword=${encodeURIComponent(isbn13)}`;
      const res = await fetch(url, { headers: TW_BROWSER_HEADERS, signal: AbortSignal.timeout(4500) });
      if (!res.ok) return null;
      const html = await res.text();
      const prodMatch = html.match(/href=["'](\/products\/[^"'?]+)[^"']*["'][^>]*>[\s\S]{0,220}?alt=["']([^"']+)["']/i);
      if (prodMatch?.[1]) {
        const prodRes = await fetch(`https://www.tenlong.com.tw${prodMatch[1]}`, {
          headers: TW_BROWSER_HEADERS,
          signal: AbortSignal.timeout(4000),
        });
        if (prodRes.ok) {
          const parsed = parseTenlongProductHtml(await prodRes.text(), isbn13);
          if (parsed) return parsed;
        }
      }
      const rawAlt = (prodMatch?.[2] ?? "").replace(/-cover$/i, "");
      const title = cleanBookstoreTitle(rawAlt);
      if (!title) return null;
      const imgMatch = html.match(/src=["'](https?:\/\/cf-assets[^"']+)["']/i);
      return {
        title,
        author: "",
        publisher: "",
        edition: "第 1 版",
        publishYear: new Date().getFullYear(),
        isbn13,
        coverUrl: toHttpsUrl(imgMatch?.[1]),
      };
    },
    // 3. 敦煌書局新官網（台灣大專原文／英語教材主力，無阻擋）
    async () => {
      const url = `https://www.cavesbooks.com.tw/search?q=${encodeURIComponent(isbn13)}`;
      const res = await fetch(url, { headers: TW_BROWSER_HEADERS, signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      const html = await res.text();
      const gaMatch = html.match(
        new RegExp(`item_id:\\s*["']${isbn13}["']([\\s\\S]{0,600})`, "i")
      );
      const nameMatch =
        gaMatch?.[1]?.match(/item_name:\s*["']([^"']+)["']/i) ??
        html.match(/class=["']h-fix-2-a["'][^>]*>([\s\S]*?)<\/a>/i);
      const title = cleanBookstoreTitle(nameMatch?.[1] ?? "");
      if (!title) return null;
      const brandMatch =
        gaMatch?.[1]?.match(/item_brand:\s*["']([^"']+)["']/i) ??
        html.match(/出版社[：:]\s*([^<\n]+)/i);
      const authorMatch = html.match(/作者[：:]\s*([^<\n]+)/i);
      const imgMatch = html.match(/src=["'](https?:\/\/[^"']*cavesbooks[^"']*\.(?:jpg|jpeg|png|webp)[^"']*)["']/i);
      return {
        title,
        author: decodeHtmlEntities(authorMatch?.[1] ?? ""),
        publisher: decodeHtmlEntities(brandMatch?.[1] ?? ""),
        edition: "第 1 版",
        publishYear: new Date().getFullYear(),
        isbn13,
        coverUrl: toHttpsUrl(imgMatch?.[1]),
      };
    },
    // 4. 博客來搜尋頁
    async () => {
      const url = `https://search.books.com.tw/search/query/key/${encodeURIComponent(isbn13)}/cat/all`;
      const res = await fetch(url, { headers: TW_BROWSER_HEADERS, signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const html = await res.text();
      const titleMatch =
        html.match(/<a[^>]+href=["']https?:\/\/www\.books\.com\.tw\/products\/[^"']+["'][^>]+title=["']([^"']+)["']/i) ??
        html.match(/<h4>\s*<a[^>]+>([^<]+)<\/a>\s*<\/h4>/i);
      const title = cleanBookstoreTitle(titleMatch?.[1] ?? "");
      if (!title || /查無|搜尋結果/i.test(title)) return null;
      const authorMatch = html.match(/作者[：:]\s*<a[^>]*>([^<]+)<\/a>/i);
      const pubMatch = html.match(/出版社[：:]\s*<a[^>]*>([^<]+)<\/a>/i);
      const imgMatch = html.match(/src=["'](https?:\/\/im[0-9]*\.book\.com\.tw\/image\/[^"']+)["']/i);
      return {
        title,
        author: decodeHtmlEntities(authorMatch?.[1] ?? ""),
        publisher: decodeHtmlEntities(pubMatch?.[1] ?? ""),
        edition: "第 1 版",
        publishYear: new Date().getFullYear(),
        isbn13,
        coverUrl: toHttpsUrl(imgMatch?.[1]),
      };
    },
    // 5. 三民網路書店搜尋頁（精準擷取 <div class="Title "> 主搜尋結果區塊，避開側邊欄推薦）
    async () => {
      const url = `https://www.sanmin.com.tw/search/index?ct=K&qu=${encodeURIComponent(isbn13)}`;
      const res = await fetch(url, {
        headers: TW_BROWSER_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const cardMatch = html.match(
        /<div class=["']Title\s*["']>\s*<a[^>]+href=["'](\/product\/index\/[^"']+)["'][^>]*>([\s\S]{0,1400})/i
      );
      if (!cardMatch) return null;
      const block = cardMatch[2];
      const h3Match = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      const title = cleanBookstoreTitle(h3Match?.[1] ?? "");
      if (!title || /查無|搜尋結果/i.test(title)) return null;

      const authorBlock = block.match(/<span class=["']Author["'][^>]*>([\s\S]*?)<\/span>\s*<\/span>/i)?.[1] ?? "";
      const authorLinks = [...authorBlock.matchAll(/<a[^>]*>([^<]+)<\/a>/gi)]
        .map((m) => decodeHtmlEntities(m[1]))
        .filter(Boolean);
      const author = authorLinks.join(" / ");

      const pubBlock = block.match(/<span class=["']Publisher["'][^>]*>([\s\S]*?)<\/span>\s*<\/span>/i)?.[1] ?? "";
      const pubMatch = pubBlock.match(/<a[^>]*>([^<]+)<\/a>/i);
      const publisher = decodeHtmlEntities(pubMatch?.[1] ?? "");

      const yearMatch = block.match(/出版日[：:]<\/b>\s*(\d{4})/i);
      const prodCode = cardMatch[1].split("/").pop() ?? "";
      const coverUrl =
        prodCode.length >= 6
          ? `https://cdnec.sanmin.com.tw/product_images/${prodCode.slice(0, 3)}/${prodCode}.jpg`
          : undefined;

      return {
        title,
        author,
        publisher,
        edition: "第 1 版",
        publishYear: yearMatch ? Number(yearMatch[1]) : new Date().getFullYear(),
        isbn13,
        coverUrl,
      };
    },
  ];

  const settled = await Promise.allSettled(candidates.map((fn) => fn()));
  // 優先挑選欄位最完整（有作者或出版社）的結果
  const hits = settled
    .filter((r): r is PromiseFulfilledResult<BookLookupResponse["book"]> =>
      r.status === "fulfilled" && Boolean(r.value?.title)
    )
    .map((r) => r.value!);
  if (hits.length === 0) return null;
  return hits.find((h) => Boolean(h.author || h.publisher)) ?? hits[0];
}

async function queryCrossRefByIsbn(isbn13: string): Promise<BookLookupResponse["book"] | null> {
  try {
    const res = await fetch(
      `https://api.crossref.org/works?filter=isbn:${encodeURIComponent(isbn13)}&rows=1`,
      {
        headers: { "User-Agent": "REBOOK-CYCU/1.0 (mailto:support@rebook-cycu.app)" },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      message?: {
        items?: Array<{
          title?: string[];
          author?: Array<{ given?: string; family?: string }>;
          publisher?: string;
          published?: { "date-parts"?: number[][] };
        }>;
      };
    };
    const item = json.message?.items?.[0];
    const title = item?.title?.[0]?.trim();
    if (!title) return null;
    const authors = (item?.author ?? [])
      .map((a) => [a.given, a.family].filter(Boolean).join(" ").trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(" / ");
    const year = item?.published?.["date-parts"]?.[0]?.[0];
    return {
      title,
      author: authors,
      publisher: item?.publisher ?? "",
      edition: "第 1 版",
      publishYear: year && year > 1950 ? year : new Date().getFullYear(),
      isbn13,
    };
  } catch {
    return null;
  }
}

async function queryGoogleCustomSearchByIsbn(
  isbn13: string
): Promise<BookLookupResponse["book"] | null> {
  const apiKey =
    process.env.GOOGLE_CSE_API_KEY?.trim() ||
    process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!apiKey || !cx) return null;

  try {
    const endpoint = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
      apiKey
    )}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(isbn13)}&num=5`;
    const res = await fetch(endpoint, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      items?: Array<{
        title?: string;
        snippet?: string;
        pagemap?: {
          book?: Array<{
            name?: string;
            author?: string;
            publisher?: string;
            datepublished?: string;
            image?: string;
          }>;
          metatags?: Array<Record<string, string>>;
          cse_image?: Array<{ src?: string }>;
        };
      }>;
    };

    const items = data.items ?? [];
    if (items.length === 0) return null;

    for (const item of items) {
      const bookMeta = item.pagemap?.book?.[0];
      const meta = item.pagemap?.metatags?.[0] ?? {};
      const rawTitle =
        bookMeta?.name ||
        meta["og:title"] ||
        item.title ||
        "";
      const title = cleanBookstoreTitle(rawTitle)
        .replace(/\s*[-|｜–]\s*(Amazon|Goodreads|WorldCat|Findbook|讀冊|蝦皮|露天|momo).*$/i, "")
        .trim();
      if (!title || title.length < 2) continue;

      const snippet = item.snippet ?? "";
      const author =
        bookMeta?.author ||
        meta["book:author"] ||
        snippet.match(/(?:作者|Author)[：:\s]+([^\n·|;；,，]{2,40})/i)?.[1]?.trim() ||
        "";
      const publisher =
        bookMeta?.publisher ||
        meta["book:publisher"] ||
        snippet.match(/(?:出版社|Publisher)[：:\s]+([^\n·|;；,，]{2,40})/i)?.[1]?.trim() ||
        "";
      const yearMatch = (bookMeta?.datepublished || snippet).match(/\b(19\d{2}|20[0-3]\d)\b/);
      const coverUrl = toHttpsUrl(
        bookMeta?.image || meta["og:image"] || item.pagemap?.cse_image?.[0]?.src
      );

      return {
        title,
        author: decodeHtmlEntities(author),
        publisher: decodeHtmlEntities(publisher),
        edition: "第 1 版",
        publishYear: yearMatch ? Number(yearMatch[1]) : new Date().getFullYear(),
        isbn13,
        coverUrl,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function queryGoogleSearchByIsbn(isbn13: string): Promise<BookLookupResponse["book"] | null> {
  const rawKeys = (process.env.GEMINI_API_KEY ?? "")
    .split(/[,\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (rawKeys.length === 0) return null;

  const prompt = [
    `請使用 Google 搜尋查詢 ISBN-13「${isbn13}」對應的真實書籍出版資訊（包含台灣大專院校原文書或繁體中文教材）。`,
    "重要規則：若該書為中文書或台灣出版的中譯本，title、author、publisher 必須輸出完整「繁體中文」，嚴禁使用漢語拼音（例如不可寫成 cheng shi she ji yi shu）或簡體中文；若本身為英文原文書才輸出英文。",
    "若查無確定書籍，請回傳 {\"found\": false}；若查到請嚴格只回傳 JSON：",
    '{"found": true, "title": "完整書名", "author": "作者（多人以 / 分隔）", "publisher": "出版社", "edition": "版次（無則第 1 版）", "publishYear": 2024}',
  ].join("\n");

  for (const key of rawKeys) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{ googleSearch: {} }],
            generationConfig: { temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = (json.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? "")
        .join("\n")
        .replace(/```json|```/gi, "")
        .trim();
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) continue;
      const parsed = JSON.parse(match[0]) as {
        found?: boolean;
        title?: string;
        author?: string;
        publisher?: string;
        edition?: string;
        publishYear?: number | string;
      };
      if (!parsed.found || !parsed.title?.trim()) continue;
      return {
        title: parsed.title.trim(),
        author: (parsed.author ?? "").trim(),
        publisher: (parsed.publisher ?? "").trim(),
        edition: (parsed.edition ?? "第 1 版").trim() || "第 1 版",
        publishYear: Number(parsed.publishYear) > 1950 ? Number(parsed.publishYear) : new Date().getFullYear(),
        isbn13,
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function queryGoogleBooksByTitle(titleQuery: string): Promise<BookLookupResponse["book"] | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  for (const q of [`intitle:${titleQuery}`, titleQuery]) {
    const endpoint = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5${
      apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""
    }`;
    try {
      const res = await fetch(endpoint, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { items?: GoogleBooksVolume[] };
      const items = data.items ?? [];
      // 優先挑選有 ISBN 的結果
      const picked =
        items.find((it) => (it.volumeInfo?.industryIdentifiers?.length ?? 0) > 0) ??
        items[0];
      const info = picked?.volumeInfo;
      if (!info?.title) continue;

      const ids = info.industryIdentifiers ?? [];
      const rawIsbn =
        ids.find((i) => i.type === "ISBN_13")?.identifier ??
        ids.find((i) => i.type === "ISBN_10")?.identifier ??
        "";
      const norm = rawIsbn ? normalizeIsbn(rawIsbn) : null;
      const fullTitle = info.subtitle ? `${info.title}：${info.subtitle}` : info.title;

      return {
        title: fullTitle,
        author: info.authors?.join(" / ") || "",
        publisher: info.publisher || "",
        edition: "第 1 版",
        publishYear: parseYear(info.publishedDate),
        isbn13: norm?.isbn13 ?? "",
        isbn10: norm?.isbn10 ?? undefined,
        coverUrl: toHttpsUrl(info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail),
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function queryOpenLibraryByTitle(titleQuery: string): Promise<BookLookupResponse["book"] | null> {
  const endpoint = `https://openlibrary.org/search.json?title=${encodeURIComponent(titleQuery)}&limit=5&fields=title,author_name,publisher,first_publish_year,isbn,cover_i`;
  try {
    const res = await fetch(endpoint, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      docs?: Array<{
        title?: string;
        author_name?: string[];
        publisher?: string[];
        first_publish_year?: number;
        isbn?: string[];
        cover_i?: number;
      }>;
    };
    const docs = data.docs ?? [];
    const picked = docs.find((d) => (d.isbn?.length ?? 0) > 0) ?? docs[0];
    if (!picked?.title) return null;

    const norm = picked.isbn
      ?.map((i) => normalizeIsbn(i))
      .find((n) => n.valid && n.isbn13);

    return {
      title: picked.title,
      author: picked.author_name?.slice(0, 3).join(" / ") || "",
      publisher: picked.publisher?.[0] || "",
      edition: "第 1 版",
      publishYear: picked.first_publish_year ?? new Date().getFullYear(),
      isbn13: norm?.isbn13 ?? "",
      isbn10: norm?.isbn10 ?? undefined,
      coverUrl: picked.cover_i
        ? `https://covers.openlibrary.org/b/id/${picked.cover_i}-M.jpg`
        : undefined,
    };
  } catch {
    return null;
  }
}

async function enrichBookMetadata(
  primary: NonNullable<BookLookupResponse["book"]>,
  fallbacks: Array<BookLookupResponse["book"] | null | undefined> = []
): Promise<NonNullable<BookLookupResponse["book"]>> {
  let merged = { ...primary };
  for (const fb of fallbacks) {
    if (!fb) continue;
    merged = {
      ...merged,
      author: merged.author || fb.author,
      publisher: merged.publisher || fb.publisher,
      coverUrl: merged.coverUrl || fb.coverUrl,
      publishYear: merged.publishYear || fb.publishYear,
    };
  }
  if (!merged.author || !merged.publisher || !merged.coverUrl) {
    const [gbByTitle, olByTitle] = await Promise.all([
      queryGoogleBooksByTitle(merged.title),
      queryOpenLibraryByTitle(merged.title),
    ]);
    for (const extra of [gbByTitle, olByTitle]) {
      if (!extra) continue;
      merged = {
        ...merged,
        author: merged.author || extra.author,
        publisher: merged.publisher || extra.publisher,
        coverUrl: merged.coverUrl || extra.coverUrl,
        publishYear: merged.publishYear || extra.publishYear,
      };
    }
  }
  if ((!merged.publisher || !merged.author) && merged.isbn13) {
    const geminiExtra = await queryGoogleSearchByIsbn(merged.isbn13);
    if (geminiExtra) {
      merged = {
        ...merged,
        author: merged.author || geminiExtra.author,
        publisher: merged.publisher || geminiExtra.publisher,
        edition:
          merged.edition === "第 1 版" && geminiExtra.edition
            ? geminiExtra.edition
            : merged.edition,
        publishYear: geminiExtra.publishYear || merged.publishYear,
      };
    }
  }
  return merged;
}

export async function GET(req: NextRequest) {
  const rawIsbn = (req.nextUrl.searchParams.get("isbn") ?? "").trim();
  const rawTitle = (
    req.nextUrl.searchParams.get("title") ??
    req.nextUrl.searchParams.get("q") ??
    ""
  ).trim();
  const allCourses = getAllCourseOptions();

  // ── 模式 A：若未傳 ISBN 但有傳書名，透過 Google Books / Open Library 依書名自動補全書目與 ISBN ──
  if (!rawIsbn && rawTitle) {
    const supabase = getServerSupabase();
    if (supabase) {
      const { data: dbByTitle } = await supabase
        .from("books")
        .select("*")
        .ilike("title", `%${rawTitle}%`)
        .limit(1)
        .maybeSingle();

      if (dbByTitle) {
        const authorsArr = Array.isArray(dbByTitle.authors)
          ? (dbByTitle.authors as string[]).join(" / ")
          : String(dbByTitle.author ?? "");
        return NextResponse.json({
          found: true,
          source: "catalog_db",
          normalizedIsbn13: dbByTitle.isbn_13 ?? null,
          normalizedIsbn10: dbByTitle.isbn_10 ?? null,
          existingBookId: dbByTitle.id,
          book: {
            title: dbByTitle.title,
            author: authorsArr,
            publisher: dbByTitle.publisher ?? "",
            edition: dbByTitle.edition ?? "第 1 版",
            publishYear: dbByTitle.publish_year ?? new Date().getFullYear(),
            isbn13: dbByTitle.isbn_13 ?? "",
            coverUrl: dbByTitle.cover_url ?? undefined,
          },
          matchedCourses: matchCoursesByTitle(dbByTitle.title, allCourses, 5).map((c) => ({
            ...c,
            usageCount: 1,
            matchReason: "keyword_match" as const,
          })),
        } satisfies BookLookupResponse);
      }
    }

    const gbBook = await queryGoogleBooksByTitle(rawTitle);
    if (gbBook) {
      return NextResponse.json({
        found: true,
        source: "google_books",
        normalizedIsbn13: gbBook.isbn13 || null,
        normalizedIsbn10: gbBook.isbn10 || null,
        book: gbBook,
        matchedCourses: matchCoursesByTitle(gbBook.title, allCourses, 5).map((c) => ({
          ...c,
          usageCount: 0,
          matchReason: "keyword_match" as const,
        })),
      } satisfies BookLookupResponse);
    }

    const olBook = await queryOpenLibraryByTitle(rawTitle);
    if (olBook) {
      return NextResponse.json({
        found: true,
        source: "open_library",
        normalizedIsbn13: olBook.isbn13 || null,
        normalizedIsbn10: olBook.isbn10 || null,
        book: olBook,
        matchedCourses: matchCoursesByTitle(olBook.title, allCourses, 5).map((c) => ({
          ...c,
          usageCount: 0,
          matchReason: "keyword_match" as const,
        })),
      } satisfies BookLookupResponse);
    }

    return NextResponse.json({
      found: false,
      source: "not_found",
      normalizedIsbn13: null,
      normalizedIsbn10: null,
      matchedCourses: [],
      message: `找不到「${rawTitle}」的外部書目資料，請確認書名拼寫或手動補齊。`,
    } satisfies BookLookupResponse);
  }

  const normalized = normalizeIsbn(rawIsbn);

  if (!normalized.valid || !normalized.isbn13) {
    return NextResponse.json(
      {
        found: false,
        source: "not_found",
        normalizedIsbn13: null,
        normalizedIsbn10: null,
        matchedCourses: [],
        message: "請輸入有效的 10 碼或 13 碼 ISBN（可含或不含連字號）",
      } satisfies BookLookupResponse,
      { status: 400 }
    );
  }

  const targetIsbn13 = normalized.isbn13;
  const targetIsbn10 = normalized.isbn10;

  // 1. 第一順位：查詢 Supabase 書本圖鑑主表
  const supabase = getServerSupabase();
  if (supabase) {
    const { data: dbBook } = await supabase
      .from("books")
      .select(
        `
        id, isbn_13, isbn_10, title, author, publisher, edition, publish_year, cover_url, is_verified,
        book_courses (
          usage_count,
          courses (
            id, course_code, name, professor, is_general,
            departments ( id, code, name, college )
          )
        )
      `
      )
      .or(
        targetIsbn10
          ? `isbn_13.eq.${targetIsbn13},isbn_10.eq.${targetIsbn10}`
          : `isbn_13.eq.${targetIsbn13}`
      )
      .maybeSingle();

    if (dbBook) {
      const links = Array.isArray(dbBook.book_courses) ? dbBook.book_courses : [];
      const matchedCourses: BookLookupResponse["matchedCourses"] = links
        .filter((l: { courses?: unknown }) => Boolean(l.courses))
        .map((l: Record<string, unknown>) => {
          const course = l.courses as Record<string, unknown>;
          const dept = (course.departments as Record<string, unknown>) ?? {};
          return {
            id: String(course.id),
            collegeId: String(dept.college ?? "general"),
            departmentId: String(dept.code ?? dept.id ?? "ge"),
            departmentName: String(dept.name ?? "通識／其他"),
            departmentShort: String(dept.name ?? "通用"),
            courseCode: course.course_code ? String(course.course_code) : undefined,
            courseName: String(course.name),
            professor: course.professor ? String(course.professor) : undefined,
            grade: "大二" as const,
            isGeneral: Boolean(course.is_general),
            usageCount: Number(l.usage_count ?? 1),
            matchReason: "catalog_history" as const,
          };
        })
        .sort((a, b) => b.usageCount - a.usageCount);

      return NextResponse.json({
        found: true,
        source: "catalog_db",
        normalizedIsbn13: dbBook.isbn_13 ?? targetIsbn13,
        normalizedIsbn10: dbBook.isbn_10 ?? targetIsbn10,
        existingBookId: dbBook.id,
        book: {
          title: dbBook.title,
          author: dbBook.author ?? "",
          publisher: dbBook.publisher ?? "",
          edition: dbBook.edition ?? "第 1 版",
          publishYear: dbBook.publish_year ?? new Date().getFullYear(),
          isbn13: dbBook.isbn_13 ?? targetIsbn13,
          isbn10: dbBook.isbn_10 ?? targetIsbn10 ?? undefined,
          coverUrl: dbBook.cover_url ?? undefined,
          isVerified: Boolean(dbBook.is_verified),
        },
        matchedCourses,
      } satisfies BookLookupResponse);
    }
  }

  // 1b. 第一順位備援：查詢本站示範書本圖鑑 (INITIAL_BOOKS)
  const localCatalogBook = INITIAL_BOOKS.find((b) => {
    const clean = b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase();
    return clean === targetIsbn13 || (targetIsbn10 && clean === targetIsbn10);
  });

  if (localCatalogBook) {
    const matched = allCourses.filter(
      (c) =>
        (localCatalogBook.courseIds?.includes(c.id) ?? false) ||
        (c.departmentId === localCatalogBook.departmentId &&
          c.courseName.includes(localCatalogBook.courseName.slice(0, 2)))
    );
    const fallbackMatches =
      matched.length > 0 ? matched : matchCoursesByTitle(localCatalogBook.title, allCourses, 3);

    return NextResponse.json({
      found: true,
      source: "catalog_db",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      existingBookId: localCatalogBook.id,
      book: {
        title: localCatalogBook.title,
        author: localCatalogBook.author,
        publisher: localCatalogBook.publisher,
        edition: localCatalogBook.edition,
        publishYear: localCatalogBook.publishYear,
        isbn13: targetIsbn13,
        isbn10: targetIsbn10 ?? undefined,
        coverUrl: localCatalogBook.coverUrl,
      },
      matchedCourses: fallbackMatches.map((c) => ({
        ...c,
        professor: localCatalogBook.instructor || c.professor,
        usageCount: 3,
        matchReason: "catalog_history",
      })),
    } satisfies BookLookupResponse);
  }

  // 1c. 本站預設示範書目庫 (MOCK_RECOGNITION_PRESETS)
  const preset = MOCK_RECOGNITION_PRESETS[targetIsbn13];
  if (preset) {
    const kwMatched = matchCoursesByTitle(preset.title, allCourses, 4);
    return NextResponse.json({
      found: true,
      source: "catalog_db",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        title: preset.title,
        author: preset.author,
        publisher: preset.publisher,
        edition: preset.edition,
        publishYear: preset.publishYear,
        isbn13: targetIsbn13,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: kwMatched.map((c) => ({
        ...c,
        usageCount: 2,
        matchReason: "catalog_history",
      })),
    } satisfies BookLookupResponse);
  }

  // 2. 並行查詢 Google Books + Open Library + CrossRef + 台灣書店書目庫
  //    對於台灣 ISBN（978957 / 978986 / 978626），Google Books 常把書名轉成羅馬拼音或漏缺出版社，
  //    因此若台灣書店（三民／天瓏／敦煌／博客來）有命中繁中書目，優先採用台灣書店資料並以 Google Books 補圖！
  const isTaiwanIsbn =
    targetIsbn13.startsWith("978957") ||
    targetIsbn13.startsWith("978986") ||
    targetIsbn13.startsWith("978626");

  const [googleBook, openLibraryBook, crossRefBook, twBook] = await Promise.all([
    queryGoogleBooks(targetIsbn13, targetIsbn10),
    queryOpenLibrary(targetIsbn13, targetIsbn10),
    queryCrossRefByIsbn(targetIsbn13),
    queryTaiwanBookstores(targetIsbn13),
  ]);

  if (twBook && (isTaiwanIsbn || !googleBook || !googleBook.publisher)) {
    const enriched = await enrichBookMetadata(twBook, [
      googleBook,
      openLibraryBook,
      crossRefBook,
    ]);
    const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "tw_bookstore",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  if (googleBook) {
    const hasChinese = (t?: string) => Boolean(t && /[\u4e00-\u9fff]/.test(t));
    const looksRomanizedChinese =
      !hasChinese(googleBook.title) &&
      (hasChinese(googleBook.author) ||
        isTaiwanIsbn ||
        /\b(?:cheng|shi|she|ji|yi|shu|gong|xue|jing|kuai|wei|fen|lun|dao|jichu|yuanli|yingyong)\b/i.test(
          googleBook.title
        ));

    if (looksRomanizedChinese) {
      const cseChinese = await queryGoogleCustomSearchByIsbn(targetIsbn13);
      if (cseChinese && hasChinese(cseChinese.title)) {
        const enriched = await enrichBookMetadata(cseChinese, [
          googleBook,
          openLibraryBook,
          crossRefBook,
        ]);
        const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
        return NextResponse.json({
          found: true,
          source: "google_search",
          normalizedIsbn13: targetIsbn13,
          normalizedIsbn10: targetIsbn10,
          book: {
            ...enriched,
            isbn10: targetIsbn10 ?? undefined,
          },
          matchedCourses: recommended.map((c) => ({
            ...c,
            usageCount: 0,
            matchReason: "keyword_match",
          })),
        } satisfies BookLookupResponse);
      }

      const geminiChinese = await queryGoogleSearchByIsbn(targetIsbn13);
      if (geminiChinese && hasChinese(geminiChinese.title)) {
        const enriched = await enrichBookMetadata(geminiChinese, [
          googleBook,
          openLibraryBook,
          crossRefBook,
        ]);
        const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
        return NextResponse.json({
          found: true,
          source: "google_search",
          normalizedIsbn13: targetIsbn13,
          normalizedIsbn10: targetIsbn10,
          book: {
            ...enriched,
            isbn10: targetIsbn10 ?? undefined,
          },
          matchedCourses: recommended.map((c) => ({
            ...c,
            usageCount: 0,
            matchReason: "keyword_match",
          })),
        } satisfies BookLookupResponse);
      }
    }

    const enriched = await enrichBookMetadata(googleBook, [openLibraryBook, crossRefBook]);
    const recommended: CourseOption[] = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "google_books",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  if (openLibraryBook) {
    const enriched = await enrichBookMetadata(openLibraryBook, [crossRefBook]);
    const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "open_library",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  if (crossRefBook) {
    const enriched = await enrichBookMetadata(crossRefBook);
    const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "open_library",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  // 3. 第三順位：台灣書店書目庫備援（若前述尚未回傳）
  if (twBook) {
    const enriched = await enrichBookMetadata(twBook);
    const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "tw_bookstore",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  // 4. 第四順位：透過 Google Custom Search API 或 Gemini Google Search Grounding 聯網查詢該 ISBN
  const cseBook = await queryGoogleCustomSearchByIsbn(targetIsbn13);
  if (cseBook) {
    const enriched = await enrichBookMetadata(cseBook);
    const recommended = matchCoursesByTitle(enriched.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "google_search",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...enriched,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  const searchBook = await queryGoogleSearchByIsbn(targetIsbn13);
  if (searchBook) {
    const recommended = matchCoursesByTitle(searchBook.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "google_search",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...searchBook,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  return NextResponse.json({
    found: false,
    source: "not_found",
    normalizedIsbn13: targetIsbn13,
    normalizedIsbn10: targetIsbn10,
    matchedCourses: [],
    message: "國內外書目資料庫皆查無此 ISBN，已保留 ISBN，請手動補齊書目資訊。",
  } satisfies BookLookupResponse);
}
