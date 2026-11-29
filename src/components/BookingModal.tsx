"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Clock, MapPin, X } from "lucide-react";
import { BookCard, BookListing, MeetupLocation } from "@/types/rebook";
import { useRebook } from "@/context/RebookContext";

interface BookingModalProps {
  book: BookCard;
  listing: BookListing;
  onClose: () => void;
}

export function BookingModal({ book, listing, onClose }: BookingModalProps) {
  const { createBooking } = useRebook();
  const [selectedLocation, setSelectedLocation] = useState<MeetupLocation>(
    listing.meetupLocations[0] ?? "全人村"
  );
  const [selectedDate, setSelectedDate] = useState("2026-12-03");
  const [selectedTimeSlot, setSelectedTimeSlot] = useState(
    listing.meetupTimeSlots[0] ?? "12:10 - 13:00"
  );
  const [buyerMessage, setBuyerMessage] = useState("");
  const [bookedTxId, setBookedTxId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tx = createBooking({
      book,
      listing,
      selectedLocation,
      selectedDate,
      selectedTimeSlot,
      buyerMessage: buyerMessage.trim() || undefined,
    });
    setBookedTxId(tx.id);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-[#E8F5F8] px-2.5 py-0.5 text-[11px] font-bold text-[#2B7FA3]">
              校園安全面交預約
            </span>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">
              {bookedTxId ? "已送出面交預約！" : `預約《${book.title}》`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉預約視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {bookedTxId ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
              <div className="flex items-center gap-2 font-bold text-teal-800">
                <CheckCircle2 className="h-5 w-5 text-teal-600" />
                目前交易狀態：等待賣家確認
              </div>
              <dl className="mt-3 space-y-1.5 text-xs text-slate-700">
                <div className="flex justify-between">
                  <dt className="text-slate-500">交易編號</dt>
                  <dd className="font-mono font-bold">{bookedTxId}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">賣家</dt>
                  <dd className="font-semibold">{listing.sellerName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">約定地點</dt>
                  <dd className="font-semibold">中原大學 {selectedLocation}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">約定時間</dt>
                  <dd className="font-semibold">
                    {selectedDate} · {selectedTimeSlot}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">方式／價格</dt>
                  <dd className="font-bold text-[#2B7FA3]">
                    {listing.mode}（
                    {listing.price === 0 ? "免費贈書" : `NT$ ${listing.price}`}）
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex gap-2.5">
              <Link
                href="/transactions"
                onClick={onClose}
                className="flex-1 rounded-xl bg-[#2B7FA3] py-2.5 text-center text-sm font-bold text-white transition hover:bg-[#47A1BE]"
              >
                前往交易紀錄管理進度
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                完成
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-2xl bg-[#F7FBFC] p-3.5 text-xs text-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  賣家：{listing.sellerName}（{listing.sellerDepartment}）
                </span>
                <span className="font-extrabold text-[#2B7FA3]">
                  {listing.price === 0 ? "免費贈書" : `NT$ ${listing.price}`}
                </span>
              </div>
              <p className="mt-1 text-slate-500">
                書況：{listing.condition} · {listing.notesLevel}
              </p>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <MapPin className="h-4 w-4 text-[#2B7FA3]" />
                選擇校內面交地點
              </label>
              <div className="grid grid-cols-2 gap-2">
                {listing.meetupLocations.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setSelectedLocation(loc)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      selectedLocation === loc
                        ? "border-[#2B7FA3] bg-[#E8F5F8] text-[#2B7FA3]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    中原 {loc}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <CalendarCheck className="h-4 w-4 text-[#2B7FA3]" />
                  面交日期（賣家可配合：{listing.meetupDateRange}）
                </label>
                <input
                  type="date"
                  required
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="h-4 w-4 text-[#2B7FA3]" />
                  面交時段
                </label>
                <select
                  value={selectedTimeSlot}
                  onChange={(e) => setSelectedTimeSlot(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
                >
                  {listing.meetupTimeSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                給賣家的訊息（選填）
              </label>
              <textarea
                rows={2}
                value={buyerMessage}
                onChange={(e) => setBuyerMessage(e.target.value)}
                placeholder="例如：會在全人村 7-11 門口穿藍色外套等您～"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#2B7FA3] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#47A1BE]"
              >
                確認送出面交預約
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
