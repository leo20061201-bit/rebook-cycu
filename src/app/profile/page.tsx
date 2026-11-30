"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Award,
  BellPlus,
  Bookmark,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  HeartHandshake,
  MessageCircle,
  Star,
  Trash2,
} from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { useChat } from "@/context/ChatContext";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { BookCoverArt } from "@/components/BookCoverArt";
import { WishlistModal } from "@/components/WishlistModal";
import { GradeLevel } from "@/types/rebook";

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

export default function ProfilePage() {
  const {
    books,
    listings,
    collectionIds,
    transactions,
    wishlist,
    profile,
    toggleCollect,
    removeListing,
    removeWishlistItem,
    updateProfile,
  } = useRebook();
  const {
    conversations,
    unreadTotal,
    getUnreadForConversation,
    getOtherParticipant,
  } = useChat();

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(profile.nickname);
  const [departmentId, setDepartmentId] = useState(profile.departmentId);
  const [grade, setGrade] = useState<GradeLevel>(profile.grade);
  const [bio, setBio] = useState(profile.bio);
  const [wishlistOpen, setWishlistOpen] = useState(false);

  const collectedBooks = books.filter((b) => collectionIds.includes(b.id));
  const collectionPct =
    books.length > 0 ? Math.round((collectedBooks.length / books.length) * 100) : 0;

  const myListings = listings.filter((l) => l.sellerId === profile.id);
  const myTransactions = transactions.filter(
    (t) => t.buyerId === profile.id || t.sellerId === profile.id
  );
  const activeReservations = myTransactions.filter(
    (t) =>
      t.status === "等待賣家確認" ||
      t.status === "已確認預約" ||
      t.status === "等待面交"
  );

  const receivedReviews = myTransactions
    .map((tx) => {
      const review =
        tx.buyerId === profile.id ? tx.sellerReview : tx.buyerReview;
      if (!review) return null;
      return {
        txId: tx.id,
        bookTitle: tx.bookTitle,
        fromName: tx.buyerId === profile.id ? tx.sellerName : tx.buyerName,
        ...review,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const dept = CYCU_DEPARTMENTS.find((d) => d.id === departmentId);
    updateProfile({
      nickname: nickname.trim() || profile.nickname,
      departmentId,
      grade,
      studentLabel: `中原大學 ${dept?.name ?? "資訊管理學系"} ${grade}`,
      bio: bio.trim(),
    });
    setEditing(false);
  };

  return (
    <div className='min-h-screen bg-[#F7FBFC] text-[#243B4A] font-["Noto_Sans_TC",system-ui,"PingFang_TC","Microsoft_JhengHei",sans-serif]'>
      <div className="mx-auto max-w-[1100px] space-y-6 px-3.5 py-6 sm:px-6 sm:py-8">
        {/* Profile Header Card */}
        <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)] sm:p-7">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#E8F5F8] text-3xl">
                {profile.avatarEmoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className='text-[28px] font-black leading-tight text-[#243B4A] font-["Bricolage_Grotesque","Noto_Sans_TC",sans-serif]'>
                    {profile.nickname}
                  </h1>
                  <span className="rounded-full bg-[#E8F5F8] px-3 py-0.5 text-xs font-bold text-[#2B7FA3]">
                    {profile.studentLabel}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#5F7785]">{profile.bio}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#E8F5F8] px-4 py-2 text-xs font-bold text-[#2B7FA3] transition hover:-translate-y-0.5 md:self-auto"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editing ? "收起編輯" : "編輯個人資料"}
            </button>
          </div>

          {editing && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-5 grid gap-3 rounded-[18px] border border-[#DCECEF] bg-[#F7FBFC] p-4 sm:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#5F7785]">
                  暱稱
                </label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full rounded-[11px] border border-[#DCECEF] bg-white px-3 py-2 text-sm text-[#243B4A] outline-none focus:border-[#2B7FA3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#5F7785]">
                  系所
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full rounded-[11px] border border-[#DCECEF] bg-white px-3 py-2 text-sm text-[#243B4A] outline-none focus:border-[#2B7FA3]"
                >
                  {CYCU_DEPARTMENTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#5F7785]">
                  年級
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as GradeLevel)}
                  className="w-full rounded-[11px] border border-[#DCECEF] bg-white px-3 py-2 text-sm text-[#243B4A] outline-none focus:border-[#2B7FA3]"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[13px] font-medium text-[#5F7785]">
                  個人簡介
                </label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-[11px] border border-[#DCECEF] bg-white px-3 py-2 text-sm text-[#243B4A] outline-none focus:border-[#2B7FA3]"
                />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white transition hover:-translate-y-0.5"
                >
                  儲存更新
                </button>
              </div>
            </form>
          )}

          {/* Credit & Trade Metrics */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[24px] border border-[#DCECEF] bg-[#F7FBFC] p-4 text-center">
              <p className="text-xs font-semibold text-[#5F7785]">我的信用評價</p>
              <p className="mt-1 inline-flex items-center gap-1 text-[26px] font-black text-[#2B7FA3]">
                <Star className="h-5 w-5 fill-[#F4D56C] text-[#F4D56C]" />
                {profile.rating.toFixed(1)}
              </p>
            </div>
            <div className="rounded-[24px] border border-[#DCECEF] bg-[#F7FBFC] p-4 text-center">
              <p className="text-xs font-semibold text-[#5F7785]">完成交易次數</p>
              <p className="mt-1 text-[26px] font-black text-[#3CAEA3]">
                {profile.completedTrades} 次
              </p>
            </div>
            <div className="rounded-[24px] border border-[#DCECEF] bg-[#F7FBFC] p-4 text-center">
              <p className="text-xs font-semibold text-[#5F7785]">取消交易紀錄</p>
              <p className="mt-1 text-[26px] font-black text-[#2B7FA3]">
                {profile.cancelledTrades} 次
              </p>
            </div>
            <div className="rounded-[24px] border border-[#DCECEF] bg-[#F7FBFC] p-4 text-center">
              <p className="text-xs font-semibold text-[#5F7785]">未出席紀錄</p>
              <p className="mt-1 text-[26px] font-black text-[#3CAEA3]">
                {profile.noShowCount} 次
              </p>
            </div>
          </div>
        </section>

        {/* 我的聊聊 */}
        <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-[19px] font-extrabold text-[#243B4A]">
                <MessageCircle className="h-5 w-5 text-[#2B7FA3]" />
                我的聊聊
                {unreadTotal > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ec6a5a] px-1.5 text-[11px] font-extrabold text-white">
                    {unreadTotal} 則未讀
                  </span>
                )}
              </h2>
              <p className="text-xs text-[#5F7785]">
                查看所有買賣雙方的即時聊聊紀錄與未讀訊息，點擊即可進入聊天室。
              </p>
            </div>
            <Link
              href="/chat"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1e5bb8]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              開啟聊聊視窗
            </Link>
          </div>

          {conversations.length > 0 ? (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {conversations.map((conv) => {
                const other = getOtherParticipant(conv);
                const unread = getUnreadForConversation(conv);
                return (
                  <Link
                    key={conv.id}
                    href={`/chat?roomId=${encodeURIComponent(conv.id)}`}
                    className="flex items-center gap-3 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-3.5 transition hover:border-[#2B7FA3]/50 hover:bg-white"
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2B7FA3] text-sm font-extrabold text-white">
                      {other.avatar}
                      {unread > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ec6a5a] px-1 text-[10px] font-extrabold text-white">
                          {unread}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold text-[#243B4A]">
                          {other.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-[#5F7785]">
                          {new Date(conv.lastMessageAt).toLocaleTimeString("zh-TW", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {conv.activeProduct && (
                        <p className="truncate text-[11px] font-bold text-[#2B7FA3]">
                          討論商品：{conv.activeProduct.title}
                        </p>
                      )}
                      <p className="truncate text-xs text-[#5F7785]">
                        {conv.lastMessagePreview || "點擊進入對話"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-[#DCECEF] bg-[#F7FBFC] p-6 text-center text-xs text-[#5F7785]">
              目前尚無聊聊對話紀錄，逛逛書籍或二手好物時點擊「聊聊」即可開始傳訊！
            </div>
          )}
        </section>

        {/* Collection Progress & My Collected Cards */}
        <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-[19px] font-extrabold text-[#243B4A]">
                <Award className="h-5 w-5 text-[#2B7FA3]" />
                我的收藏書籍圖鑑
              </h2>
              <p className="text-xs text-[#5F7785]">
                目前已收錄 {collectedBooks.length} / {books.length} 本課程用書（完成度{" "}
                {collectionPct}%）
              </p>
            </div>

            <Link
              href="/catalog"
              className="rounded-xl bg-[#E8F5F8] px-3.5 py-2 text-xs font-bold text-[#2B7FA3] transition hover:-translate-y-0.5"
            >
              前往全校圖鑑繼續收集
            </Link>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-[9px] bg-[#E8F5F8]">
            <div
              className="h-full rounded-[9px] bg-[#3CAEA3] transition-all duration-500"
              style={{ width: `${collectionPct}%` }}
            />
          </div>

          {collectedBooks.length > 0 ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {collectedBooks.map((book) => {
                const dept = CYCU_DEPARTMENTS.find(
                  (d) => d.id === book.departmentId
                );
                return (
                  <div
                    key={book.id}
                    className="flex flex-col justify-between rounded-[22px] border border-[#DCECEF] bg-[#F7FBFC] p-3 transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(29,79,159,0.12)]"
                  >
                    <div className="h-36 w-full">
                      <BookCoverArt
                        book={book}
                        deptName={dept?.shortName}
                        compact
                      />
                    </div>
                    <div className="mt-2.5 space-y-1">
                      <p className="line-clamp-1 text-xs font-extrabold text-[#243B4A]">
                        {book.title}
                      </p>
                      <p className="text-[11px] text-[#5F7785]">
                        {dept?.shortName} · {book.courseName}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Link
                        href={`/books/${book.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2B7FA3] hover:underline"
                      >
                        查看書籍
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleCollect(book.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5F7785] border border-[#DCECEF] hover:text-[#d4675a]"
                      >
                        <Bookmark className="h-3 w-3 fill-[#2B7FA3] text-[#2B7FA3]" />
                        移除
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 rounded-[18px] border border-dashed border-[#DCECEF] bg-[#F7FBFC] p-6 text-center text-sm text-[#5F7785]">
              尚未收藏任何書籍，點擊圖鑑卡片上的愛心即可加入收藏！
            </p>
          )}
        </section>

        {/* My Listings + Wishlist */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* My Active Listings */}
          <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#243B4A]">
                我的已上架書籍（{myListings.length}）
              </h2>
              <Link
                href="/sell"
                className="inline-flex items-center gap-1 rounded-xl bg-[#2B7FA3] px-3 py-1.5 text-xs font-bold text-white transition hover:-translate-y-0.5"
              >
                <Camera className="h-3.5 w-3.5" />
                上架書籍
              </Link>
            </div>

            {myListings.length > 0 ? (
              <div className="space-y-2.5">
                {myListings.map((listing) => {
                  const book = books.find((b) => b.id === listing.bookId);
                  return (
                    <div
                      key={listing.id}
                      className="flex items-center justify-between gap-3 rounded-[18px] border border-[#DCECEF] bg-[#F7FBFC] p-3"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/books/${listing.bookId}`}
                          className="block truncate text-sm font-bold text-[#243B4A] hover:text-[#2B7FA3]"
                        >
                          {book?.title ?? listing.bookId}
                        </Link>
                        <p className="text-xs text-[#5F7785]">
                          {listing.mode} ·{" "}
                          {listing.price === 0
                            ? "免費贈書"
                            : `NT$ ${listing.price}`}{" "}
                          · {listing.condition} ·{" "}
                          {listing.isAvailable ? "架上可預約" : "已成交"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeListing(listing.id)}
                        className="rounded-lg p-1.5 text-[#5F7785] hover:bg-rose-50 hover:text-[#d4675a]"
                        aria-label="下架書籍"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[26px] border-2 border-dashed border-[#DCECEF] bg-[#F7FBFC] p-6 text-center text-xs text-[#5F7785]">
                你目前還沒有新上架的書籍，試試看「AI 智慧拍照上架」吧！
              </div>
            )}
          </section>

          {/* Wishlist */}
          <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#243B4A]">
                我的書籍許願清單（{wishlist.length}）
              </h2>
              <button
                type="button"
                onClick={() => setWishlistOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#F4D56C] px-3 py-1.5 text-xs font-bold text-[#3a2c00] transition hover:-translate-y-0.5"
              >
                <BellPlus className="h-3.5 w-3.5" />
                新增許願
              </button>
            </div>

            {wishlist.length > 0 ? (
              <div className="space-y-2.5">
                {wishlist.map((item) => {
                  const dept = CYCU_DEPARTMENTS.find(
                    (d) => d.id === item.departmentId
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-[18px] border border-[#DCECEF] bg-[#F7FBFC] p-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#243B4A]">
                            {item.title}
                          </span>
                          {item.matchedListingId && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e1e9dd] px-2 py-0.5 text-[10px] font-bold text-[#4c6a47]">
                              <CheckCircle2 className="h-3 w-3" />
                              已有賣家上架！
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#5F7785]">
                          {dept?.shortName} · {item.grade} · {item.courseName}
                          {item.maxPrice ? ` · 預算 ≤ NT$ ${item.maxPrice}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeWishlistItem(item.id)}
                        className="rounded-lg p-1.5 text-[#5F7785] hover:bg-rose-50 hover:text-[#d4675a]"
                        aria-label="移除許願"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[26px] border-2 border-dashed border-[#DCECEF] bg-[#F7FBFC] p-6 text-center text-xs text-[#5F7785]">
                目前沒有許願書目。
              </div>
            )}
          </section>
        </div>

        {/* Reservations Summary & Received Reviews */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
                <ClipboardList className="h-4 w-4 text-[#2B7FA3]" />
                進行中的預約狀態（{activeReservations.length}）
              </h2>
              <Link
                href="/transactions"
                className="text-xs font-bold text-[#2B7FA3] hover:underline"
              >
                管理全部交易 →
              </Link>
            </div>
            {activeReservations.length > 0 ? (
              <div className="space-y-2.5">
                {activeReservations.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-[18px] border border-[#DCECEF] bg-[#F7FBFC] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#243B4A]">
                        {tx.bookTitle}
                      </p>
                      <p className="text-[#5F7785]">
                        中原 {tx.selectedLocation} · {tx.selectedDate}{" "}
                        {tx.selectedTimeSlot}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#E8F5F8] px-2.5 py-1 font-bold text-[#2B7FA3]">
                      {tx.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5F7785]">目前沒有進行中的面交預約。</p>
            )}
          </section>

          <section className="rounded-[30px] border border-[#DCECEF] bg-white p-5 shadow-[0_1px_2px_rgba(35,45,61,0.06),0_8px_24px_-12px_rgba(35,45,61,0.25)]">
            <h2 className="mb-4 inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
              <HeartHandshake className="h-4 w-4 text-[#3CAEA3]" />
              收到的交易評價（{receivedReviews.length}）
            </h2>
            {receivedReviews.length > 0 ? (
              <div className="space-y-2.5">
                {receivedReviews.map((rev) => (
                  <div
                    key={`${rev.txId}-${rev.fromName}`}
                    className="rounded-[18px] border border-[#DCECEF] bg-[#F7FBFC] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#243B4A]">
                        {rev.fromName}（{rev.bookTitle}）
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#7d5a35]">
                        <Star className="h-3.5 w-3.5 fill-[#F4D56C] text-[#F4D56C]" />
                        {rev.rating}.0
                      </span>
                    </div>
                    <p className="mt-1 text-[#243B4A]">「{rev.comment}」</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5F7785]">
                完成交易並互評後，收到的評價會顯示於此處。
              </p>
            )}
          </section>
        </div>

        <WishlistModal open={wishlistOpen} onClose={() => setWishlistOpen(false)} />
      </div>
    </div>
  );
}
