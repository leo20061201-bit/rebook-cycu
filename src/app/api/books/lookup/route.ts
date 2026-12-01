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

async function queryGoogleBooks(isbn: string): Promise<BookLookupResponse["book"] | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const endpoint = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}${
    apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""
  }`;

  try {
    const res = await fetch(endpoint, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: GoogleBooksVolume[] };
    const info = data.items?.[0]?.volumeInfo;
    if (!info?.title) return null;

    const fullTitle = info.subtitle ? `${info.title}：${info.subtitle}` : info.title;
    return {
      title: fullTitle,
      author: info.authors?.join(" / ") || "",
      publisher: info.publisher || "",
      edition: "第 1 版",
      publishYear: parseYear(info.publishedDate),
      isbn13: isbn,
      coverUrl: toHttpsUrl(info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail),
    };
  } catch {
    return null;
  }
}

async function queryOpenLibrary(isbn: string): Promise<BookLookupResponse["book"] | null> {
  const key = `ISBN:${isbn}`;
  const endpoint = `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(key)}&format=json&jscmd=data`;

  try {
    const res = await fetch(endpoint, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(6000),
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
    const entry = data[key];
    if (!entry?.title) return null;

    return {
      title: entry.title,
      author: entry.authors?.map((a) => a.name).filter(Boolean).join(" / ") || "",
      publisher: entry.publishers?.map((p) => p.name).filter(Boolean).join("、") || "",
      edition: "第 1 版",
      publishYear: parseYear(entry.publish_date),
      isbn13: isbn,
      coverUrl: toHttpsUrl(entry.cover?.large || entry.cover?.medium || entry.cover?.small),
    };
  } catch {
    return null;
  }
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

  // 2. 第二順位：查詢 Google Books API -> Open Library API 備援
  const googleBook = await queryGoogleBooks(targetIsbn13);
  if (googleBook) {
    const recommended: CourseOption[] = matchCoursesByTitle(googleBook.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "google_books",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...googleBook,
        isbn10: targetIsbn10 ?? undefined,
      },
      matchedCourses: recommended.map((c) => ({
        ...c,
        usageCount: 0,
        matchReason: "keyword_match",
      })),
    } satisfies BookLookupResponse);
  }

  const openLibraryBook = await queryOpenLibrary(targetIsbn13);
  if (openLibraryBook) {
    const recommended = matchCoursesByTitle(openLibraryBook.title, allCourses, 5);
    return NextResponse.json({
      found: true,
      source: "open_library",
      normalizedIsbn13: targetIsbn13,
      normalizedIsbn10: targetIsbn10,
      book: {
        ...openLibraryBook,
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
