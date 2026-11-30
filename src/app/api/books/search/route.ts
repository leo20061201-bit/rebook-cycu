import { NextRequest, NextResponse } from "next/server";
import { INITIAL_BOOKS } from "@/data/mockCatalog";
import { MOCK_RECOGNITION_PRESETS } from "@/lib/services/bookRecognition";
import { normalizeIsbn } from "@/lib/isbn";

export interface BookSearchCandidate {
  title: string;
  author: string;
  publisher: string;
  publishYear: number;
  isbn13?: string;
  coverUrl?: string;
  source: "catalog_db" | "google_books" | "open_library";
}

function parseYear(dateStr?: string | number): number {
  if (typeof dateStr === "number") return dateStr;
  const m = dateStr?.match(/\d{4}/);
  return m ? Number(m[0]) : new Date().getFullYear();
}

function https(url?: string) {
  return url?.replace(/^http:\/\//i, "https://");
}

function tokens(s: string): string[] {
  const lower = s.toLowerCase();
  const en = lower.match(/[a-z0-9]{2,}/g) ?? [];
  const zh = lower.match(/[\u4e00-\u9fff]/g) ?? [];
  return [...en, ...zh];
}

function similarity(query: string, target: string): number {
  const qNorm = query.trim().toLowerCase();
  const tNorm = target.trim().toLowerCase();
  if (!qNorm || !tNorm) return 0;
  if (tNorm === qNorm) return 1;
  if (tNorm.includes(qNorm) || qNorm.includes(tNorm)) return 0.92;

  const q = new Set(tokens(qNorm));
  const t = new Set(tokens(tNorm));
  if (q.size === 0 || t.size === 0) return 0;
  let hit = 0;
  t.forEach((tok) => {
    if (q.has(tok)) hit += 1;
  });
  const containment = hit / Math.min(q.size, t.size);
  const coverage = hit / t.size;
  return containment * 0.65 + coverage * 0.35;
}

async function searchGoogleBooks(q: string): Promise<BookSearchCandidate[]> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6${
    apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""
  }`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        volumeInfo?: {
          title?: string;
          subtitle?: string;
          authors?: string[];
          publisher?: string;
          publishedDate?: string;
          industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
          imageLinks?: { thumbnail?: string; smallThumbnail?: string };
        };
      }>;
    };
    return (data.items ?? [])
      .map((it) => it.volumeInfo)
      .filter((v): v is NonNullable<typeof v> => Boolean(v?.title))
      .map((v) => {
        const ids = v.industryIdentifiers ?? [];
        const raw =
          ids.find((i) => i.type === "ISBN_13")?.identifier ??
          ids.find((i) => i.type === "ISBN_10")?.identifier;
        const norm = raw ? normalizeIsbn(raw) : null;
        return {
          title: v.subtitle ? `${v.title}：${v.subtitle}` : v.title!,
          author: v.authors?.join(" / ") ?? "",
          publisher: v.publisher ?? "",
          publishYear: parseYear(v.publishedDate),
          isbn13: norm?.isbn13 ?? undefined,
          coverUrl: https(v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail),
          source: "google_books" as const,
        };
      });
  } catch {
    return [];
  }
}

async function searchOpenLibrary(q: string): Promise<BookSearchCandidate[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=title,author_name,publisher,first_publish_year,isbn,cover_i`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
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
    return (data.docs ?? [])
      .filter((d) => d.title)
      .map((d) => {
        const isbn13 = d.isbn?.map((i) => normalizeIsbn(i)).find((n) => n.valid)?.isbn13 ?? undefined;
        return {
          title: d.title!,
          author: d.author_name?.slice(0, 3).join(" / ") ?? "",
          publisher: d.publisher?.[0] ?? "",
          publishYear: parseYear(d.first_publish_year),
          isbn13,
          coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
          source: "open_library" as const,
        };
      });
  } catch {
    return [];
  }
}

/**
 * GET /api/books/search?q=書名或封面辨識文字
 * 同時比對本站圖鑑、Google Books (一般 + intitle) 與 Open Library，並依關聯度排序
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) {
    return NextResponse.json({ candidates: [], message: "辨識文字太少，請重拍或手動輸入書名" });
  }

  // 1. 本站書本圖鑑 + 示範書目庫
  const scored: Array<BookSearchCandidate & { score: number }> = [];
  for (const b of INITIAL_BOOKS) {
    const score = Math.max(
      similarity(q, b.title),
      b.subtitle ? similarity(q, b.subtitle) : 0,
      similarity(q, `${b.title} ${b.author}`)
    );
    if (score >= 0.45) {
      scored.push({
        title: b.title,
        author: b.author,
        publisher: b.publisher,
        publishYear: b.publishYear,
        isbn13: normalizeIsbn(b.isbn).isbn13 ?? undefined,
        coverUrl: b.coverUrl,
        source: "catalog_db",
        score: score + 0.15, // 站內圖鑑加權優先
      });
    }
  }
  for (const p of Object.values(MOCK_RECOGNITION_PRESETS)) {
    const score = Math.max(
      similarity(q, p.title),
      similarity(q, `${p.title} ${p.author}`)
    );
    if (score >= 0.45 && !scored.some((l) => l.isbn13 === p.isbn)) {
      scored.push({
        title: p.title,
        author: p.author,
        publisher: p.publisher,
        publishYear: p.publishYear,
        isbn13: p.isbn,
        source: "catalog_db",
        score: score + 0.15,
      });
    }
  }

  // 2. 平行查詢 Google Books (一般 + 書名優先) 與 Open Library
  const cleanTitleQuery = q.replace(/\s+/g, " ").trim();
  const [gbGeneral, gbTitle, olResults] = await Promise.all([
    searchGoogleBooks(cleanTitleQuery),
    searchGoogleBooks(`intitle:${cleanTitleQuery}`),
    searchOpenLibrary(cleanTitleQuery),
  ]);

  for (const c of [...gbTitle, ...gbGeneral, ...olResults]) {
    const rel = Math.max(
      similarity(q, c.title),
      similarity(q, `${c.title} ${c.author}`)
    );
    const hasCoverBonus = c.coverUrl ? 0.05 : 0;
    const hasIsbnBonus = c.isbn13 ? 0.05 : 0;
    scored.push({
      ...c,
      score: rel + hasCoverBonus + hasIsbnBonus,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const candidates: BookSearchCandidate[] = [];
  for (const item of scored) {
    const { score, ...rest } = item;
    void score;
    const key = rest.isbn13 ?? `${rest.title.toLowerCase()}|${rest.author.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(rest);
    if (candidates.length >= 8) break;
  }

  return NextResponse.json({ candidates });
}
