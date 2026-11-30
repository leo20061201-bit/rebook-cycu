import { NextRequest, NextResponse } from "next/server";
import { getInMemoryChatStore } from "@/lib/chatStore";
import { getServerSupabase } from "@/lib/supabase/server";

/**
 * POST /api/chat/block -> 封鎖對方
 * DELETE /api/chat/block -> 解除封鎖
 */
export async function POST(req: NextRequest) {
  const { blockerId, blockedId } = (await req.json()) as {
    blockerId?: string;
    blockedId?: string;
  };
  if (!blockerId || !blockedId) {
    return NextResponse.json({ error: "缺少必要參數" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    await supabase
      .from("chat_blocks")
      .upsert({ blocker_id: blockerId, blocked_id: blockedId });
  }

  const store = getInMemoryChatStore();
  if (!store.blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId)) {
    store.blocks.push({
      blockerId,
      blockedId,
      createdAt: new Date().toISOString(),
    });
  }

  return NextResponse.json({ blocked: true });
}

export async function DELETE(req: NextRequest) {
  const { blockerId, blockedId } = (await req.json()) as {
    blockerId?: string;
    blockedId?: string;
  };
  if (!blockerId || !blockedId) {
    return NextResponse.json({ error: "缺少必要參數" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    await supabase
      .from("chat_blocks")
      .delete()
      .eq("blocker_id", blockerId)
      .eq("blocked_id", blockedId);
  }

  const store = getInMemoryChatStore();
  store.blocks = store.blocks.filter(
    (b) => !(b.blockerId === blockerId && b.blockedId === blockedId)
  );

  return NextResponse.json({ blocked: false });
}
