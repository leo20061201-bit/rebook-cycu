"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Store,
} from "lucide-react";
import type {
  BookstorePriceItem,
  GoogleReferenceInfo,
} from "@/app/api/book-prices/route";
import { validateISBN } from "@/lib/isbnCore";

interface BookstorePriceCompareProps {
  isbn?: string;
  title?: string;
  edition?: string;
  author?: string;
  referenceListPrice?: number;
  onLowestPriceFound?: (lowestPrice: number, storeName: string) => void;
  compact?: boolean;
}

interface BookPricesResponse {
  query: string;
  isbn13: string | null;
  expectedEdition?: string | null;
  googleReference?: GoogleReferenceInfo | null;
  hasEditionMismatch?: boolean;
  lowestPrice: number | null;
  lowestStoreName: string | null;
  liveCount: number;
  items: BookstorePriceItem[];
}

function buildStaticFallbackItems(
  query: string,
  referenceListPrice?: number
): BookstorePriceItem[] {
  const encoded = encodeURIComponent(query);
  const presets: Array<{
    id: BookstorePriceItem["id"];
    name: string;
    subtitle: string;
    url: string;
    refDiscount: number;
  }> = [
    {
      id: "caves",
      name: "敦煌書局",
      subtitle: "大學原文教科書主力",
      url: `https://www.cavesbooks.com.tw/search?q=${encoded}`,
      refDiscount: 0.85,
    },
    {
      id: "books",
      name: "博客來",
      subtitle: "圖書庫存最齊全",
      url: `https://search.books.com.tw/search/query/key/${encoded}/cat/all`,
      refDiscount: 0.79,
    },
    {
      id: "sanmin",
      name: "三民網路書店",
      subtitle: "大專教科書／參考書",
      url: `https://www.sanmin.com.tw/search/index?ct=K&qu=${encoded}`,
      refDiscount: 0.85,
    },
    {
      id: "eslite",
      name: "誠品線上",
      subtitle: "中文／外文圖書",
      url: `https://www.eslite.com/Search?keyword=${encoded}`,
      refDiscount: 0.85,
    },
    {
      id: "kingstone",
      name: "金石堂",
      subtitle: "中文教科書／暢銷書",
      url: `https://www.kingstone.com.tw/search/key/${encoded}`,
      refDiscount: 0.79,
    },
    {
      id: "momo",
      name: "momo購物網",
      subtitle: "折價券／快速到貨",
      url: `https://www.momoshop.com.tw/search/searchShop.jsp?keyword=${encoded}`,
      refDiscount: 0.79,
    },
  ];

  return presets.map((p) => ({
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    price: null,
    listPrice: referenceListPrice ?? null,
    discountText: referenceListPrice
      ? `約 ${Math.round(p.refDiscount * 100)}折（參考 NT$ ${Math.round(referenceListPrice * p.refDiscount)}）`
      : `常見 ${Math.round(p.refDiscount * 100)}折起`,
    url: p.url,
    status: "fallback",
    isLowest: false,
  }));
}

function formatDiscountLabel(
  price: number,
  listPrice: number | null,
  referenceListPrice?: number
): string | null {
  const base = listPrice && listPrice > price ? listPrice : referenceListPrice;
  if (!base || base <= price) return null;
  const pct = Math.round((price / base) * 100);
  if (pct <= 0 || pct >= 100) return null;
  return pct % 10 === 0 ? `${pct / 10}折` : `${pct}折`;
}

