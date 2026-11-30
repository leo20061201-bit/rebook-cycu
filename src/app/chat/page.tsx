"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { ChatWorkspace } from "@/components/ChatWorkspace";

function ChatPageInner() {
  const params = useSearchParams();
  const roomId = params.get("roomId") ?? undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3.5 py-5 sm:px-6 sm:py-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5F8] text-[#2B7FA3]">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-black text-slate-900 sm:text-xl">
              我的聊聊
            </h1>
            <p className="text-xs text-slate-500">
              與中原學長姐或同學即時確認書況、筆記與面交時間
            </p>
          </div>
        </div>
        <Link
          href="/profile"
          className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回個人中心
        </Link>
      </div>

      <ChatWorkspace initialRoomId={roomId} />
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          正在載入聊聊對話室...
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
