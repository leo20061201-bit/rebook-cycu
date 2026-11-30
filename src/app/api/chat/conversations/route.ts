import { NextRequest, NextResponse } from "next/server";
import { canonicalPair, getInMemoryChatStore } from "@/lib/chatStore";
import { getServerSupabase } from "@/lib/supabase/server";
import { ChatConversation, ChatProductInfo } from "@/types/rebook";

function mapDbConversation(row: Record<string, unknown>): ChatConversation {
  const activeProduct: ChatProductInfo | undefined = row.active_product_id
    ? {
        id: String(row.active_product_id),
        title: String(row.active_product_title ?? ""),
        price: Number(row.active_product_price ?? 0),
        imageUrl: row.active_product_image
          ? String(row.active_product_image)
          : undefined,
        url: String(row.active_product_url ?? "/"),
      }
    : undefined;

  return {
    id: String(row.id),
    participantA: String(row.participant_a),
    participantB: String(row.participant_b),
    participantAName: String(row.participant_a_name),
    participantAAvatar: String(row.participant_a_avatar ?? "📘"),
    participantBName: String(row.participant_b_name),
    participantBAvatar: String(row.participant_b_avatar ?? "🎓"),
    activeProduct,
    lastMessagePreview: String(row.last_message_preview ?? ""),
    lastMessageAt: String(row.last_message_at ?? new Date().toISOString()),
    unreadForA: Number(row.unread_for_a ?? 0),
    unreadForB: Number(row.unread_for_b ?? 0),
  };
}

/**
 * GET /api/chat/conversations?userId=...
 * 取得使用者的所有聊聊對象（依最後訊息時間排序）及封鎖名單
 */
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId") || "current-user";
  const supabase = getServerSupabase();

  if (supabase) {
    const { data, error } = await supabase
      .from("chat_conversations")
      .select("*")
      .or(`participant_a.eq.${userId},participant_b.eq.${userId}`)
      .order("last_message_at", { ascending: false });

    const { data: blockRows } = await supabase
      .from("chat_blocks")
      .select("*")
      .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);

    if (!error && data) {
      return NextResponse.json({
        source: "supabase",
        conversations: data.map((r) => mapDbConversation(r as Record<string, unknown>)),
        blocks: (blockRows ?? []).map((b: Record<string, unknown>) => ({
          blockerId: String(b.blocker_id),
          blockedId: String(b.blocked_id),
          createdAt: String(b.created_at),
        })),
      });
    }
  }

  const store = getInMemoryChatStore();
  const conversations = store.conversations
    .filter((c) => c.participantA === userId || c.participantB === userId)
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

  const blocks = store.blocks.filter(
    (b) => b.blockerId === userId || b.blockedId === userId
  );

  return NextResponse.json({
    source: "local_memory",
    conversations,
    blocks,
  });
}

/**
 * POST /api/chat/conversations
 * 依買賣雙方整合為唯一聊天室（不重複建立），並更新當前討論商品資訊
 */
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    buyer: { id: string; name: string; avatar: string };
    seller: { id: string; name: string; avatar: string };
    product?: ChatProductInfo;
  };

  if (!body.buyer?.id || !body.seller?.id) {
    return NextResponse.json({ error: "缺少買家或賣家資訊" }, { status: 400 });
  }

  const { a, b } = canonicalPair(body.buyer, body.seller);
  const supabase = getServerSupabase();

  if (supabase) {
    const { data: existing } = await supabase
      .from("chat_conversations")
      .select("*")
      .eq("participant_a", a.id)
      .eq("participant_b", b.id)
      .maybeSingle();

    if (existing) {
      if (body.product) {
        const { data: updated } = await supabase
          .from("chat_conversations")
          .update({
            active_product_id: body.product.id,
            active_product_title: body.product.title,
            active_product_price: body.product.price,
            active_product_image: body.product.imageUrl ?? null,
            active_product_url: body.product.url,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .select("*")
          .single();

        if (updated) {
          return NextResponse.json({
            conversation: mapDbConversation(updated as Record<string, unknown>),
            created: false,
          });
        }
      }
      return NextResponse.json({
        conversation: mapDbConversation(existing as Record<string, unknown>),
        created: false,
      });
    }

    const { data: inserted, error } = await supabase
      .from("chat_conversations")
      .insert({
        participant_a: a.id,
        participant_b: b.id,
        participant_a_name: a.name,
        participant_a_avatar: a.avatar,
        participant_b_name: b.name,
        participant_b_avatar: b.avatar,
        active_product_id: body.product?.id ?? null,
        active_product_title: body.product?.title ?? null,
        active_product_price: body.product?.price ?? null,
        active_product_image: body.product?.imageUrl ?? null,
        active_product_url: body.product?.url ?? null,
      })
      .select("*")
      .single();

    if (!error && inserted) {
      return NextResponse.json({
        conversation: mapDbConversation(inserted as Record<string, unknown>),
        created: true,
      });
    }
  }

  // In-memory store（同一買賣家重複點擊商品只會更新 activeProduct，不會建立重複聊天室）
  const store = getInMemoryChatStore();
  const existing = store.conversations.find(
    (c) => c.participantA === a.id && c.participantB === b.id
  );

  if (existing) {
    existing.participantAName = a.name;
    existing.participantAAvatar = a.avatar;
    existing.participantBName = b.name;
    existing.participantBAvatar = b.avatar;
    if (body.product) {
      existing.activeProduct = body.product;
    }
    return NextResponse.json({ conversation: existing, created: false });
  }

  const created: ChatConversation = {
    id: `conv-${a.id}__${b.id}`,
    participantA: a.id,
    participantB: b.id,
    participantAName: a.name,
    participantAAvatar: a.avatar,
    participantBName: b.name,
    participantBAvatar: b.avatar,
    activeProduct: body.product,
    lastMessagePreview: body.product ? `詢問商品：${body.product.title}` : "",
    lastMessageAt: new Date().toISOString(),
    unreadForA: 0,
    unreadForB: 0,
  };

  store.conversations.unshift(created);
  return NextResponse.json({ conversation: created, created: true });
}