export function BookstorePriceCompare({
  isbn,
  title,
  edition,
  author,
  referenceListPrice,
  onLowestPriceFound,
  compact = false,
}: BookstorePriceCompareProps) {
  const [items, setItems] = useState<BookstorePriceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [lowestPrice, setLowestPrice] = useState<number | null>(null);
  const [lowestStoreName, setLowestStoreName] = useState<string | null>(null);
  const [googleRef, setGoogleRef] = useState<GoogleReferenceInfo | null>(null);
  const [hasEditionMismatch, setHasEditionMismatch] = useState(false);
  const [isStaticFallback, setIsStaticFallback] = useState(false);

  const onLowestRef = useRef(onLowestPriceFound);
  useEffect(() => {
    onLowestRef.current = onLowestPriceFound;
  }, [onLowestPriceFound]);

  const effectiveQuery = useMemo(() => {
    const cleanIsbn = isbn?.trim() ?? "";
    const check = cleanIsbn ? validateISBN(cleanIsbn) : null;
    if (check?.valid && check.isbn13) return check.isbn13;
    return title?.trim() || cleanIsbn;
  }, [isbn, title]);

  const fetchPrices = useCallback(async () => {
    if (!effectiveQuery || effectiveQuery.length < 2) {
      setItems([]);
      setLowestPrice(null);
      setLowestStoreName(null);
      return;
    }

    setLoading(true);
    setIsStaticFallback(false);
    try {
      const params = new URLSearchParams();
      if (isbn?.trim()) params.set("isbn", isbn.trim());
      if (title?.trim()) params.set("title", title.trim());
      if (edition?.trim()) params.set("edition", edition.trim());
      if (author?.trim()) params.set("author", author.trim());

      const res = await fetch(`/api/book-prices?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BookPricesResponse;

      setItems(data.items ?? []);
      setLowestPrice(data.lowestPrice ?? null);
      setLowestStoreName(data.lowestStoreName ?? null);
      setGoogleRef(data.googleReference ?? null);
      setHasEditionMismatch(Boolean(data.hasEditionMismatch));

      if (data.lowestPrice && data.lowestStoreName) {
        onLowestRef.current?.(data.lowestPrice, data.lowestStoreName);
      }
    } catch {
      setIsStaticFallback(true);
      setItems(buildStaticFallbackItems(effectiveQuery, referenceListPrice));
      setLowestPrice(null);
      setLowestStoreName(null);
      setGoogleRef(null);
      setHasEditionMismatch(false);
    } finally {
      setLoading(false);
    }
  }, [effectiveQuery, isbn, title, edition, author, referenceListPrice]);

  useEffect(() => {
    if (!effectiveQuery || effectiveQuery.length < 2) return;
    const timer = setTimeout(() => {
      void fetchPrices();
    }, 350);
    return () => clearTimeout(timer);
  }, [effectiveQuery, fetchPrices]);

  if (!effectiveQuery || effectiveQuery.length < 2) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Store className="h-4 w-4 text-[#2B7FA3]" />
            各大書店即時比價（6 大通路）
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            查詢關鍵字：<span className="font-mono font-semibold text-slate-700">{effectiveQuery}</span>
            {lowestPrice && lowestStoreName && (
              <span className="ml-2 font-bold text-emerald-700">
                · 目前最低 {lowestStoreName} NT$ {lowestPrice}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchPrices()}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-[#2B7FA3] hover:text-[#2B7FA3] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          重新比價
        </button>
      </div>

      {!loading && googleRef && (
        <div className="mt-2.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-[11px] text-sky-900">
          <span className="font-extrabold">Google 書目核對：</span>
          <span className="font-semibold">{googleRef.title}</span>
          {googleRef.publisher && ` · ${googleRef.publisher}`}
          {googleRef.publishedDate && `（${googleRef.publishedDate}）`}
          {googleRef.editionLabel && (
            <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
              {googleRef.editionLabel}
            </span>
          )}
          {googleRef.listPriceTwd && (
            <span className="ml-1.5 font-bold text-sky-800">
              · Google 參考定價 NT$ {googleRef.listPriceTwd}
            </span>
          )}
        </div>
      )}

      {!loading && hasEditionMismatch && (
        <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            部分書店抓到的書名或版次與目前填寫的版本不一致，已自動排除於最低價基準之外，點擊前請再核對商品頁版次。
          </span>
        </div>
      )}

      {loading ? (
        <div className={`mt-3 grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-xl border border-[#DCECEF] bg-white p-3"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-16 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : (
        <div className={`mt-3 grid gap-2 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {items.map((store) => {
            const discountBadge =
              store.price !== null
                ? store.discountText ??
                  formatDiscountLabel(store.price, store.listPrice, referenceListPrice)
                : store.discountText;

            return (
              <a
                key={store.id}
                href={store.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`group flex flex-col justify-between rounded-xl border p-3 transition ${
                  store.isLowest
                    ? "border-emerald-400 bg-emerald-50/90 shadow-sm ring-1 ring-emerald-300"
                    : store.editionMatch === "possible_mismatch"
                    ? "border-amber-300 bg-amber-50/60 hover:border-amber-400"
                    : "border-[#DCECEF] bg-white hover:border-[#2B7FA3]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900">
                        {store.name}
                      </span>
                      {store.isLowest && (
                        <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          🏆 全網最低價
                        </span>
                      )}
                      {store.matchedEdition && (
                        <span
                          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            store.editionMatch === "possible_mismatch"
                              ? "bg-amber-200 text-amber-900"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {store.matchedEdition}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {store.matchedTitle || store.subtitle}
                    </p>
                    {store.mismatchReason && (
                      <p className="mt-0.5 text-[10px] font-semibold text-amber-800">
                        ⚠️ {store.mismatchReason}
                      </p>
                    )}
                  </div>

                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-[#2B7FA3]" />
                </div>

                <div className="mt-2 flex items-baseline justify-between gap-2">
                  {store.price !== null ? (
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-sm font-black ${
                          store.isLowest ? "text-emerald-700" : "text-[#2B7FA3]"
                        }`}
                      >
                        NT$ {store.price}
                      </span>
                      {discountBadge && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {discountBadge}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-500">
                      點擊查看即時售價{discountBadge ? ` · ${discountBadge}` : ""}
                    </span>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      )}

      {isStaticFallback && (
        <p className="mt-2 text-[10px] text-slate-500">
          目前為離線／靜態備援模式，已為您產生 6 大書店帶入書號與書名的精準搜尋直達連結。
        </p>
      )}
    </div>
  );
}
