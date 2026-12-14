"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, BookPlus, GraduationCap, Pencil, PlusCircle, RotateCcw, Search, Trash2, X } from "lucide-react";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { CourseItem, INITIAL_COURSES } from "@/data/mockCourses";
import { useRebook } from "@/context/RebookContext";
import {
  AddCatalogBookModal,
  PrefillCourseInfo,
} from "@/components/AddCatalogBookModal";
import { BookCard, GradeLevel } from "@/types/rebook";

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

export function CourseBrowserSection() {
  const { books, listings, deleteCatalogBook } = useRebook();
  const [collegeId, setCollegeId] = useState<string>("all");
  const [departmentId, setDepartmentId] = useState<string>("all");
  const [grade, setGrade] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalPrefill, setAddModalPrefill] =
    useState<PrefillCourseInfo | null>(null);
  const [editingBook, setEditingBook] = useState<BookCard | null>(null);
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(null);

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

  const filteredCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INITIAL_COURSES.filter((c) => {
      if (collegeId !== "all" && c.collegeId !== collegeId) return false;
      if (departmentId !== "all" && c.departmentId !== departmentId) return false;
      if (grade !== "all" && c.grade !== grade) return false;
      if (q) {
        const hay = `${c.courseName} ${c.departmentName} ${c.departmentShort}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [collegeId, departmentId, grade, query]);

  const groupedByDept = useMemo(() => {
    const groups = new Map<string, { deptName: string; items: CourseItem[] }>();
    for (const item of filteredCourses) {
      const existing = groups.get(item.departmentId);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(item.departmentId, {
          deptName: item.departmentName,
          items: [item],
        });
      }
    }
    return Array.from(groups.entries());
  }, [filteredCourses]);

  const getMatchingBooks = (course: CourseItem) =>
    books.filter(
      (b) =>
        (b.courseIds?.includes(course.id) ?? false) ||
        (b.departmentId === course.departmentId &&
          b.courseName.toLowerCase().includes(course.courseName.slice(0, 2).toLowerCase()))
    );

  const countMatchingBooks = (course: CourseItem) => getMatchingBooks(course).length;

  const resetFilters = () => {
    setCollegeId("all");
    setDepartmentId("all");
    setGrade("all");
    setQuery("");
  };

  return (
    <section
      id="course-browser"
      className="mx-auto max-w-7xl px-4 pb-12 pt-4 sm:px-6"
    >
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
            <GraduationCap className="h-3.5 w-3.5" />
            系所必修／選修課程清單
          </span>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            課程瀏覽
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            課程名稱依系所清單匯入；未標註必修／選修者顯示為「待確認」，點擊課程即可查看詳情或新增該門課教材。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-semibold text-slate-500">
            目前顯示 <span className="font-black text-[#2B7FA3]">{filteredCourses.length}</span> 門課程
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingBook(null);
              setAddModalPrefill(null);
              setAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#236A89]"
          >
            <BookPlus className="h-4 w-4" />
            新增課程教材
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={collegeId}
            onChange={(e) => handleCollegeChange(e.target.value)}
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
            aria-label="課程學院篩選"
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
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
            aria-label="課程系所篩選"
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
            className="h-11 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
            aria-label="課程年級篩選"
          >
            <option value="all">全部年級</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 rounded-full border border-[#DCECEF] bg-[#F7FBFC] px-4">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋系所或課程名稱"
              className="h-11 w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>
        </div>

        {(collegeId !== "all" || departmentId !== "all" || grade !== "all" || query) && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              重設課程篩選
            </button>
          </div>
        )}
      </div>

      {/* Course Cards */}
      {groupedByDept.length > 0 ? (
        <div className="mt-6 space-y-7">
          {groupedByDept.map(([deptId, group]) => (
            <div key={deptId}>
              <div className="mb-3 flex items-baseline gap-2">
                <h3 className="text-lg font-extrabold text-slate-900">
                  {group.deptName}
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  {group.items.length} 門
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {group.items.map((course) => {
                  const matchedCount = countMatchingBooks(course);
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => setActiveCourse(course)}
                      className="flex flex-col justify-between rounded-2xl border border-[#DCECEF] bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-[#2B7FA3]/40 hover:shadow-md"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {course.courseName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {course.departmentShort} ｜ {course.grade}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            course.category === "待確認"
                              ? "bg-[#efe4d6] text-[#7d5a35]"
                              : "bg-[#E8F5F8] text-[#2B7FA3]"
                          }`}
                        >
                          {course.category}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            matchedCount > 0
                              ? "bg-[#e1e9dd] text-[#4c6a47]"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {matchedCount} 本教材
                        </span>
                        {course.status === "待確認" && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            待確認
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[11px] text-slate-400">
                        {course.source}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-[#DCECEF] bg-white p-10 text-center text-sm text-slate-500">
          {departmentId !== "all" && !query
            ? "此系所尚未匯入課程清單資料，歡迎直接透過書籍圖鑑搜尋或上架教材！"
            : "沒有符合條件的課程。"}
        </div>
      )}

      {/* Course Detail Modal */}
      {activeCourse && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setActiveCourse(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#DCECEF] bg-[#F7FBFC] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-[#E8F5F8] px-2.5 py-0.5 text-xs font-bold text-[#2B7FA3]">
                  {activeCourse.departmentName} · {activeCourse.grade}
                </span>
                <h3 className="mt-2 text-xl font-black text-slate-900">
                  {activeCourse.courseName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCourse(null)}
                className="rounded-xl bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="關閉課程詳情"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-4 space-y-2 rounded-2xl border border-[#DCECEF] bg-white p-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">學院</dt>
                <dd className="font-bold text-slate-800">
                  {CYCU_COLLEGES.find((c) => c.id === activeCourse.collegeId)?.name}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">系所</dt>
                <dd className="font-bold text-slate-800">{activeCourse.departmentName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">年級與類別</dt>
                <dd className="font-bold text-slate-800">
                  {activeCourse.grade} ｜ {activeCourse.category}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">資料來源</dt>
                <dd className="font-semibold text-slate-700">{activeCourse.source}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">課程代碼</dt>
                <dd className="font-mono text-slate-600">{activeCourse.id}</dd>
              </div>
              {activeCourse.note && (
                <div className="border-t border-slate-100 pt-2 text-amber-700">
                  備註：{activeCourse.note}
                </div>
              )}
            </dl>

            {/* 對應此課程的教科書清單 */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold text-slate-700">
                本課程已歸類教材（{getMatchingBooks(activeCourse).length} 本）
              </p>
              {getMatchingBooks(activeCourse).length > 0 ? (
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {getMatchingBooks(activeCourse).map((book) => {
                    const activeListings = listings.filter(
                      (l) => l.bookId === book.id && l.isAvailable
                    );
                    const minPrice =
                      activeListings.length > 0
                        ? Math.min(...activeListings.map((l) => l.price))
                        : null;
                    return (
                      <div
                        key={book.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs transition hover:border-[#2B7FA3] sm:flex-nowrap"
                      >
                        <Link
                          href={`/books/${book.id}`}
                          className="min-w-[180px] flex-1"
                        >
                          <p className="truncate font-bold text-slate-900">{book.title}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            授課：{book.instructor || "待補充"} · {book.author} · ISBN {book.isbn}
                          </p>
                        </Link>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-[#e1e9dd] px-2 py-0.5 text-[11px] font-bold text-[#4c6a47]">
                            {activeListings.length > 0
                              ? `${activeListings.length} 本在售 · ${minPrice === 0 ? "免費" : `NT$${minPrice}`}`
                              : "暫無在售"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBook(book);
                              setAddModalPrefill(null);
                              setAddModalOpen(true);
                            }}
                            title="編輯圖鑑書目"
                            aria-label={`編輯 ${book.title}`}
                            className="rounded-lg border border-[#DCECEF] p-1.5 text-slate-500 hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {confirmDeleteBookId === book.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                deleteCatalogBook(book.id);
                                setConfirmDeleteBookId(null);
                              }}
                              className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-700"
                            >
                              確認刪除
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBookId(book.id)}
                              title="刪除課本"
                              aria-label={`刪除 ${book.title}`}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[#DCECEF] bg-white p-3 text-center text-xs text-slate-500">
                  目前尚未有此課程的教材紀錄，歡迎成為第一位上架這門課用書的同學！
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null);
                  setConfirmDeleteBookId(null);
                  setAddModalPrefill({
                    id: activeCourse.id,
                    departmentId: activeCourse.departmentId,
                    grade: activeCourse.grade,
                    courseName: activeCourse.courseName,
                  });
                  setAddModalOpen(true);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#236A89]"
              >
                <BookPlus className="h-4 w-4" />
                新增此課程教材（掃描／手動）
              </button>
              <Link
                href={`/sell?courseId=${encodeURIComponent(activeCourse.id)}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2B7FA3] bg-white px-4 py-2.5 text-xs font-bold text-[#2B7FA3] transition hover:bg-[#E8F5F8]"
              >
                <PlusCircle className="h-4 w-4" />
                上架二手書
              </Link>
              <a
                href="#catalog-wall"
                onClick={() => setActiveCourse(null)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCECEF] bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <BookOpen className="h-4 w-4" />
                書籍圖鑑牆
              </a>
            </div>
          </div>
        </div>
      )}

      <AddCatalogBookModal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setAddModalPrefill(null);
          setEditingBook(null);
        }}
        prefillCourse={addModalPrefill}
        editingBook={editingBook}
      />
    </section>
  );
}
