import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/transactions
 * 寫入預約面交紀錄至 Supabase `transactions` 並將 `listings.status` 更新為「已預約」
 */
export async function POST(req: NextRequest) {
  let body: {
    listingId?: string;
    bookId?: string;
    buyerId?: string;
    sellerId?: string;
    selectedLocation?: string;
    selectedDate?: string;
    selectedTimeSlot?: string;
    buyerMessage?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({
      persistedToSupabase: false,
      message: "未設定 Supabase 環境變數，由前端狀態管理預約。",
    });
  }

  if (
    !body.listingId ||
    !body.bookId ||
    !UUID_RE.test(body.listingId) ||
    !UUID_RE.test(body.bookId)
  ) {
    return NextResponse.json({
      persistedToSupabase: false,
      message: "非 Supabase UUID 資料，僅保留於本機交易紀錄。",
    });
  }

  const buyerId =
    body.buyerId && UUID_RE.test(body.buyerId)
      ? body.buyerId
      : "00000000-0000-0000-0000-000000000001";
  const sellerId =
    body.sellerId && UUID_RE.test(body.sellerId)
      ? body.sellerId
      : "00000000-0000-0000-0000-000000000002";

  try {
    const { data: tx, error: txErr } = await supabase
      .from("transactions")
      .insert({
        listing_id: body.listingId,
        book_id: body.bookId,
        buyer_id: buyerId,
        seller_id: sellerId,
        selected_location: body.selectedLocation || "全人村",
        selected_date: body.selectedDate || new Date().toISOString().slice(0, 10),
        selected_time_slot: body.selectedTimeSlot || "12:10 - 13:00",
        buyer_message: body.buyerMessage?.trim() || null,
        status: "等待賣家確認",
      })
      .select("id")
      .single();

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 500 });
    }

    await supabase
      .from("listings")
      .update({ status: "已預約", updated_at: new Date().toISOString() })
      .eq("id", body.listingId);

    return NextResponse.json({
      persistedToSupabase: true,
      transactionId: tx?.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "寫入預約失敗" },
      { status: 500 }
    );
  }
}
