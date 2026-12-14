"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Info,
  RefreshCw,
  Store,
} from "lucide-react";
import type {
  BookPricesApiResponse,
  BookPriceSummary,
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
  onAveragePriceFound?: (
    averagePrice: number,
    lowestPrice: number | null,
    lowestStoreName: string | null
  ) => void;
  compact?: boolean;
}

function cleanClientTitle(raw: string): string {
  return (
    raw
      .replace(/\([^)]*\)/g, " ")
      .replace(/（[^）]*）/g, " ")
      .split(/[:：|｜]/)[0]
      ?.replace(/\s+/g, " ")
      .trim()
      .slice(0, 36) || raw.trim()
  );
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
      id: "tenlong",
      name: "天瓏網路書店",
      subtitle: "資工／理工／大專教科書",
      url: `https://www.tenlong.com.tw/search?keyword=${encoded}`,
      refDiscount: 0.9,
    },
    {
      id: "sanmin",
      name: "三民網路書店",
      subtitle: "大專中文／原文教科書",
      url: `https://www.sanmin.com.tw/search/index/?ct=K&qu=${encoded}`,
      refDiscount: 0.85,
    },
    {
      id: "caves",
      name: "敦煌書局",
      subtitle: "大學原文／英語教材主力",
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
      id: "eslite",
      name: "誠品線上",
      subtitle: "中文／外文圖書",
      url: `https://www.eslite.com/Search?keyword=${encoded}`,
      refDiscount: 0.85,
    },
  ];

  return presets.map((p) => ({
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    price: null,
    listPrice: referenceListPrice ?? null,
    discountText: referenceListPrice
      ? `約 ${Math.round(p.refDiscount * 100)}折（參考 NT$ ${Math.round(
          referenceListPrice * p.refDiscount
        )}）`
      : `常見 ${Math.round(p.refDiscount * 100)}折起`,
    url: p.url,
    searchFallbackUrl: p.url,
    linkType: "search",
    status: "fallback",
    isLowest: false,
    includedInAverage: false,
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
  onAveragePriceFound,
  compact = false,
}: BookstorePriceCompareProps) {
  const [items, setItems] = useState<BookstorePriceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<BookPriceSummary | null>(null);
  const [googleRef, setGoogleRef] = useState<GoogleReferenceInfo | null>(null);
  const [isStaticFallback, setIsStaticFallback] = useState(false);
  const [isCached, setIsCached] = useState(false);

  const onLowestRef = useRef(onLowestPriceFound);
  const onAverageRef = useRef(onAveragePriceFound);
  useEffect(() => {
    onLowestRef.current = onLowestPriceFound;
    onAverageRef.current = onAveragePriceFound;
  }, [onLowestPriceFound, onAveragePriceFound]);

  const effectiveQuery = useMemo(() => {
    const cleanIsbn = isbn?.trim() ?? "";
    const check = cleanIsbn ? validateISBN(cleanIsbn) : null;
    if (check?.valid && check.isbn13) return check.isbn13;
    return title?.trim() ? cleanClientTitle(title) : "";
  }, [isbn, title]);

  const fetchPrices = useCallback(
    async (forceRefresh = false) => {
      if (!effectiveQuery || effectiveQuery.length < 2) {
        setItems([]);
        setSummary(null);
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
        if (forceRefresh) params.set("refresh", "1");

        const res = await fetch(`/api/book-prices?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as BookPricesApiResponse;

        setItems(data.items ?? []);
        setSummary(data.summary ?? null);
        setGoogleRef(data.googleReference ?? null);
        setIsCached(Boolean(data.cached));

        const low = data.summary?.lowestPrice ?? data.lowestPrice;
        const lowName = data.summary?.lowestStoreName ?? data.lowestStoreName;
        if (low && lowName) {
          onLowestRef.current?.(low, lowName);
        }
        if (data.summary?.averagePrice) {
          onAverageRef.current?.(
            data.summary.averagePrice,
            low ?? null,
            lowName ?? null
          );
        }
      } catch {
        setIsStaticFallback(true);
        setIsCached(false);
        setItems(buildStaticFallbackItems(effectiveQuery, referenceListPrice));
        setSummary({
          averagePrice: null,
          lowestPrice: null,
          lowestStoreName: null,
          highestPrice: null,
          validPriceCount: 0,
          excludedOutlierCount: 0,
          hasEditionMismatch: false,
          statusMessage:
            "暫無網路書局即時報價，請點擊下方書局連結確認或手動輸入參考價",
        });
        setGoogleRef(null);
      } finally {
        setLoading(false);
      }
    },
    [effectiveQuery, isbn, title, edition, author, referenceListPrice]
  );

  useEffect(() => {
    if (!effectiveQuery || effectiveQuery.length < 2) return;
    const timer = setTimeout(() => {
      void fetchPrices(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [effectiveQuery, fetchPrices]);

  if (!effectiveQuery || effectiveQuery.length < 2) {
    return null;
  }

  const averagePrice = summary?.averagePrice ?? null;
  const lowestPrice = summary?.lowestPrice ?? null;
  const lowestStoreName = summary?.lowestStoreName ?? null;
  const validPriceCount = summary?.validPriceCount ?? 0;

  return (
    <div className="rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Store className="h-4 w-4 text-[#2B7FA3]" />
            各大書局即時查價與市場均價（5 大通路）
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            查詢關鍵字：
            <span className="font-mono font-semibold text-slate-700">
              {effectiveQuery}
            </span>
            {isCached && (
              <span className="ml-1.5 rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                快取命中
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchPrices(true)}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-[#2B7FA3] hover:text-[#2B7FA3] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          重新比價
        </button>
      </div>

      {/* 市場參考均價與最低價摘要 */}
      {!loading && summary && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs">
          {averagePrice !== null ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#E8F5F8] px-2.5 py-1 font-extrabold text-[#2B7FA3]">
                市場參考均價 NT$ {averagePrice}
              </span>
              {lowestPrice !== null && lowestStoreName && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                  🏆 最低 {lowestStoreName} NT$ {lowestPrice}
                </span>
              )}
              <span className="text-[11px] text-slate-500">
                （共 {validPriceCount} 家書局有效報價
                {summary.excludedOutlierCount > 0
                  ? `，已過濾 ${summary.excludedOutlierCount} 筆異常價`
                  : ""}
                ）
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              {summary.statusMessage}
            </span>
          )}
        </div>
      )}

      {!loading && googleRef && (
        <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-[11px] text-sky-900">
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

      {!loading && summary?.hasEditionMismatch && (
        <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            部分書店抓到的書名或版次與目前填寫的版本不一致，已自動排除於均價與最低價基準之外，點擊前請再核對商品頁版次。
          </span>
        </div>
      )}

      {loading ? (
        <div
          className={`mt-3 grid gap-2 ${
            compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-18 animate-pulse rounded-xl border border-[#DCECEF] bg-white p-3"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-16 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`mt-3 grid gap-2 ${
            compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {items.map((store) => {
            const discountBadge =
              store.price !== null
                ? store.discountText ??
                  formatDiscountLabel(
                    store.price,
                    store.listPrice,
                    referenceListPrice
                  )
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
                      <span
                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                          store.linkType === "direct"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {store.linkType === "direct" ? "商品直達" : "站內搜尋"}
                      </span>
                      {store.isLowest && (
                        <span className="inline-flex items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          🏆 最低價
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
                      點擊前往站內搜尋{discountBadge ? ` · ${discountBadge}` : ""}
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
          目前為離線備援模式，已為您產生 5 大書局帶入純數字書號或書名的驗證搜尋連結。
        </p>
      )}
    </div>
  );
}
