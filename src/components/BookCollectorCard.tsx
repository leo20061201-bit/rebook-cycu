"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpenCheck,
  ExternalLink,
  Heart,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import { BookCard, BookListing } from "@/types/rebook";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";

interface BookCollectorCardProps {
  book: BookCard;
  listings: BookListing[];
  isCollected: boolean;
  onToggleCollect: (bookId: string) => void;
  onOpenModal: (book: BookCard) => void;
}

export function BookCollectorCard({
  book,
  listings,
  isCollected,
  onToggleCollect,
  onOpenModal,
}: BookCollectorCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showRealCover = Boolean(book.coverUrl && failedUrl !== book.coverUrl);

  const availableListings = listings.filter((l) => l.isAvailable);
  const sellerCount = availableListings.length;
  const lowestPrice =
    sellerCount > 0 ? Math.min(...availableListings.map((l) => l.price)) : null;
  const hasDonation = availableListings.some((l) => l.mode === "免費捐贈");
  const dept = CYCU_DEPARTMENTS.find((d) => d.id === book.departmentId);

  // 依書籍 id hash 產生色相
  const hue = (book.id.charCodeAt(0) * 47 + book.id.charCodeAt(book.id.length - 1) * 13) % 360;
  const coverBg = `linear-gradient(160deg, hsl(${hue} 45% 52%), hsl(${(hue + 30) % 360} 42% 30%))`;

  return (
    <div className="perspective-1000 group aspect-[3/4] w-full">
      <div
        className={`preserve-3d relative h-full w-full transition-transform duration-500 ${
          flipped ? "rotate-y-180" : ""
        }`}
      >
        {/* ════════════════════════════════════════
            正面 — 書本封面
        ════════════════════════════════════════ */}
        <div
          onClick={() => onOpenModal(book)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenModal(book);
            }
          }}
          className={`backface-hidden absolute inset-0 flex cursor-pointer flex-col overflow-hidden card-hover ${
            isCollected
              ? "book-card-collected"
              : "book-card-uncollected"
          }`}
          style={{
            borderRadius: "20px",
            background: showRealCover ? "#0f172a" : coverBg,
            boxShadow: isCollected
              ? "0 0 0 2px #f2c14e, 0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)"
              : "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
          }}
        >
          {showRealCover ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={book.coverUrl}
                alt={book.title}
                onError={() => setFailedUrl(book.coverUrl ?? null)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(15,23,42,0.52) 0%, rgba(15,23,42,0.08) 38%, rgba(15,23,42,0.45) 68%, rgba(15,23,42,0.88) 100%)",
                }}
              />
            </>
          ) : (
            <>
              {/* 書脊（左側深色條） */}
              <div
                className="pointer-events-none absolute left-0 top-0 h-full w-3"
                style={{ background: "rgba(0,0,0,0.18)" }}
              />
              {/* 右上半透明大圓 */}
              <div
                className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full"
                style={{ background: "rgba(255,255,255,0.15)" }}
              />
              {/* 右下旋轉方塊 */}
              <div
                className="pointer-events-none absolute bottom-12 right-3 h-10 w-10 rounded-xl"
                style={{ background: "rgba(255,255,255,0.10)", transform: "rotate(12deg)" }}
              />
            </>
          )}

          {/* ── 頂部：No.編號 + 愛心 ── */}
          <div className="relative z-10 flex items-start justify-between px-4 pt-4">
            {/* No.001 標籤（白色半透明） */}
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{
                background: "rgba(255,255,255,0.22)",
                color: "#fff",
                fontFamily: "var(--font-display)",
                backdropFilter: "blur(4px)",
              }}
            >
              {book.catalogCode}
            </span>

            {/* 愛心收藏按鈕（右上白色圓形） */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCollect(book.id);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full shadow-md transition-all duration-200 active:scale-90"
              style={{
                background: "#fff",
                color: isCollected ? "#ec6a5a" : "#aab0bc",
              }}
              aria-label={isCollected ? "取消收藏書籍" : "收藏書籍"}
            >
              <Heart
                className="h-4 w-4 transition-all"
                style={isCollected ? { fill: "#ec6a5a" } : {}}
              />
            </button>
          </div>

          {/* 年級 + 翻面按鈕 */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-2">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ background: "rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.90)" }}
            >
              {book.grade}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              className="rounded-full p-1.5 transition"
              style={{ background: "rgba(255,255,255,0.20)", color: "rgba(255,255,255,0.75)" }}
              aria-label="翻轉書籍背面"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
          </div>

          {/* 彈性空間 */}
          <div className="flex-1" />

          {/* ── 底部：書名、作者、標籤、賣家數 ── */}
          <div className="relative z-10 px-4 pb-4 space-y-1.5">
            <h3
              className="line-clamp-2 text-[15px] font-bold leading-snug text-white drop-shadow-sm"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {book.title}
            </h3>
            <p className="line-clamp-1 text-[12px] font-medium" style={{ color: "rgba(255,255,255,0.75)" }}>
              {book.author}
            </p>

            {/* 系所・年級・課程（次要資訊） */}
            {dept && (
              <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.65)" }}>
                {dept.shortName}・{book.courseName}
              </p>
            )}

            {/* 狀態 + 價格 */}
            <div className="flex items-center justify-between pt-1">
              {sellerCount > 0 ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{ background: "var(--success-bg)", color: "var(--success-text)" }}
                >
                  <ShoppingBag className="h-3 w-3" />
                  {hasDonation ? "可購買／贈書" : "可購買"}
                </span>
              ) : (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ background: "rgba(255,255,255,0.20)", color: "rgba(255,255,255,0.80)" }}
                >
                  暫無庫存
                </span>
              )}
              {lowestPrice !== null && (
                <span
                  className="text-[13px] font-bold"
                  style={{ color: "#fff", fontFamily: "var(--font-display)" }}
                >
                  {lowestPrice === 0 ? "免費" : `NT$${lowestPrice}`}
                </span>
              )}
            </div>
            {/* X 位賣家 */}
            {sellerCount > 0 && (
              <p className="text-right text-[11px]" style={{ color: "rgba(255,255,255,0.65)" }}>
                {sellerCount} 位賣家
              </p>
            )}
          </div>
        </div>

        {/* ════════════════════════════════════════
            背面 — 課程與館藏資訊
        ════════════════════════════════════════ */}
        <div
          className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-hidden p-4 shadow-lg"
          style={{
            borderRadius: "20px",
            background: `linear-gradient(160deg, hsl(${hue} 40% 42%), hsl(${(hue + 30) % 360} 36% 25%))`,
          }}
        >
          <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full" style={{ background: "rgba(255,255,255,0.10)" }} />
          <div className="pointer-events-none absolute -bottom-6 -left-6 h-20 w-20 rounded-full" style={{ background: "rgba(0,0,0,0.10)" }} />

          <div className="relative z-10 space-y-3">
            {/* 書名 + 翻回 */}
            <div className="flex items-start justify-between gap-2">
              <h4 className="line-clamp-2 text-sm font-extrabold text-white leading-snug">
                {book.title}
              </h4>
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition"
                style={{ background: "rgba(255,255,255,0.20)" }}
              >
                <RefreshCw className="h-3 w-3" />
                翻回
              </button>
            </div>

            {/* 課程資訊 */}
            <div
              className="space-y-1.5 rounded-xl p-2.5 text-xs text-white backdrop-blur-sm"
              style={{ background: "rgba(255,255,255,0.15)" }}
            >
              <div className="flex justify-between gap-2">
                <span style={{ color: "rgba(255,255,255,0.60)" }}>對應課程</span>
                <span className="font-semibold text-right">{book.courseName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: "rgba(255,255,255,0.60)" }}>授課教師</span>
                <span className="font-semibold">{book.instructor}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: "rgba(255,255,255,0.60)" }}>年級</span>
                <span className="font-semibold">{book.grade}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: "rgba(255,255,255,0.60)" }}>ISBN</span>
                <span className="font-mono" style={{ color: "rgba(255,255,255,0.80)" }}>{book.isbn}</span>
              </div>
            </div>

            {/* 圖書館館藏 */}
            <div
              className="rounded-xl p-2.5 text-xs text-white backdrop-blur-sm"
              style={{ background: "rgba(255,255,255,0.15)" }}
            >
              <div className="flex items-center gap-1.5 font-bold mb-1">
                <BookOpenCheck className="h-3.5 w-3.5" />
                張靜愚紀念圖書館
              </div>
              <p style={{ color: "rgba(255,255,255,0.85)" }}>
                點擊詳細頁可複製書目關鍵字前往中原圖書館查詢館藏
              </p>
            </div>
          </div>

          {/* 操作按鈕 */}
          <div className="relative z-10 flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenModal(book)}
              className="w-full rounded-xl py-2 text-xs font-bold transition"
              style={{ background: "rgba(255,255,255,0.90)", color: "var(--text-main)" }}
            >
              查看比價與預約
            </button>
            <Link
              href={`/books/${book.id}`}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold text-white transition"
              style={{ background: "rgba(255,255,255,0.15)", borderColor: "rgba(255,255,255,0.30)" }}
            >
              前往詳細頁
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
