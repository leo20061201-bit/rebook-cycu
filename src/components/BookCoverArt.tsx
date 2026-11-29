"use client";

import { BookCard } from "@/types/rebook";

interface BookCoverArtProps {
  book: BookCard;
  deptName?: string;
  compact?: boolean;
}

export function BookCoverArt({ book, deptName, compact = false }: BookCoverArtProps) {
  if (book.coverUrl) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-100 shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={book.coverUrl}
          alt={book.title}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-3 text-white">
          <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px] backdrop-blur-sm">
            {book.catalogCode}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl p-4 text-white shadow-lg"
      style={{
        background: `linear-gradient(145deg, ${book.coverPalette.bgFrom} 0%, ${book.coverPalette.bgTo} 100%)`,
      }}
    >
      {/* 裝飾圓形（右上，仿收藏卡風格） */}
      <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/15" />
      <div className="pointer-events-none absolute right-6 top-8 h-14 w-14 rounded-full bg-white/10" />

      {/* 裝飾小方塊（右下） */}
      {!compact && (
        <div className="pointer-events-none absolute bottom-16 right-4 h-10 w-10 rounded-xl bg-white/10" />
      )}

      {/* 頂部：系所 + badge */}
      <div className="relative z-10 flex items-start justify-between">
        <div>
          {deptName && (
            <p className="text-[11px] font-medium text-white/85">{deptName}</p>
          )}
        </div>
        {!compact && (
          <span className="rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-900 shadow-sm">
            {book.coverPalette.badge}
          </span>
        )}
      </div>

      {/* 彈性空間 */}
      <div className="flex-1" />

      {/* 底部：書名、作者、版本 */}
      <div className="relative z-10 space-y-1.5">
        <h4
          className={`font-extrabold leading-snug text-white drop-shadow-sm ${
            compact ? "line-clamp-3 text-xs" : "line-clamp-3 text-base"
          }`}
        >
          {book.title}
        </h4>
        {!compact && book.subtitle && (
          <p className="line-clamp-1 text-[11px] text-white/70">{book.subtitle}</p>
        )}
        <div className="flex items-center justify-between gap-2 border-t border-white/20 pt-2 text-[11px] text-white/80">
          <span className="line-clamp-1 font-medium">{book.author}</span>
          <span className="shrink-0 rounded-full bg-black/20 px-2 py-0.5 font-medium">
            {book.edition}
          </span>
        </div>
      </div>
    </div>
  );
}
