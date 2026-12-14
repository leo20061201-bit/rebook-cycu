import { NextRequest, NextResponse } from "next/server";
import { normalizeIsbn } from "@/lib/isbn";
import { getServerSupabase } from "@/lib/supabase/server";
import {
  BookCondition,
  GradeLevel,
  ListingMode,
  NotesLevel,
} from "@/types/rebook";

interface CreateListingPayload {
  title: string;
  author?: string;
  publisher?: string;
  edition?: string;
  publishYear?: number;
  isbn?: string;
  coverUrl?: string;
  departmentId?: string;
  grade?: GradeLevel;
  courseName?: string;
  instructor?: string;
  newBookPrice?: number;
  catalogCode?: string;
  courseIds?: string[];
  sellerId?: string;
  price: number;
  mode?: ListingMode;
  condition: BookCondition;
  notesLevel: NotesLevel;
  description?: string;
  images?: string[];
  meetupLocations?: string[];
  meetupLocation?: string;
  meetupTimeSlots?: string[];
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapConditionForDb(cond?: BookCondition): "全新" | "近全新" | "良好" | "普通" {
  if (cond === "全新" || cond === "近全新" || cond === "良好" || cond === "普通") {
    return cond;
  }
  return "良好";
}

function mapTradeTypeForDb(mode?: ListingMode): "出售" | "捐贈" | "交換" {
  if (mode === "免費捐贈") return "捐贈";
  if (mode === "開放交換") return "交換";
  return "出售";
}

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
      message: "目前為本機示範模式，已由瀏覽器狀態保存。",
    });
  }

  try {
    const authorsArray = body.author
      ? body.author
          .split("/")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    const deptId = body.departmentId?.trim() || "im";
    const courseCode =
      body.catalogCode?.trim() ||
      `CYCU-${deptId.toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;

    // 1. Upsert 書本圖鑑主表（對齊實際 public.books 資料表欄位）
    let bookId: string | null = null;
    if (isbn13) {
      const { data: existing } = await supabase
        .from("books")
        .select("id, cover_url")
        .eq("isbn_13", isbn13)
        .maybeSingle();

      if (existing?.id) {
        bookId = String(existing.id);
        await supabase
          .from("books")
          .update({
            title: body.title.trim(),
            authors: authorsArray,
            publisher: body.publisher?.trim() || "",
            edition: body.edition?.trim() || "第 1 版",
            publish_year: body.publishYear || new Date().getFullYear(),
            department_id: deptId,
            grade: body.grade || "大二",
            course_name: body.courseName?.trim() || "課程教材",
            instructor: body.instructor?.trim() || "",
            cover_url: existing.cover_url || body.coverUrl || null,
            list_price: Math.max(0, Number(body.newBookPrice) || 600),
            updated_at: new Date().toISOString(),
          })
          .eq("id", bookId);
      }
    }

    if (!bookId) {
      const { data: insertedBook, error: bookErr } = await supabase
        .from("books")
        .insert({
          course_code: courseCode,
          title: body.title.trim(),
          authors: authorsArray,
          isbn_13: isbn13,
          publisher: body.publisher?.trim() || "",
          edition: body.edition?.trim() || "第 1 版",
          publish_year: body.publishYear || new Date().getFullYear(),
          department_id: deptId,
          grade: body.grade || "大二",
          course_name: body.courseName?.trim() || "課程教材",
          instructor: body.instructor?.trim() || "",
          cover_url: body.coverUrl || null,
          list_price: Math.max(0, Number(body.newBookPrice) || 600),
        })
        .select("id")
        .single();

      if (bookErr || !insertedBook) {
        return NextResponse.json(
          { error: bookErr?.message ?? "建立書本圖鑑失敗" },
          { status: 500 }
        );
      }
      bookId = String(insertedBook.id);
    }

    // 2. 解析有效的 seller_id（listings.seller_id 參照 public.users(id)）
    let sellerUuid: string | null = null;
    if (body.sellerId && UUID_RE.test(body.sellerId)) {
      const { data: userHit } = await supabase
        .from("users")
        .select("id")
        .eq("id", body.sellerId)
        .maybeSingle();
      if (userHit?.id) sellerUuid = String(userHit.id);
    }
    if (!sellerUuid) {
      const { data: firstUser } = await supabase
        .from("users")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (firstUser?.id) sellerUuid = String(firstUser.id);
    }

    if (!sellerUuid) {
      // 尚未建立任何會員帳號時，仍保留書籍主檔寫入成功
      return NextResponse.json({
        persistedToSupabase: true,
        bookPersisted: true,
        listingPersisted: false,
        bookId,
        normalizedIsbn13: isbn13,
        normalizedIsbn10: isbn10,
        note: "books_saved_no_users_row",
      });
    }

    // 3. 新增賣家上架商品 (對齊實際 public.listings 資料表欄位)
    const locations =
      body.meetupLocations && body.meetupLocations.length > 0
        ? body.meetupLocations
        : body.meetupLocation
          ? body.meetupLocation
              .split("、")
              .map((s) => s.trim())
              .filter(Boolean)
          : ["全人村"];
    const timeSlots =
      body.meetupTimeSlots && body.meetupTimeSlots.length > 0
        ? body.meetupTimeSlots
        : ["12:10 - 13:00"];

    const { data: listing, error: listingErr } = await supabase
      .from("listings")
      .insert({
        book_id: bookId,
        seller_id: sellerUuid,
        condition: mapConditionForDb(body.condition),
        notes: body.notesLevel || "少量重點畫線",
        price:
          body.mode === "免費捐贈"
            ? 0
            : Math.max(0, Number(body.price) || 0),
        trade_type: mapTradeTypeForDb(body.mode),
        meetup_locations: locations,
        meetup_times: timeSlots,
        description: body.description?.trim() || null,
        images: body.images ?? [],
        status: "上架中",
      })
      .select("id")
      .single();

    if (listingErr) {
      return NextResponse.json({
        persistedToSupabase: true,
        bookPersisted: true,
        listingPersisted: false,
        bookId,
        error: listingErr.message,
      });
    }

    return NextResponse.json({
      persistedToSupabase: true,
      bookPersisted: true,
      listingPersisted: true,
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
