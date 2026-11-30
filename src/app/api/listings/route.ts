import { NextRequest, NextResponse } from "next/server";
import { normalizeIsbn } from "@/lib/isbn";
import { getServerSupabase } from "@/lib/supabase/server";
import { BookCondition, CONDITION_TO_DB, NOTES_TO_DB, NotesLevel } from "@/types/rebook";

interface CreateListingPayload {
  title: string;
  author?: string;
  publisher?: string;
  edition?: string;
  publishYear?: number;
  isbn?: string;
  coverUrl?: string;
  courseIds?: string[];
  sellerId?: string;
  price: number;
  condition: BookCondition;
  notesLevel: NotesLevel;
  description?: string;
  images?: string[];
  meetupLocation?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  let body: CreateListingPayload;
  try {
    body = (await req.json()) as CreateListingPayload;
  } catch {
    return NextResponse.json({ error: "無效的 JSON 請求格式" }, { status: 400 });
  }

  if (!body.title?.trim()) {
    return NextResponse.json({ error: "書名為必填欄位" }, { status: 400 });
  }

  const normalized = body.isbn ? normalizeIsbn(body.isbn) : null;
  const isbn13 = normalized?.isbn13 ?? null;
  const isbn10 = normalized?.isbn10 ?? null;

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({
      persistedToSupabase: false,
      mode: "local_prototype",
      normalizedIsbn13: isbn13,
      normalizedIsbn10: isbn10,
      message: "目前為本機示範模式（未設定 Supabase 環境變數），已由前端狀態同步保存。",
    });
  }

  try {
    // 1. Upsert 書本圖鑑主表 (以 isbn_13 為唯一鍵)
    let bookId: string | null = null;
    if (isbn13) {
      const { data: existing } = await supabase
        .from("books")
        .select("id, is_verified")
        .eq("isbn_13", isbn13)
        .maybeSingle();

      if (existing) {
        bookId = existing.id;
        if (!existing.is_verified) {
          await supabase
            .from("books")
            .update({
              title: body.title.trim(),
              author: body.author?.trim() || null,
              publisher: body.publisher?.trim() || null,
              edition: body.edition?.trim() || null,
              publish_year: body.publishYear || null,
              cover_url: body.coverUrl || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
        }
      }
    }

    if (!bookId) {
      const { data: insertedBook, error: bookErr } = await supabase
        .from("books")
        .insert({
          isbn_13: isbn13,
          isbn_10: isbn10,
          title: body.title.trim(),
          author: body.author?.trim() || null,
          publisher: body.publisher?.trim() || null,
          edition: body.edition?.trim() || null,
          publish_year: body.publishYear || null,
          cover_url: body.coverUrl || null,
        })
        .select("id")
        .single();

      if (bookErr || !insertedBook) {
        return NextResponse.json(
          { error: bookErr?.message ?? "建立書本圖鑑失敗" },
          { status: 500 }
        );
      }
      bookId = insertedBook.id;
    }

    // 2. 綁定 book_courses 多對多關聯並累加 usage_count
    const uuidCourseIds = (body.courseIds ?? []).filter((id) => UUID_RE.test(id));
    for (const courseId of uuidCourseIds) {
      await supabase.rpc("increment_book_course_usage", {
        p_book_id: bookId,
        p_course_id: courseId,
      });
    }

    // 3. 新增賣家上架商品 (listings)
    const dbCondition = CONDITION_TO_DB[body.condition] ?? "good";
    const dbNotesLevel = NOTES_TO_DB[body.notesLevel] ?? "light";
    const sellerUuid =
      body.sellerId && UUID_RE.test(body.sellerId)
        ? body.sellerId
        : "00000000-0000-0000-0000-000000000001";

    const { data: listing, error: listingErr } = await supabase
      .from("listings")
      .insert({
        book_id: bookId,
        course_id: uuidCourseIds[0] ?? null,
        seller_id: sellerUuid,
        price: Math.max(0, Number(body.price) || 0),
        condition: dbCondition,
        notes_level: dbNotesLevel,
        description: body.description?.trim() || null,
        images: body.images ?? [],
        meetup_location: body.meetupLocation || "全人村",
        status: "active",
      })
      .select("id")
      .single();

    if (listingErr) {
      return NextResponse.json({ error: listingErr.message }, { status: 500 });
    }

    return NextResponse.json({
      persistedToSupabase: true,
      bookId,
      listingId: listing?.id,
      normalizedIsbn13: isbn13,
      normalizedIsbn10: isbn10,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "伺服器錯誤" },
      { status: 500 }
    );
  }
}
