"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function SellError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
      <h1 className="mt-3 text-lg font-extrabold text-slate-900">
        上架頁面發生暫時錯誤
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        可能是相機或掃描元件中斷，請點「重新嘗試」繼續上架；若持續發生，可改用手動輸入 ISBN。
      </p>
      {error?.digest && (
        <p className="mt-1 font-mono text-[11px] text-slate-400">錯誤代碼：{error.digest}</p>
      )}
      <div className="mt-5 flex justify-center gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1e5bb8]"
        >
          <RefreshCw className="h-4 w-4" />
          重新嘗試
        </button>
        <Link
          href="/"
          className="inline-flex items-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          回首頁
        </Link>
      </div>
    </div>
  );
}
