import { NextRequest, NextResponse } from "next/server";
import type { GoodItem, GoodsCondition, GoodsStatus } from "@/data/mockGoods";
import { getServerSupabase } from "@/lib/supabase/server";

function mapDbRowToGood(row: Record<string, unknown>): GoodItem {
  const imageUrls = Array.isArray(row.image_urls)
    ? (row.image_urls as string[]).filter(Boolean)
    : [];
  const condRaw = String(row.cond ?? "近全新");
  const cond: GoodsCondition =
    condRaw === "全新" ||
    condRaw === "近全新" ||
    condRaw === "良好" ||
    condRaw === "普通"
      ? condRaw
      : "近全新";
  const statusRaw = String(row.status ?? "販售中");
  const status: GoodsStatus = statusRaw === "已售出" ? "已售出" : "販售中";

  return {
    id: String(row.id),
    cat: String(row.cat ?? "other"),
    title: String(row.title ?? ""),
    price: Math.max(0, Number(row.price ?? 0)),
    cond,
    qty: Math.max(0, Number(row.qty ?? 1)),
    status,
    sellerId: String(row.seller_id ?? "student"),
    sellerName: row.seller_name ? String(row.seller_name) : undefined,
    sellerDept: row.seller_dept ? String(row.seller_dept) : undefined,
    created: String(row.created_at ?? new Date().toISOString()),
    imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
    photos:
      imageUrls.length > 0
        ? imageUrls.map(() => ({ bg: "#e8f3f8", sc: 1, rot: 0 }))
        : [{ bg: "#e8f3f8", sc: 1, rot: 0 }],
    place: Array.isArray(row.place)
      ? (row.place as string[])
      : ["全人村廣場"],
    methods: Array.isArray(row.methods)
      ? (row.methods as string[])
      : ["校園面交"],
    u: String(row.usage_time ?? ""),
    f: String(row.func_desc ?? ""),
    a: String(row.appearance_desc ?? ""),
    n: String(row.buyer_note ?? ""),
  };
}

export async function GET() {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({
      source: "local_fallback",
      reason: "missing_env",
      goods: [],
    });
  }

  try {
    const { data, error } = await supabase
      .from("goods")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !data) {
      return NextResponse.json({
        source: "local_fallback",
        reason: "goods_query_error",
        detail: error?.message ?? "no_rows",
        goods: [],
      });
    }

    return NextResponse.json({
      source: "supabase",
      goods: data.map((row) => mapDbRowToGood(row as Record<string, unknown>)),
    });
  } catch (err) {
    return NextResponse.json({
      source: "local_fallback",
      reason: "exception",
      detail: err instanceof Error ? err.message : "unknown",
      goods: [],
    });
  }
}

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ persisted: false, source: "local_only" });
  }

  try {
    const body = (await req.json()) as Partial<GoodItem>;
    if (!body.id?.trim() || !body.title?.trim()) {
      return NextResponse.json({ error: "缺少商品編號或名稱" }, { status: 400 });
    }

    const { error } = await supabase.from("goods").upsert(
      {
        id: body.id.trim(),
        cat: body.cat ?? "other",
        title: body.title.trim(),
        price: Math.max(0, Number(body.price ?? 0)),
        cond: body.cond ?? "近全新",
        qty: Math.max(0, Number(body.qty ?? 1)),
        status: body.status ?? "販售中",
        seller_id: body.sellerId ?? "student",
        seller_name: body.sellerName ?? "中原同學",
        seller_dept: body.sellerDept ?? "中原大學",
        image_urls: Array.isArray(body.imageUrls) ? body.imageUrls : [],
        place: Array.isArray(body.place) && body.place.length > 0 ? body.place : ["全人村廣場"],
        methods:
          Array.isArray(body.methods) && body.methods.length > 0
            ? body.methods
            : ["校園面交"],
        usage_time: body.u ?? "",
        func_desc: body.f ?? "",
        appearance_desc: body.a ?? "",
        buyer_note: body.n ?? "",
        created_at: body.created ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      return NextResponse.json({ persisted: false, error: error.message });
    }
    return NextResponse.json({ persisted: true, source: "supabase" });
  } catch {
    return NextResponse.json({ persisted: false }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ persisted: false, source: "local_only" });
  }

  try {
    const body = (await req.json()) as Partial<GoodItem>;
    if (!body.id?.trim()) {
      return NextResponse.json({ error: "缺少商品編號" }, { status: 400 });
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.cat !== undefined) patch.cat = body.cat;
    if (body.title !== undefined) patch.title = body.title.trim();
    if (body.price !== undefined) patch.price = Math.max(0, Number(body.price) || 0);
    if (body.cond !== undefined) patch.cond = body.cond;
    if (body.qty !== undefined) patch.qty = Math.max(0, Number(body.qty) || 0);
    if (body.status !== undefined) patch.status = body.status;
    if (body.imageUrls !== undefined) patch.image_urls = body.imageUrls;
    if (body.place !== undefined) patch.place = body.place;
    if (body.methods !== undefined) patch.methods = body.methods;
    if (body.u !== undefined) patch.usage_time = body.u;
    if (body.f !== undefined) patch.func_desc = body.f;
    if (body.a !== undefined) patch.appearance_desc = body.a;
    if (body.n !== undefined) patch.buyer_note = body.n;

    const { error } = await supabase
      .from("goods")
      .update(patch)
      .eq("id", body.id.trim());

    if (error) {
      return NextResponse.json({ persisted: false, error: error.message });
    }
    return NextResponse.json({ persisted: true, source: "supabase" });
  } catch {
    return NextResponse.json({ persisted: false }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ persisted: false, source: "local_only" });
  }

  try {
    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "缺少商品編號" }, { status: 400 });
    }
    const { error } = await supabase.from("goods").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ persisted: false, error: error.message });
    }
    return NextResponse.json({ persisted: true, source: "supabase" });
  } catch {
    return NextResponse.json({ persisted: false }, { status: 500 });
  }
}
