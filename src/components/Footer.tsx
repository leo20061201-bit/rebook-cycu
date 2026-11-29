"use client";

import Link from "next/link";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export function Footer() {
  const { resetDemoData } = useRebook();

  return (
    <footer className="border-t border-slate-200/80 bg-white/80 py-8 text-sm text-slate-600">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#2B7FA3]">RE:BOOK｜書適圈</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              中原大學 CYCU 校園互動原型
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200/70">
              <ShieldCheck className="h-3.5 w-3.5" />
              {isSupabaseConfigured
                ? "已偵測 Supabase 環境變數"
                : "目前為示範模擬資料模式（尚未串接真實後端）"}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            頁面內之圖書館館藏、AI 封面辨識與永續統計數據目前均為示範資料，並已預留 Google Cloud Vision、Google Books、ISBN 查詢與 Supabase 整合架構。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <Link href="/catalog" className="text-slate-600 hover:text-[#2B7FA3]">
            書籍圖鑑
          </Link>
          <Link href="/sell" className="text-slate-600 hover:text-[#2B7FA3]">
            AI 智慧上架
          </Link>
          <Link
            href="/sustainability"
            className="text-teal-700 hover:text-teal-900"
          >
            永續循環數據
          </Link>
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-600 transition hover:border-[#2B7FA3]/30 hover:text-[#2B7FA3]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重設示範資料
          </button>
        </div>
      </div>
    </footer>
  );
}
