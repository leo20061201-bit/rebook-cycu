import { NextRequest, NextResponse } from "next/server";
import { getInMemoryChatStore } from "@/lib/chatStore";
import { getServerSupabase } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    conversationId?: string;
    reporterId?: string;
    reportedId?: string;
    reason?: string;
    detail?: string;
  };

  if (!body.reporterId || !body.reportedId || !body.reason?.trim()) {
    return NextResponse.json({ error: "請選擇檢舉原因" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    await supabase.from("chat_reports").insert({
      conversation_id: body.conversationId ?? null,
      reporter_id: body.reporterId,
      reported_id: body.reportedId,
      reason: body.reason.trim(),
      detail: body.detail?.trim() || null,
    });
  }

  const store = getInMemoryChatStore();
  const entry = {
    id: `rpt-${Date.now()}`,
    conversationId: body.conversationId,
    reporterId: body.reporterId,
    reportedId: body.reportedId,
    reason: body.reason.trim(),
    detail: body.detail?.trim(),
    createdAt: new Date().toISOString(),
  };
  store.reports.push(entry);

  return NextResponse.json({ ok: true, report: entry });
}
