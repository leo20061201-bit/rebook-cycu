"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BellPlus,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Gift,
  Library,
  MapPin,
  MessageCircle,
  PlusCircle,
  Repeat,
  ShieldCheck,
  Star,
  Store,
} from "lucide-react";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import { useChat } from "@/context/ChatContext";
import {
  getCycuLibrarySearchUrl,
  getLibrarySearchQuery,
  normalizeIsbn,
} from "@/lib/isbn";
import { BookCoverArt } from "@/components/BookCoverArt";
import { BookingModal } from "@/components/BookingModal";
import { WishlistModal } from "@/components/WishlistModal";
import {
  SellerRatingModal,
  SellerSummary,
} from "@/components/SellerRatingModal";
import { BookListing, ListingMode, MeetupLocation } from "@/types/rebook";

const MEETUP_LOCATIONS: MeetupLocation[] = [
  "全人村",
  "教學大樓",
  "活動中心",
  "正門口",
];

export default function BookDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { books, listings, collectionIds, toggleCollect, pushToast } = useRebook();
  const { openConversationWithSeller } = useChat();
  const [openingChatListingId, setOpeningChatListingId] = useState<string | null>(null);
  const [copiedLibQuery, setCopiedLibQuery] = useState(false);

  const [selectedLocation, setSelectedLocation] = useState<string>("all");
  const [selectedMode, setSelectedMode] = useState<ListingMode | "all">("all");
  const [bookingListing, setBookingListing] = useState<BookListing | null>(null);
  const [inspectSeller, setInspectSeller] = useState<SellerSummary | null>(null);
  const [wishlistOpen, setWishlistOpen] = useState(false);

  const book = books.find((b) => b.id === params.id);

  const bookListings = useMemo(() => {
    if (!book) return [];
    return listings
      .filter((l) => l.bookId === book.id && l.isAvailable)
      .filter((l) =>
        selectedLocation === "all"
          ? true
          : l.meetupLocations.includes(selectedLocation as MeetupLocation)
      )
      .filter((l) => (selectedMode === "all" ? true : l.mode === selectedMode))
      .sort((a, b) => a.price - b.price);
  }, [book, listings, selectedLocation, selectedMode]);

  if (!book) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900">
          找不到這張書籍資料
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          這本書可能尚未建立或示範資料已被重設。
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-2.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          回到首頁書籍圖鑑牆
        </Link>
      </div>
    );
  }

  const isCollected = collectionIds.includes(book.id);
  const dept = CYCU_DEPARTMENTS.find((d) => d.id === book.departmentId);
  const college = CYCU_COLLEGES.find((c) => c.id === book.collegeId);
  const allActiveListings = listings.filter(
    (l) => l.bookId === book.id && l.isAvailable
  );
  const lowestPrice =
    allActiveListings.length > 0
      ? Math.min(...allActiveListings.map((l) => l.price))
      : null;

  const normalizedBookIsbn = normalizeIsbn(book.isbn ?? "");
  const cleanIsbn13 =
    normalizedBookIsbn.valid && normalizedBookIsbn.isbn13
      ? normalizedBookIsbn.isbn13
      : null;
  const bookstoreSearchKeyword = cleanIsbn13 ?? book.title;

  const bookstoreLinks = [
    {
      name: "博客來",
      url: `https://search.books.com.tw/search/query/key/${encodeURIComponent(bookstoreSearchKeyword)}/cat/all`,
    },
    {
      name: "誠品線上",
      url: `https://www.eslite.com/Search?keyword=${encodeURIComponent(bookstoreSearchKeyword)}`,
    },
    {
      name: "金石堂",
      url: `https://www.kingstone.com.tw/search/key/${encodeURIComponent(bookstoreSearchKeyword)}`,
    },
    {
      name: "天瓏網路書店",
      url: `https://www.tenlong.com.tw/search?keyword=${encodeURIComponent(bookstoreSearchKeyword)}`,
    },
  ];

  const libraryQuery = getLibrarySearchQuery(book);
  const cycuLibraryUrl = getCycuLibrarySearchUrl(libraryQuery);

  const handleOpenCycuLibrary = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(libraryQuery)
        .then(() => {
          setCopiedLibQuery(true);
          pushToast(
            `已複製查詢關鍵字「${libraryQuery}」，已開啟中原圖書館查詢`,
            "info"
          );
          setTimeout(() => setCopiedLibQuery(false), 3500);
        })
        .catch(() => {
          pushToast("已開啟中原圖書館查詢頁面", "info");
        });
    } else {
      pushToast("已開啟中原圖書館查詢頁面", "info");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 hover:text-[#2B7FA3]"
        >
          <ArrowLeft className="h-4 w-4" />
          返回系所書籍圖鑑牆
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleCollect(book.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              isCollected
                ? "border border-[#2B7FA3]/30 bg-[#E8F5F8] text-[#2B7FA3]"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Bookmark
              className={`h-4 w-4 ${isCollected ? "fill-[#2B7FA3]" : ""}`}
            />
            {isCollected ? "已收藏至圖鑑" : "收藏這張書籍"}
          </button>

          <Link
            href={`/sell?bookId=${book.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#47A1BE]"
          >
            <PlusCircle className="h-4 w-4" />
            我有這本書要上架
          </Link>
        </div>
      </div>

      {/* Main Book Card Info */}
      <section className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[240px_1fr] md:p-7">
        <div className="mx-auto h-72 w-52 shrink-0 md:mx-0 md:h-80 md:w-full">
          <BookCoverArt book={book} deptName={dept?.shortName} />
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2B7FA3] px-3 py-1 font-mono text-xs font-bold text-white">
                #{book.catalogCode}
              </span>
              <span className="rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
                {college?.name} · {dept?.name} · {book.grade}
              </span>
              {book.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
                >
                  #{tag}
                </span>
              ))}
            </div>

            <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              {book.title}
            </h1>
            {book.subtitle && (
              <p className="mt-1 text-sm font-medium text-slate-500">
                {book.subtitle}
              </p>
            )}

            <dl className="mt-5 grid gap-3 rounded-2xl bg-[#F7FBFC] p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-400">作者</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{book.author}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">使用課程</dt>
                <dd className="mt-0.5 font-bold text-slate-800">
                  {book.courseName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">授課老師</dt>
                <dd className="mt-0.5 font-bold text-slate-800">
                  {book.instructor}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">出版社</dt>
                <dd className="mt-0.5 font-bold text-slate-800">
                  {book.publisher}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">版本與年份</dt>
                <dd className="mt-0.5 font-bold text-slate-800">
                  {book.edition}（{book.publishYear} 年）
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">ISBN-13</dt>
                <dd className="mt-0.5 font-mono font-bold text-slate-800">
                  {cleanIsbn13 ?? "暫無 ISBN（自編或待補）"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <p className="text-xs text-slate-500">校內最低二手價 vs 新書價</p>
              <div className="mt-0.5 flex items-baseline gap-2.5">
                <span className="text-2xl font-black text-[#2B7FA3]">
                  {lowestPrice !== null
                    ? lowestPrice === 0
                      ? "免費贈書 NT$ 0"
                      : `NT$ ${lowestPrice}`
                    : "目前暫無賣家"}
                </span>
                <span className="text-xs text-slate-400 line-through">
                  新書約 NT$ {book.newBookPrice}
                </span>
                {lowestPrice !== null && book.newBookPrice > lowestPrice && (
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700">
                    現省 NT$ {book.newBookPrice - lowestPrice}
                  </span>
                )}
              </div>
            </div>

            <a
              href="#seller-list"
              className="rounded-2xl bg-[#2B7FA3] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#47A1BE]"
            >
              查看 {allActiveListings.length} 位校內賣家
            </a>
          </div>
        </div>
      </section>

      {/* CYCU Library & External Bookstore Price Comparison */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-sky-200 bg-sky-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#2B7FA3]">
              <Library className="h-5 w-5" />
              中原大學圖書館館藏查詢
            </h2>
            <span className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-700">
              關鍵字：{libraryQuery}
            </span>
          </div>

          <div className="mt-3 space-y-2.5 rounded-2xl bg-white/90 p-4 text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-slate-900">
              {book.libraryHolding.branch}
            </p>
            <p>
              本平台不直接抓取校方即時借閱狀態，點擊按鈕後將複製查詢關鍵字並前往中原大學張靜愚紀念圖書館查詢實際館藏與索書號。
            </p>
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-amber-900">
              <p className="font-extrabold">📌 指定參考書與流通狀態提醒</p>
              <p className="mt-1 leading-relaxed">
                大一英文、通識或系上必修教材常被列為「教師指定參考書」，可能置於指定參考書專區、限館內閱覽或有較短借期／不可續借等流通限制；前往查詢時請務必留意館藏地與借閱規則，若需長期自修或畫記，建議搭配校內二手書流通。
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <a
              href={cycuLibraryUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleOpenCycuLibrary}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1e5bb8]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              前往中原圖書館查詢
            </a>
            {copiedLibQuery && (
              <span className="text-[11px] font-bold text-teal-700">
                ✓ 已複製查詢關鍵字「{libraryQuery}」
              </span>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Store className="h-5 w-5 text-amber-600" />
              新書價格比較與外部書店查詢
            </h2>
            <span className="text-sm font-extrabold text-slate-800">
              參考定價 NT$ {book.newBookPrice}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            若校內暫時找不到合適版本，可先點擊下方外部書店透過 ISBN 快速比價新書。
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {bookstoreLinks.map((site) => (
              <a
                key={site.name}
                href={site.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F7FBFC] px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:border-[#2B7FA3]/40 hover:bg-white hover:text-[#2B7FA3]"
              >
                <span>{site.name}搜尋</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Sellers Comparison List */}
      <section
        id="seller-list"
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-4 flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              校內二手書賣家列表（{bookListings.length} 筆符合）
            </h2>
            <p className="text-xs text-slate-500">
              可依面交地點或流通方式篩選，比較書況、筆記與評價後直接預約校內面交。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#2B7FA3]"
            >
              <option value="all">全部面交地點</option>
              {MEETUP_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  中原 {loc}
                </option>
              ))}
            </select>

            <select
              value={selectedMode}
              onChange={(e) =>
                setSelectedMode(e.target.value as ListingMode | "all")
              }
              className="rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#2B7FA3]"
            >
              <option value="all">全部流通方式</option>
              <option value="出售">二手出售</option>
              <option value="免費捐贈">免費捐贈</option>
              <option value="開放交換">開放交換</option>
            </select>
          </div>
        </div>

        {bookListings.length > 0 ? (
          <div className="space-y-4">
            {bookListings.map((listing) => (
              <div
                key={listing.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-[#F7FBFC]/70 p-4 transition hover:border-[#2B7FA3]/35 hover:bg-white lg:flex-row lg:items-center"
              >
                <div className="space-y-2.5">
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
                      title="點擊賣家頭像查看歷史評分"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs transition hover:scale-105 hover:ring-2 hover:ring-[#2B7FA3]/40"
                      style={{ backgroundColor: listing.sellerAvatarColor }}
                    >
                      {listing.sellerName.slice(0, 1)}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {listing.sellerName}
                        </span>
                        <span className="text-xs text-slate-500">
                          {listing.sellerDepartment}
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
                          title="點擊查看賣家歷史評分"
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 transition hover:bg-amber-100"
                        >
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {listing.sellerRating.toFixed(1)}（{listing.sellerCompletedCount} 次成交 · 點頭像看評分）
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {listing.mode === "免費捐贈" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                        <Gift className="h-3.5 w-3.5" />
                        免費捐贈傳承
                      </span>
                    )}
                    {listing.mode === "開放交換" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                        <Repeat className="h-3.5 w-3.5" />
                        開放換書
                      </span>
                    )}
                    <span className="rounded-full bg-[#E8F5F8] px-2.5 py-0.5 text-xs font-bold text-[#2B7FA3]">
                      書況：{listing.condition}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 border border-slate-200">
                      {listing.notesLevel}
                    </span>
                    {listing.bonusMaterials && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        {listing.bonusMaterials}
                      </span>
                    )}
                    {listing.isDemoAiRecognized && (
                      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 border border-purple-200">
                        模擬 AI 辨識上架
                      </span>
                    )}
                  </div>

                  {/* Meetup Info */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <MapPin className="h-4 w-4 text-[#2B7FA3]" />
                      可面交地點：{listing.meetupLocations.join("、")}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <CalendarClock className="h-4 w-4 text-teal-700" />
                      可面交時間：{listing.meetupDateRange}（
                      {listing.meetupTimeSlots.join(" / ")}）
                    </span>
                  </div>

                  {listing.note && (
                    <p className="rounded-xl bg-slate-100/80 px-3 py-2 text-xs text-slate-600">
                      賣家補充：「{listing.note}」
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-200/70 pt-3 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
                  <div className="lg:text-right">
                    <span className="block text-[11px] font-semibold text-slate-400">
                      {listing.mode}價格
                    </span>
                    <span className="text-2xl font-black text-[#2B7FA3]">
                      {listing.price === 0 ? "免費 NT$ 0" : `NT$ ${listing.price}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={openingChatListingId === listing.id}
                      onClick={async () => {
                        setOpeningChatListingId(listing.id);
                        const conv = await openConversationWithSeller({
                          seller: {
                            id: listing.sellerId,
                            name: listing.sellerName,
                            avatar: listing.sellerName.slice(0, 1),
                          },
                          product: {
                            id: book.id,
                            title: book.title,
                            price: listing.price,
                            imageUrl: book.coverUrl,
                            url: `/books/${book.id}`,
                          },
                        });
                        setOpeningChatListingId(null);
                        if (conv) {
                          router.push(`/chat?roomId=${encodeURIComponent(conv.id)}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-[#2B7FA3]/35 bg-[#E8F5F8] px-4 py-2.5 text-sm font-bold text-[#2B7FA3] transition hover:bg-[#d8eaf5] disabled:opacity-60"
                    >
                      <MessageCircle className="h-4 w-4" />
                      聊聊
                    </button>

                    <button
                      type="button"
                      onClick={() => setBookingListing(listing)}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-[#2B7FA3] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#47A1BE]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      選擇並預約面交
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F7FBFC] p-8 text-center">
            <p className="text-base font-extrabold text-slate-800">
              目前沒有符合條件的賣家上架
            </p>
            <p className="mt-1 text-sm text-slate-500">
              你可以切換篩選條件，或將這本書加入許願清單，有人上架時就會跳出通知。
            </p>
            <button
              type="button"
              onClick={() => setWishlistOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-600"
            >
              <BellPlus className="h-4 w-4" />
              加入書籍許願清單
            </button>
          </div>
        )}
      </section>

      {bookingListing && (
        <BookingModal
          book={book}
          listing={bookingListing}
          onClose={() => setBookingListing(null)}
        />
      )}

      <WishlistModal
        open={wishlistOpen}
        prefillBook={book}
        onClose={() => setWishlistOpen(false)}
      />

      <SellerRatingModal
        seller={inspectSeller}
        onClose={() => setInspectSeller(null)}
      />
    </div>
  );
}
