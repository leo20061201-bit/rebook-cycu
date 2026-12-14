"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  Gift,
  HeartHandshake,
  Leaf,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { BookCoverArt } from "@/components/BookCoverArt";
import { BookingModal } from "@/components/BookingModal";
import { BookQuickModal } from "@/components/BookQuickModal";
import { useRebook } from "@/context/RebookContext";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import type { BookCard, BookListing, GradeLevel } from "@/types/rebook";

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

export default function DonatePage() {
  const { books, listings } = useRebook();

  const [collegeId, setCollegeId] = useState("all");
  const [departmentId, setDepartmentId] = useState("all");
  const [grade, setGrade] = useState("all");
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(true);

  const [bookingTarget, setBookingTarget] = useState<{
    book: BookCard;
    listing: BookListing;
  } | null>(null);
  const [quickBook, setQuickBook] = useState<BookCard | null>(null);

  const visibleDepartments = useMemo(() => {
    if (collegeId === "all") return CYCU_DEPARTMENTS;
    return CYCU_DEPARTMENTS.filter((d) => d.collegeId === collegeId);
  }, [collegeId]);

  const handleCollegeChange = (nextCollegeId: string) => {
    setCollegeId(nextCollegeId);
    if (
      nextCollegeId !== "all" &&
      departmentId !== "all" &&
      !CYCU_DEPARTMENTS.some(
        (d) => d.id === departmentId && d.collegeId === nextCollegeId
      )
    ) {
      setDepartmentId("all");
    }
  };

  const donationEntries = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    return listings
      .filter((l) => l.mode === "免費捐贈")
      .map((listing) => ({
        listing,
        book: bookMap.get(listing.bookId) ?? null,
      }))
      .filter(
        (entry): entry is { listing: BookListing; book: BookCard } =>
          entry.book !== null
      );
  }, [books, listings]);

  const availableCount = useMemo(
    () => donationEntries.filter((e) => e.listing.isAvailable).length,
    [donationEntries]
  );

  const totalSavedValue = useMemo(
    () =>
      donationEntries.reduce(
        (sum, e) => sum + (e.book.newBookPrice || 600),
        0
      ),
    [donationEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return donationEntries.filter(({ listing, book }) => {
      if (onlyAvailable && !listing.isAvailable) return false;
      if (collegeId !== "all" && book.collegeId !== collegeId) return false;
      if (departmentId !== "all" && book.departmentId !== departmentId) {
        return false;
      }
      if (grade !== "all" && book.grade !== grade) return false;
      if (q) {
        const hay = [
          book.title,
          book.author,
          book.isbn,
          book.courseName,
          book.instructor,
          listing.sellerName,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [donationEntries, onlyAvailable, collegeId, departmentId, grade, query]);

  const resetFilters = () => {
    setCollegeId("all");
    setDepartmentId("all");
    setGrade("all");
    setQuery("");
    setOnlyAvailable(true);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-24 sm:px-6 sm:py-8 md:pb-12">
      {/* Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#2B7FA3] via-[#3A8FB3] to-[#2e9d62] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur-xs">
              <HeartHandshake className="h-3.5 w-3.5" />
              中原大學學長姐愛心捐書傳承區
            </span>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              免費捐書區 · 讓課本在下一屆教室繼續發光
            </h1>
            <p className="max-w-2xl text-sm text-sky-50">
              修完課、畢業用不到的指定教材與參考書，只要刊登為「免費捐贈（NT$
              0）」，就會立即出現在這面愛心贈書牆，讓需要的學弟妹免費預約校內面交領取！
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/sell?mode=donate"
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white px-5 py-3 text-xs font-extrabold text-[#2B7FA3] shadow-sm transition hover:bg-sky-50 sm:text-sm"
            >
              <Gift className="h-4 w-4" />
              我要捐出課本（NT$ 0）
            </Link>
            <Link
              href="/sustainability"
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/35 bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20 sm:text-sm"
            >
              <Leaf className="h-4 w-4" />
              查看永續減碳貢獻
            </Link>
          </div>
        </div>

        {/* 即時統計摘要 */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/12 px-4 py-3 backdrop-blur-xs">
            <p className="text-xs text-sky-100">目前可免費領取</p>
            <p className="mt-0.5 text-2xl font-black">
              {availableCount} <span className="text-sm font-bold">本</span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 px-4 py-3 backdrop-blur-xs">
            <p className="text-xs text-sky-100">累計愛心贈書刊登</p>
            <p className="mt-0.5 text-2xl font-black">
              {donationEntries.length}{" "}
              <span className="text-sm font-bold">筆</span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 px-4 py-3 backdrop-blur-xs">
            <p className="text-xs text-sky-100">累計替同學省下書費</p>
            <p className="mt-0.5 text-2xl font-black">
              NT$ {totalSavedValue.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      {/* 篩選列 */}
      <section className="rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-xs sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={collegeId}
            onChange={(e) => handleCollegeChange(e.target.value)}
            aria-label="贈書學院篩選"
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
          >
            <option value="all">全部學院</option>
            {CYCU_COLLEGES.map((col) => (
              <option key={col.id} value={col.id}>
                {col.name}
              </option>
            ))}
          </select>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="贈書系所篩選"
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
          >
            <option value="all">全部系所</option>
            {visibleDepartments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>

          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            aria-label="贈書年級篩選"
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
          >
            <option value="all">全部年級</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋書名、課程、教師、ISBN"
              className="h-11 w-full rounded-full border border-[#DCECEF] bg-[#F7FBFC] pl-10 pr-4 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyAvailable(true)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                onlyAvailable
                  ? "bg-[#2e9d62] text-white"
                  : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-600"
              }`}
            >
              僅顯示可免費領取（{availableCount}）
            </button>
            <button
              type="button"
              onClick={() => setOnlyAvailable(false)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                !onlyAvailable
                  ? "bg-[#2B7FA3] text-white"
                  : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-600"
              }`}
            >
              全部愛心捐書紀錄（{donationEntries.length}）
            </button>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#2B7FA3]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重設篩選
          </button>
        </div>
      </section>

      {/* 贈書卡片牆 */}
      {filteredEntries.length > 0 ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredEntries.map(({ listing, book }) => {
            const dept = CYCU_DEPARTMENTS.find((d) => d.id === book.departmentId);
            return (
              <article
                key={listing.id}
                className="flex flex-col justify-between rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#2e9d62]/60"
              >
                <div className="flex gap-3.5">
                  <button
                    type="button"
                    onClick={() => setQuickBook(book)}
                    className="h-32 w-24 shrink-0 overflow-hidden rounded-2xl border border-[#DCECEF] text-left transition hover:opacity-90"
                    aria-label={`檢視 ${book.title} 詳情`}
                  >
                    <BookCoverArt book={book} deptName={dept?.shortName} />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        <Gift className="h-3 w-3" />
                        免費贈書 NT$ 0
                      </span>
                      <span className="rounded-full bg-[#E8F5F8] px-2 py-0.5 text-[10px] font-bold text-[#2B7FA3]">
                        {dept?.shortName ?? "跨系通用"} · {book.grade}
                      </span>
                    </div>

                    <h2 className="line-clamp-2 text-sm font-extrabold text-slate-900">
                      {book.title}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {book.author} · {book.courseName}（{book.instructor}）
                    </p>
                    <p className="text-[11px] font-semibold text-slate-600">
                      書況：{listing.condition} · {listing.notesLevel}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0 text-[#2B7FA3]" />
                      {listing.meetupLocations.join("、")}
                    </p>
                  </div>
                </div>

                {listing.note && (
                  <p className="mt-3 rounded-2xl bg-[#F7FBFC] px-3 py-2 text-xs text-slate-600">
                    「{listing.note}」
                  </p>
                )}

                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="min-w-0 text-xs">
                    <p className="truncate font-bold text-slate-800">
                      捐贈者：{listing.sellerName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {listing.sellerDepartment}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickBook(book)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      詳情
                    </button>
                    {listing.isAvailable ? (
                      <button
                        type="button"
                        onClick={() => setBookingTarget({ book, listing })}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2e9d62] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#248250]"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        免費預約領取
                      </button>
                    ) : (
                      <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-500">
                        已預約傳承
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="rounded-3xl border border-dashed border-[#DCECEF] bg-white p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-[#2e9d62]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">
            目前沒有符合條件的免費贈書
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            你可以放寬篩選條件，或成為下一位捐出用書的愛心學長姐！
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/sell?mode=donate"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2e9d62] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#248250]"
            >
              <Gift className="h-4 w-4" />
              我要捐出課本
            </Link>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-[#DCECEF] bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              顯示全部贈書
            </button>
          </div>
        </section>
      )}

      {bookingTarget && (
        <BookingModal
          book={bookingTarget.book}
          listing={bookingTarget.listing}
          onClose={() => setBookingTarget(null)}
        />
      )}

      <BookQuickModal book={quickBook} onClose={() => setQuickBook(null)} />
    </div>
  );
}
