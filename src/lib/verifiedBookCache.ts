import { validateISBN } from "@/lib/isbn";

export interface VerifiedBookCacheEntry {
  isbn13: string;
  title: string;
  author: string;
  publisher: string;
  edition: string;
  publishYear: number;
  series?: string;
  levelOrVolume?: string;
  skillFocus?: string;
  coverUrl?: string;
  verifiedAt: string;
}

const CACHE_KEY = "rebook-cycu-verified-books-v1";

/** 預置已人工核對之常用教科書（避免相似英文教材重複辨識出錯） */
const SEED_VERIFIED_BOOKS: VerifiedBookCacheEntry[] = [
  {
    isbn13: "9781035123629",
    title: "Skillful 3 Reading and Writing (Third Edition)",
    author: "David Bohlke / Amanda Jeffries / Robyn Brinks Lockwood",
    publisher: "Macmillan Education",
    edition: "Third Edition",
    publishYear: 2024,
    series: "Skillful",
    levelOrVolume: "3",
    skillFocus: "Reading & Writing",
    verifiedAt: "2026-12-01T00:00:00.000Z",
  },
];

export function loadVerifiedBookCache(): VerifiedBookCacheEntry[] {
  if (typeof window === "undefined") return SEED_VERIFIED_BOOKS;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return SEED_VERIFIED_BOOKS;
    const parsed = JSON.parse(raw) as VerifiedBookCacheEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_VERIFIED_BOOKS;
    const map = new Map<string, VerifiedBookCacheEntry>();
    for (const s of SEED_VERIFIED_BOOKS) map.set(s.isbn13, s);
    for (const item of parsed) {
      if (item?.isbn13) map.set(item.isbn13, item);
    }
    return Array.from(map.values());
  } catch {
    return SEED_VERIFIED_BOOKS;
  }
}

export function saveVerifiedBookEntry(
  entry: Omit<VerifiedBookCacheEntry, "verifiedAt">
): VerifiedBookCacheEntry | null {
  const check = validateISBN(entry.isbn13);
  if (!check.valid || !check.isbn13) return null;

  const saved: VerifiedBookCacheEntry = {
    ...entry,
    isbn13: check.isbn13,
    verifiedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const current = loadVerifiedBookCache();
      const next = [saved, ...current.filter((c) => c.isbn13 !== saved.isbn13)];
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return saved;
}

export function findVerifiedBookInCache(params: {
  isbn?: string | null;
  title?: string | null;
  series?: string | null;
  levelOrVolume?: string | null;
}): VerifiedBookCacheEntry | null {
  const cache = loadVerifiedBookCache();
  if (params.isbn) {
    const check = validateISBN(params.isbn);
    if (check.valid && check.isbn13) {
      const hit = cache.find((c) => c.isbn13 === check.isbn13);
      if (hit) return hit;
    }
  }

  const qTitle = (params.title ?? "").trim().toLowerCase();
  const qSeries = (params.series ?? "").trim().toLowerCase();
  const qLevel = (params.levelOrVolume ?? "").trim().toLowerCase();

  for (const item of cache) {
    const itemTitle = item.title.toLowerCase();
    if (qTitle && (itemTitle.includes(qTitle) || qTitle.includes(itemTitle))) {
      return item;
    }
    if (
      qSeries &&
      qLevel &&
      item.series?.toLowerCase() === qSeries &&
      item.levelOrVolume?.toLowerCase() === qLevel
    ) {
      return item;
    }
  }
  return null;
}
