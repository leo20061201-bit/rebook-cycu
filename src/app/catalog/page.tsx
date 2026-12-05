"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookPlus, BookmarkCheck, Layers, LayoutGrid } from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { AddCatalogBookModal } from "@/components/AddCatalogBookModal";
import { BookCatalogExplorer } from "@/components/BookCatalogExplorer";
import { BookCollectorCard } from "@/components/BookCollectorCard";
import { BookQuickModal } from "@/components/BookQuickModal";
import { BookCard } from "@/types/rebook";

function CatalogContent() {
  const searchParams = useSearchParams();
  const initialDept = searchParams.get("dept") ?? "all";
  const initialQ = searchParams.get("q") ?? "";

  const { books, listings, collectionIds, toggleCollect } = useRebook();
  const [viewMode, setViewMode] = useState<"explorer" | "grouped">("explorer");
  const [activeBook, setActiveBook] = useState<BookCard | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const completionPct =
    books.length > 0 ? Math.round((collectionIds.length / books.length) * 100) : 0;

  return (
    <div className="pb-8">
      {/* Atlas Banner */}
      <section className="border-b border-[#DCECEF] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
              <BookmarkCheck className="h-3.5 w-3.5" />
              全校圖鑑收藏進度 {collectionIds.length} / {books.length}（{completionPct}%）
            </span>
            <h1 className="mt-2 text-2xl font-black text-[#243B4A] sm:text-3xl">
              中原大學課程書籍圖鑑
            </h1>
            <p className="mt-1 text-sm text-[#5F7785]">
              每一本課程指定教材都是一張專屬書籍，支援依學院分類檢視或進階條件篩選。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#2B7FA3] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1e5bb8]"
            >
              <BookPlus className="h-4 w-4" />
              新增書籍
            </button>
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-1">
              <button
                type="button"
                onClick={() => setViewMode("explorer")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  viewMode === "explorer"
                    ? "bg-[#2B7FA3] text-white shadow-xs"
                    : "text-[#5F7785] hover:bg-white"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                篩選網格檢視
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  viewMode === "grouped"
                    ? "bg-[#2B7FA3] text-white shadow-xs"
                    : "text-[#5F7785] hover:bg-white"
                }`}
              >
                <Layers className="h-4 w-4" />
                依學院圖鑑分區
              </button>
            </div>
          </div>
        </div>
      </section>

      {viewMode === "explorer" ? (
        <BookCatalogExplorer
          key={`cat-${initialDept}-${initialQ}`}
          title="全校課程書籍總覽"
          subtitle="點擊右上角愛心可直接收藏，點擊翻面圖示可快速翻卡查看教授與圖書館狀態。"
          initialDepartmentId={initialDept}
          initialBookQuery={initialQ}
        />
      ) : (
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
          {CYCU_COLLEGES.map((college) => {
            const collegeBooks = books.filter((b) => b.collegeId === college.id);
            const collegeDepts = CYCU_DEPARTMENTS.filter(
              (d) => d.collegeId === college.id
            );
            const collectedInCollege = collegeBooks.filter((b) =>
              collectionIds.includes(b.id)
            ).length;

            return (
              <section
                key={college.id}
                className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCECEF] pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#243B4A]">
                      {college.name}
                    </h2>
                    <p className="text-xs text-[#5F7785]">
                      涵蓋系所：{collegeDepts.map((d) => d.shortName).join("、")}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
                    已收錄 {collectedInCollege} / {collegeBooks.length} 本
                  </span>
                </div>

                {collegeBooks.length > 0 ? (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {collegeBooks.map((book) => (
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
                  <p className="rounded-2xl bg-[#F7FBFC] p-6 text-center text-sm text-[#5F7785]">
                    此學院目前尚未有示範書籍，歡迎透過「我要上架」新增第一本教科書！
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}

      <BookQuickModal book={activeBook} onClose={() => setActiveBook(null)} />
      <AddCatalogBookModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={(created) => setActiveBook(created)}
      />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-[#5F7785]">
          載入書籍圖鑑中...
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
