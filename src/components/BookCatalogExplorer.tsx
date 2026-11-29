"use client";

import { useMemo, useState } from "react";
import {
  BellPlus,
  BookOpen,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import { BookCard, GradeLevel } from "@/types/rebook";
import { BookCollectorCard } from "@/components/BookCollectorCard";
import { BookQuickModal } from "@/components/BookQuickModal";
import { WishlistModal } from "@/components/WishlistModal";

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

type StatusFilter = "all" | "in_stock" | "free" | "collected" | "out_of_stock";

interface BookCatalogExplorerProps {
  title?: string;
  subtitle?: string;
  initialDepartmentId?: string;
  initialBookQuery?: string;
}

export function BookCatalogExplorer({
  title = "系所書籍圖鑑牆",
  subtitle = "依中原大學學院、系所、年級與課程快速尋找教科書，點擊書籍可翻面或開啟詳情。",
  initialDepartmentId = "all",
  initialBookQuery = "",
}: BookCatalogExplorerProps) {
  const { books, listings, collectionIds, toggleCollect } = useRebook();

  const [collegeId, setCollegeId] = useState<string>("all");
  const [departmentId, setDepartmentId] = useState<string>(initialDepartmentId);
  const [grade, setGrade] = useState<string>("all");
  const [courseQuery, setCourseQuery] = useState("");
  const [bookQuery, setBookQuery] = useState(initialBookQuery);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [activeBook, setActiveBook] = useState<BookCard | null>(null);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistPrefill, setWishlistPrefill] = useState<BookCard | null>(null);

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

  const filteredBooks = useMemo(() => {
    return books.filter((book) => {
      if (collegeId !== "all" && book.collegeId !== collegeId) return false;
      if (departmentId !== "all" && book.departmentId !== departmentId) return false;
      if (grade !== "all" && book.grade !== grade) return false;

      if (courseQuery.trim()) {
        const q = courseQuery.trim().toLowerCase();
        const matchCourse =
          book.courseName.toLowerCase().includes(q) ||
          book.instructor.toLowerCase().includes(q);
        if (!matchCourse) return false;
      }

      if (bookQuery.trim()) {
        const q = bookQuery.trim().toLowerCase().replace(/-/g, "");
        const matchBook =
          book.title.toLowerCase().includes(q) ||
          (book.subtitle?.toLowerCase().includes(q) ?? false) ||
          book.author.toLowerCase().includes(q) ||
          book.isbn.replace(/-/g, "").toLowerCase().includes(q) ||
          book.catalogCode.toLowerCase().includes(q);
        if (!matchBook) return false;
      }

      const bookListings = listings.filter(
        (l) => l.bookId === book.id && l.isAvailable
      );
      if (statusFilter === "in_stock" && bookListings.length === 0) return false;
      if (
        statusFilter === "free" &&
        !bookListings.some((l) => l.mode === "免費捐贈")
      ) {
        return false;
      }
      if (statusFilter === "collected" && !collectionIds.includes(book.id)) {
        return false;
      }
      if (statusFilter === "out_of_stock" && bookListings.length > 0) {
        return false;
      }

      return true;
    });
  }, [
    books,
    listings,
    collectionIds,
    collegeId,
    departmentId,
    grade,
    courseQuery,
    bookQuery,
    statusFilter,
  ]);

  const resetFilters = () => {
    setCollegeId("all");
    setDepartmentId("all");
    setGrade("all");
    setCourseQuery("");
    setBookQuery("");
    setStatusFilter("all");
  };

  const hasActiveFilter =
    collegeId !== "all" ||
    departmentId !== "all" ||
    grade !== "all" ||
    courseQuery.trim() !== "" ||
    bookQuery.trim() !== "" ||
    statusFilter !== "all";

  return (
    <section id="catalog-wall" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header Row */}
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
            <Sparkles className="h-3.5 w-3.5" />
            CYCU 課程教材圖鑑
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setWishlistPrefill(null);
            setWishlistOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 shadow-xs transition hover:bg-amber-100 sm:self-auto"
        >
          <BellPlus className="h-4 w-4 text-amber-600" />
          找不到書？登記許願清單
        </button>
      </div>

      {/* Filter Panel */}
      <div className="mb-6 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2B7FA3]">
            <Filter className="h-4 w-4" />
            多維度快速篩選與搜尋
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清除所有篩選
            </button>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          {/* College Select */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              學院分類
            </label>
            <select
              value={collegeId}
              onChange={(e) => handleCollegeChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
            >
              <option value="all">全部學院（6 學院）</option>
              {CYCU_COLLEGES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Department Select */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              系所分類（可擴充）
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
            >
              <option value="all">全部系所（{visibleDepartments.length}）</option>
              {visibleDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortName}（{d.name}）
                </option>
              ))}
            </select>
          </div>

          {/* Grade Pills / Select */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              年級篩選
            </label>
            <div className="grid grid-cols-5 gap-1 rounded-xl border border-slate-200 bg-[#F7FBFC] p-1">
              <button
                type="button"
                onClick={() => setGrade("all")}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  grade === "all"
                    ? "bg-[#2B7FA3] text-white"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                全部
              </button>
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    grade === g
                      ? "bg-[#2B7FA3] text-white"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Course Search */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              課程名稱／授課老師搜尋
            </label>
            <div className="relative">
              <BookOpen className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={courseQuery}
                onChange={(e) => setCourseQuery(e.target.value)}
                placeholder="例：資料庫、微積分、張凱翔"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>

          {/* Book / Author / ISBN Search */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              書名／作者／ISBN 搜尋
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={bookQuery}
                onChange={(e) => setBookQuery(e.target.value)}
                placeholder="書名、作者或 978..."
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>
        </div>

        {/* Status Chips */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "全部書籍" },
                { id: "in_stock", label: "有二手書可買" },
                { id: "free", label: "含免費捐贈" },
                { id: "collected", label: "我的已收藏" },
                { id: "out_of_stock", label: "暫無庫存" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  statusFilter === chip.id
                    ? "bg-[#2B7FA3] text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-semibold text-slate-500">
            顯示 <strong className="text-[#2B7FA3]">{filteredBooks.length}</strong> /{" "}
            {books.length} 張課程書籍
          </span>
        </div>
      </div>

      {/* Book Card Grid */}
      {filteredBooks.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredBooks.map((book) => (
            <BookCollectorCard
              key={book.id}
              book={book}
              listings={listings.filter((l) => l.bookId === book.id)}
              isCollected={collectionIds.includes(book.id)}
              onToggleCollect={toggleCollect}
              onOpenModal={setActiveBook}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-extrabold text-slate-800">
            找不到符合篩選條件的書籍
          </p>
          <p className="mt-1 text-sm text-slate-500">
            你可以放寬系所或關鍵字條件，或直接將這本書加入許願清單等待學長姐上架！
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              顯示全部書籍
            </button>
            <button
              type="button"
              onClick={() => {
                setWishlistPrefill(null);
                setWishlistOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
            >
              <BellPlus className="h-4 w-4" />
              新增書籍許願清單
            </button>
          </div>
        </div>
      )}

      <BookQuickModal
        book={activeBook}
        onClose={() => setActiveBook(null)}
        onRequestWishlist={(book) => {
          setWishlistPrefill(book);
          setWishlistOpen(true);
        }}
      />

      <WishlistModal
        key={wishlistPrefill?.id ?? (wishlistOpen ? "open" : "closed")}
        open={wishlistOpen}
        prefillBook={wishlistPrefill}
        onClose={() => setWishlistOpen(false)}
      />
    </section>
  );
}
