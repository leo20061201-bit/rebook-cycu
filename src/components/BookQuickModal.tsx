"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookOpen,
  CalendarClock,
  ExternalLink,
  Library,
  MapPin,
  Pencil,
  Sparkles,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { BookCard, BookListing } from "@/types/rebook";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import {
  getCycuLibrarySearchUrl,
  getLibrarySearchQuery,
} from "@/lib/isbn";
import { AddCatalogBookModal } from "@/components/AddCatalogBookModal";
import { BookCoverArt } from "@/components/BookCoverArt";
import { BookingModal } from "@/components/BookingModal";
import {
  SellerRatingModal,
  SellerSummary,
} from "@/components/SellerRatingModal";

interface BookQuickModalProps {
  book: BookCard | null;
  onClose: () => void;
  onRequestWishlist?: (book: BookCard) => void;
}

export function BookQuickModal({
  book,
  onClose,
  onRequestWishlist,
}: BookQuickModalProps) {
  const { books, listings, collectionIds, toggleCollect, deleteCatalogBook, pushToast } =
    useRebook();
  const [selectedListing, setSelectedListing] = useState<BookListing | null>(null);
  const [inspectSeller, setInspectSeller] = useState<SellerSummary | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!book) return null;

  const liveBook = books.find((b) => b.id === book.id) ?? book;
  const isCollected = collectionIds.includes(liveBook.id);
  const dept = CYCU_DEPARTMENTS.find((d) => d.id === liveBook.departmentId);
  const college = CYCU_COLLEGES.find((c) => c.id === liveBook.collegeId);
  const bookListings = listings.filter(
    (l) => l.bookId === liveBook.id && l.isAvailable
  );

  const bookstoreLinks = [
    {
      name: "博客來比價",
      url: `https://search.books.com.tw/search/query/key/${encodeURIComponent(book.isbn)}/cat/all`,
    },
    {
      name: "誠品線上",
      url: `https://www.eslite.com/Search?keyword=${encodeURIComponent(book.isbn)}`,
    },
    {
      name: "天瓏網路書店",
      url: `https://www.tenlong.com.tw/search?keyword=${encodeURIComponent(book.title)}`,
    },
  ];

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-[#F7FBFC] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2B7FA3] px-3 py-1 font-mono text-xs font-bold text-white">
                #{book.catalogCode}
              </span>
              <span className="rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
                {college?.shortName} · {dept?.shortName} · {book.grade}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white p-2 text-slate-500 shadow-xs hover:bg-slate-100 hover:text-slate-800"
              aria-label="關閉書籍詳情"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Main Book Info */}
          <div className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[170px_1fr] sm:p-5">
            <div className="mx-auto h-56 w-40 shrink-0 sm:mx-0 sm:w-full">
              <BookCoverArt book={book} deptName={dept?.shortName} />
            </div>

            <div className="flex flex-col justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {book.title}
                </h2>
                {book.subtitle && (
                  <p className="text-xs font-medium text-slate-500">{book.subtitle}</p>
                )}

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-slate-400">作者</dt>
                    <dd className="font-semibold text-slate-800">{book.author}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">使用課程／授課教師</dt>
                    <dd className="font-semibold text-slate-800">
                      {book.courseName}（{book.instructor}）
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">出版社／版本</dt>
                    <dd className="font-semibold text-slate-800">
                      {book.publisher} · {book.edition}（{book.publishYear}）
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">ISBN</dt>
                    <dd className="font-mono font-semibold text-slate-800">
                      {book.isbn}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => toggleCollect(book.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    isCollected
                      ? "bg-[#E8F5F8] text-[#2B7FA3] border border-[#2B7FA3]/30"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Bookmark
                    className={`h-4 w-4 ${isCollected ? "fill-[#2B7FA3]" : ""}`}
                  />
                  {isCollected ? "已收藏至圖鑑" : "收藏此書籍"}
                </button>

                <Link
                  href={`/books/${liveBook.id}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#47A1BE]"
                >
                  <BookOpen className="h-4 w-4" />
                  開啟書籍詳細頁與預約面交
                </Link>

                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCECEF] bg-white px-3.5 py-2 text-xs font-bold text-[#243B4A] transition hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  編輯圖鑑
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    刪除課本
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
                    <span className="font-bold text-rose-800">確定刪除？</span>
                    <button
                      type="button"
                      onClick={() => {
                        deleteCatalogBook(liveBook.id);
                        setConfirmDelete(false);
                        onClose();
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                    >
                      確認
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CYCU Library + New Price Comparison */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2B7FA3]">
                  <Library className="h-4 w-4" />
                  {book.libraryHolding.branch}
                </span>
                <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold text-sky-700">
                  教師指定參考書請留意借期
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                點擊下方按鈕將複製關鍵字「{getLibrarySearchQuery(book)}」並前往中原圖書館查詢實際館藏與索書號。
              </p>
              <a
                href={getCycuLibrarySearchUrl(getLibrarySearchQuery(book))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  const q = getLibrarySearchQuery(book);
                  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(q).then(() => {
                      pushToast(`已複製查詢關鍵字「${q}」，已開啟中原圖書館查詢`, "info");
                    }).catch(() => {});
                  }
                }}
                className="mt-2.5 inline-flex items-center gap-1 rounded-xl bg-[#2B7FA3] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e5bb8]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                前往中原圖書館查詢
              </a>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Store className="h-4 w-4 text-amber-600" />
                  新書參考價與外部書店比價
                </span>
                <span className="text-sm font-extrabold text-slate-900">
                  約 NT$ {book.newBookPrice}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {bookstoreLinks.map((site) => (
                  <a
                    key={site.name}
                    href={site.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-[#2B7FA3]/40 hover:text-[#2B7FA3]"
                  >
                    {site.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Campus Sellers Section */}
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                校內二手書賣家（共 {bookListings.length} 筆可預約）
              </h3>
              <Link
                href={`/sell?bookId=${book.id}`}
                onClick={onClose}
                className="text-xs font-bold text-[#2B7FA3] hover:underline"
              >
                + 我有這本書要上架
              </Link>
            </div>

            {bookListings.length > 0 ? (
              <div className="space-y-2.5">
                {bookListings.map((listing) => (
                  <div
                    key={listing.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F7FBFC]/70 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectSeller({
                              sellerId: listing.sellerId,
                              sellerName: listing.sellerName,
                              sellerDepartment: listing.sellerDepartment,
                              sellerAvatarColor: listing.sellerAvatarColor,
                              sellerRating: listing.sellerRating,
                              sellerCompletedCount: listing.sellerCompletedCount,
                            })
                          }
                          title="點擊頭像查看賣家歷史評分"
                          className="group/av relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs transition hover:scale-105 hover:ring-2 hover:ring-[#2B7FA3]/40"
                          style={{ backgroundColor: listing.sellerAvatarColor }}
                        >
                          {listing.sellerName.slice(0, 1)}
                        </button>
                        <span className="font-bold text-slate-900 text-sm">
                          {listing.sellerName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setInspectSeller({
                              sellerId: listing.sellerId,
                              sellerName: listing.sellerName,
                              sellerDepartment: listing.sellerDepartment,
                              sellerAvatarColor: listing.sellerAvatarColor,
                              sellerRating: listing.sellerRating,
                              sellerCompletedCount: listing.sellerCompletedCount,
                            })
                          }
                          className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100"
                          title="點擊查看賣家歷史評分"
                        >
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {listing.sellerRating.toFixed(1)}（{listing.sellerCompletedCount} 次完成）
                        </button>
                        <span className="rounded-md bg-[#E8F5F8] px-2 py-0.5 text-[11px] font-bold text-[#2B7FA3]">
                          {listing.condition}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {listing.notesLevel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#2B7FA3]" />
                          {listing.meetupLocations.join(" / ")}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5 text-teal-700" />
                          {listing.meetupDateRange}（{listing.meetupTimeSlots[0]}）
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <div className="text-left sm:text-right">
                        <span className="block text-[10px] font-semibold text-slate-400">
                          {listing.mode}
                        </span>
                        <span className="text-base font-extrabold text-[#2B7FA3]">
                          {listing.price === 0 ? "免費贈書" : `NT$ ${listing.price}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedListing(listing)}
                        className="rounded-xl bg-[#2B7FA3] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#47A1BE]"
                      >
                        預約面交
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                <p className="text-sm font-bold text-slate-700">
                  目前尚無校內賣家刊登此書
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  你可以先加入許願清單，有人上架時系統會示範通知你；或先查詢圖書館館藏。
                </p>
                {onRequestWishlist && (
                  <button
                    type="button"
                    onClick={() => {
                      onRequestWishlist(book);
                      onClose();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-600"
                  >
                    <Sparkles className="h-4 w-4" />
                    加入書籍許願清單
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedListing && (
        <BookingModal
          book={book}
          listing={selectedListing}
          onClose={() => setSelectedListing(null)}
        />
      )}

      <SellerRatingModal
        seller={inspectSeller}
        onClose={() => setInspectSeller(null)}
      />

      <AddCatalogBookModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingBook={liveBook}
      />
    </>
  );
}
