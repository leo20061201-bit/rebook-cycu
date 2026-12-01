"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200/80 bg-white/80 py-8 text-sm text-slate-600">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#2B7FA3]">
              <BookOpen className="h-4 w-4" />
              RE:BOOK｜書適圈
            </span>
            <span className="rounded-full bg-[#E8F5F8] px-2.5 py-0.5 text-xs font-semibold text-[#2B7FA3]">
              中原大學 CYCU 校園教科書與二手好物循環平台
            </span>
          </div>
          <p className="text-xs text-slate-500">
            每一頁都有溫度，下一站由你守護。依系所、課程與 ISBN 串聯校內教材流轉。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <Link href="/catalog" className="text-slate-600 hover:text-[#2B7FA3]">
            書籍圖鑑
          </Link>
          <Link href="/courses" className="text-slate-600 hover:text-[#2B7FA3]">
            課程瀏覽
          </Link>
          <Link href="/sell" className="text-slate-600 hover:text-[#2B7FA3]">
            我要上架
          </Link>
          <Link href="/chat" className="text-slate-600 hover:text-[#2B7FA3]">
            我的聊聊
          </Link>
          <Link
            href="/sustainability"
            className="text-teal-700 hover:text-teal-900"
          >
            永續循環數據
          </Link>
        </div>
      </div>
    </footer>
  );
}
