import { NextRequest, NextResponse } from "next/server";
import {
  buildMessagePreview,
  getInMemoryChatStore,
  isBlockedBetween,
} from "@/lib/chatStore";
import { getServerSupabase } from "@/lib/supabase/server";
import { ChatMessage, ChatMessageType, ChatProductInfo } from "@/types/rebook";

function mapDbMessage(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_id),
    senderName: String(row.sender_name),
    senderAvatar: String(row.sender_avatar ?? "📘"),
    messageType: (row.message_type as ChatMessageType) ?? "text",
    content: String(row.content ?? ""),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    productSnapshot: (row.product_snapshot as ChatProductInfo | null) ?? undefined,
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/**
 * GET /api/chat/messages?conversationId=...&since=...
 */
export async function GET(req: NextRequest) {
  const conversationId = req.nextUrl.searchParams.get("conversationId") ?? "";
  if (!conversationId) {
    return NextResponse.json({ error: "缺少 conversationId" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (!error && data) {
      return NextResponse.json({
        messages: data.map((r) => mapDbMessage(r as Record<string, unknown>)),
      });
    }
  }

  const store = getInMemoryChatStore();
  const messages = store.messages
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return NextResponse.json({ messages });
}

/**
 * POST /api/chat/messages
 * 傳送文字、圖片或商品卡片訊息，並檢查封鎖狀態與更新未讀數
 */
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    conversationId: string;
    senderId: string;
    senderName: string;
    senderAvatar: string;
    messageType?: ChatMessageType;
    content?: string;
    imageUrl?: string;
    productSnapshot?: ChatProductInfo;
  };

  if (!body.conversationId || !body.senderId) {
    return NextResponse.json({ error: "缺少必要參數" }, { status: 400 });
  }

  const messageType: ChatMessageType = body.messageType ?? "text";
  const content = (body.content ?? "").trim();
  if (messageType === "text" && !content) {
    return NextResponse.json({ error: "訊息內容不可為空" }, { status: 400 });
  }
  if (messageType === "image" && !body.imageUrl) {
    return NextResponse.json({ error: "缺少圖片資料" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    const { data: conv } = await supabase
      .from("chat_conversations")
      .select("*")
      .eq("id", body.conversationId)
      .maybeSingle();

    if (conv) {
      const otherId =
        conv.participant_a === body.senderId ? conv.participant_b : conv.participant_a;
      const { data: blockHit } = await supabase
        .from("chat_blocks")
        .select("*")
        .or(
          `and(blocker_id.eq.${body.senderId},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${body.senderId})`
        )
        .limit(1);

      if (blockHit && blockHit.length > 0) {
        return NextResponse.json(
          { error: "無法傳送訊息：雙方已封鎖或解除對話" },
          { status: 403 }
        );
      }

      const { data: inserted, error } = await supabase
        .from("chat_messages")
        .insert({
          conversation_id: body.conversationId,
          sender_id: body.senderId,
          sender_name: body.senderName,
          sender_avatar: body.senderAvatar,
          message_type: messageType,
          content,
          image_url: body.imageUrl ?? null,
          product_snapshot: body.productSnapshot ?? null,
        })
        .select("*")
        .single();

      if (!error && inserted) {
        const preview = buildMessagePreview(messageType, content, body.productSnapshot);
        const isSenderA = conv.participant_a === body.senderId;
        await supabase
          .from("chat_conversations")
          .update({
            last_message_preview: preview,
            last_message_at: inserted.created_at,
            unread_for_a: isSenderA ? conv.unread_for_a : Number(conv.unread_for_a ?? 0) + 1,
            unread_for_b: isSenderA ? Number(conv.unread_for_b ?? 0) + 1 : conv.unread_for_b,
            updated_at: new Date().toISOString(),
          })
          .eq("id", body.conversationId);

        return NextResponse.json({
          message: mapDbMessage(inserted as Record<string, unknown>),
        });
      }
    }
  }

  // In-memory store
  const store = getInMemoryChatStore();
  const conv = store.conversations.find((c) => c.id === body.conversationId);
  if (!conv) {
    return NextResponse.json({ error: "找不到此聊天室" }, { status: 404 });
  }

  const otherId =
    conv.participantA === body.senderId ? conv.participantB : conv.participantA;
  const blockState = isBlockedBetween(store.blocks, body.senderId, otherId);
  if (blockState.blockedByMe || blockState.blockedByOther) {
    return NextResponse.json(
      {
        error: blockState.blockedByMe
          ? "您已封鎖對方，請先解除封鎖後再傳送訊息"
          : "對方已無法接收訊息",
      },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const msg: ChatMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    conversationId: body.conversationId,
    senderId: body.senderId,
    senderName: body.senderName,
    senderAvatar: body.senderAvatar,
    messageType,
    content,
    imageUrl: body.imageUrl,
    productSnapshot: body.productSnapshot,
    isRead: false,
    createdAt: nowIso,
  };

  store.messages.push(msg);
  conv.lastMessagePreview = buildMessagePreview(
    messageType,
    content,
    body.productSnapshot
  );
  conv.lastMessageAt = nowIso;
  if (conv.participantA === body.senderId) {
    conv.unreadForB += 1;
  } else {
    conv.unreadForA += 1;
  }

  return NextResponse.json({ message: msg });
}

/**
 * PATCH /api/chat/messages
 * 將聊天室內對方傳來的訊息標記為已讀，並歸零自己的未讀數
 */
export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as {
    conversationId: string;
    readerId: string;
  };
  if (!body.conversationId || !body.readerId) {
    return NextResponse.json({ error: "缺少必要參數" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (supabase) {
    const { data: conv } = await supabase
      .from("chat_conversations")
      .select("*")
      .eq("id", body.conversationId)
      .maybeSingle();

    if (conv) {
      await supabase
        .from("chat_messages")
        .update({ is_read: true })
        .eq("conversation_id", body.conversationId)
        .neq("sender_id", body.readerId);

      const isA = conv.participant_a === body.readerId;
      await supabase
        .from("chat_conversations")
        .update(isA ? { unread_for_a: 0 } : { unread_for_b: 0 })
        .eq("id", body.conversationId);

      return NextResponse.json({ ok: true });
    }
  }

  const store = getInMemoryChatStore();
  const conv = store.conversations.find((c) => c.id === body.conversationId);
  if (conv) {
    if (conv.participantA === body.readerId) conv.unreadForA = 0;
    if (conv.participantB === body.readerId) conv.unreadForB = 0;
  }
  for (const m of store.messages) {
    if (m.conversationId === body.conversationId && m.senderId !== body.readerId) {
      m.isRead = true;
    }
  }

  return NextResponse.json({ ok: true });
}
