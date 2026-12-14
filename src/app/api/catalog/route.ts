import { NextRequest, NextResponse } from "next/server";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { getServerSupabase } from "@/lib/supabase/server";
import {
  BookCard,
  BookCondition,
  BookListing,
  GradeLevel,
  ListingMode,
  MeetupLocation,
  NotesLevel,
} from "@/types/rebook";

function mapDbMode(tradeType?: string): ListingMode {
  if (tradeType === "捐贈" || tradeType === "免費捐贈") return "免費捐贈";
  if (tradeType === "交換" || tradeType === "開放交換") return "開放交換";
  return "出售";
}

export async function GET() {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({
      source: "local_fallback",
      reason: "missing_env",
      books: [],
      listings: [],
    });
  }

  try {
    const { data: bookRows, error: booksErr } = await supabase
      .from("books")
      .select("*")
      .order("created_at", { ascending: false });

    if (booksErr || !bookRows) {
      return NextResponse.json({
        source: "local_fallback",
        reason: "books_query_error",
        detail: booksErr?.message ?? "no_rows",
        books: [],
        listings: [],
      });
    }

    const { data: listingRows } = await supabase
      .from("listings")
      .select(
        `
        *,
        seller:users ( id, nickname, department, grade, rating_avg, completed_trades )
      `
      )
      .in("status", ["上架中", "active", "已預約", "reserved"])
      .order("created_at", { ascending: false });

    const books: BookCard[] = bookRows.map((b: Record<string, unknown>) => {
      const authorsArr = Array.isArray(b.authors)
        ? (b.authors as string[]).join(" / ")
        : String(b.author ?? "");
      const deptId = String(b.department_id ?? "im");
      const matchedDept = CYCU_DEPARTMENTS.find((d) => d.id === deptId);
      const grade = (["大一", "大二", "大三", "大四"].includes(String(b.grade))
        ? String(b.grade)
        : "大二") as GradeLevel;

      return {
        id: String(b.id),
        catalogCode: String(b.course_code ?? `CYCU-${deptId.toUpperCase()}-101`),
        title: String(b.title ?? ""),
        author: authorsArr,
        isbn: String(b.isbn_13 ?? b.isbn ?? ""),
        isbn10: b.isbn_10 ? String(b.isbn_10) : undefined,
        publisher: String(b.publisher ?? ""),
        edition: String(b.edition ?? "第 1 版"),
        publishYear: Number(b.publish_year ?? new Date().getFullYear()),
        collegeId: matchedDept?.collegeId ?? "business",
        departmentId: deptId,
        grade,
        courseName: String(b.course_name ?? "課程教材"),
        instructor: String(b.instructor ?? "授課教師"),
        coverUrl: b.cover_url ? String(b.cover_url) : undefined,
        coverPalette: {
          bgFrom: "#2B7FA3",
          bgTo: "#0EA5E9",
          badge: "校內流轉",
        },
        newBookPrice: Number(b.list_price ?? 600),
        libraryHolding: {
          branch: "中原大學 張靜愚紀念圖書館",
          callNumber: "待串接校方館藏系統",
          totalCopies: 0,
          availableCopies: 0,
          statusText: "待串接校方館藏系統",
          locationNote: "可點擊前往中原圖書館館藏網頁查詢",
        },
        tags: [grade],
      };
    });

    const listings: BookListing[] = (listingRows ?? []).map(
      (l: Record<string, unknown>) => {
        const seller = (l.seller as Record<string, unknown> | null) ?? null;
        const sellerName = seller?.nickname ? String(seller.nickname) : "中原賣家";
        const sellerDept = seller?.department
          ? `${seller.department} ${seller.grade ?? ""}`.trim()
          : "中原大學";
        const status = String(l.status ?? "上架中");
        const isAvailable = status === "上架中" || status === "active";

        return {
          id: String(l.id),
          bookId: String(l.book_id),
          sellerId: String(l.seller_id),
          sellerName,
          sellerDepartment: sellerDept,
          sellerAvatarColor: "#2B7FA3",
          sellerRating: Number(seller?.rating_avg ?? 5.0),
          sellerCompletedCount: Number(seller?.completed_trades ?? 0),
          mode: mapDbMode(String(l.trade_type ?? "出售")),
          price: Number(l.price ?? 0),
          condition: (l.condition as BookCondition) ?? "良好",
          notesLevel: (l.notes as NotesLevel) ?? "少量重點畫線",
          meetupLocations: (Array.isArray(l.meetup_locations)
            ? l.meetup_locations
            : ["全人村"]) as MeetupLocation[],
          meetupDateRange: "平日皆可",
          meetupTimeSlots: Array.isArray(l.meetup_times)
            ? (l.meetup_times as string[])
            : ["12:10 - 13:00"],
          note: l.description ? String(l.description) : undefined,
          images: Array.isArray(l.images) ? (l.images as string[]) : undefined,
          createdAt: String(l.created_at ?? new Date().toISOString()).slice(0, 10),
          isAvailable,
        };
      }
    );

    return NextResponse.json({
      source: "supabase",
      books,
      listings,
    });
  } catch (err) {
    return NextResponse.json({
      source: "local_fallback",
      reason: "exception",
      detail: err instanceof Error ? err.message : "unknown",
      books: [],
      listings: [],
    });
  }
}

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ persisted: false, source: "local_only" });
  }

  try {
    const body = (await req.json()) as Partial<BookCard>;
    if (!body.title?.trim()) {
      return NextResponse.json({ error: "缺少書名" }, { status: 400 });
    }

    const cleanIsbn13 = (body.isbn ?? "").replace(/[^0-9]/g, "");
    const isbn13Value = cleanIsbn13.length === 13 ? cleanIsbn13 : null;

    if (isbn13Value) {
      const { data: existing } = await supabase
        .from("books")
        .select("id, cover_url")
        .eq("isbn_13", isbn13Value)
        .maybeSingle();

      if (existing) {
        if (!existing.cover_url && body.coverUrl) {
          await supabase
            .from("books")
            .update({ cover_url: body.coverUrl })
            .eq("id", existing.id);
        }
        return NextResponse.json({
          persisted: true,
          source: "supabase",
          duplicate: true,
        });
      }
    }

    const { error } = await supabase.from("books").insert({
      title: body.title.trim(),
      authors: body.author
        ? body.author
            .split("/")
            .map((a) => a.trim())
            .filter(Boolean)
        : [],
      isbn_13: isbn13Value,
      publisher: body.publisher?.trim() || "",
      edition: body.edition?.trim() || "第 1 版",
      publish_year: body.publishYear ?? new Date().getFullYear(),
      department_id: body.departmentId ?? "im",
      grade: body.grade ?? "大二",
      course_name: body.courseName?.trim() || "課程教材",
      instructor: body.instructor?.trim() || "",
      course_code: body.catalogCode ?? `CYCU-${(body.departmentId ?? "im").toUpperCase()}-101`,
      cover_url: body.coverUrl ?? null,
      list_price: body.newBookPrice ?? 600,
    });

    if (error) {
      return NextResponse.json({ persisted: false, error: error.message });
    }
    return NextResponse.json({ persisted: true, source: "supabase" });
  } catch {
    return NextResponse.json({ persisted: false }, { status: 500 });
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ persisted: false, source: "local_only" });
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      catalogCode?: string;
      updates?: Partial<BookCard>;
    };
    const updates = body.updates;
    if (!updates) {
      return NextResponse.json({ error: "缺少更新內容" }, { status: 400 });
    }

    const patchPayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (updates.title !== undefined) patchPayload.title = updates.title.trim();
    if (updates.author !== undefined) {
      patchPayload.authors = updates.author
        .split("/")
        .map((a) => a.trim())
        .filter(Boolean);
    }
    if (updates.isbn !== undefined) {
      const cleanIsbn13 = updates.isbn.replace(/[^0-9]/g, "");
      patchPayload.isbn_13 = cleanIsbn13.length === 13 ? cleanIsbn13 : null;
    }
    if (updates.publisher !== undefined) {
      patchPayload.publisher = updates.publisher.trim();
    }
    if (updates.edition !== undefined) {
      patchPayload.edition = updates.edition.trim() || "第 1 版";
    }
    if (updates.publishYear !== undefined) {
      patchPayload.publish_year = updates.publishYear;
    }
    if (updates.departmentId !== undefined) {
      patchPayload.department_id = updates.departmentId;
    }
    if (updates.grade !== undefined) {
      patchPayload.grade = updates.grade;
    }
    if (updates.courseName !== undefined) {
      patchPayload.course_name = updates.courseName.trim();
    }
    if (updates.instructor !== undefined) {
      patchPayload.instructor = updates.instructor.trim();
    }
    if (updates.coverUrl !== undefined) {
      patchPayload.cover_url = updates.coverUrl || null;
    }
    if (updates.newBookPrice !== undefined) {
      patchPayload.list_price = updates.newBookPrice;
    }

    let query = supabase.from("books").update(patchPayload);
    if (body.id && UUID_REGEX.test(body.id)) {
      query = query.eq("id", body.id);
    } else if (body.catalogCode) {
      query = query.eq("course_code", body.catalogCode);
    } else {
      return NextResponse.json({ error: "缺少書籍識別碼" }, { status: 400 });
    }

    const { error } = await query;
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
    const idParam = req.nextUrl.searchParams.get("id")?.trim();
    const codeParam = req.nextUrl.searchParams.get("catalogCode")?.trim();

    let targetId = idParam && UUID_REGEX.test(idParam) ? idParam : null;
    if (!targetId && codeParam) {
      const { data: found } = await supabase
        .from("books")
        .select("id")
        .eq("course_code", codeParam)
        .maybeSingle();
      if (found?.id) {
        targetId = String(found.id);
      }
    }

    if (!targetId) {
      return NextResponse.json({
        persisted: true,
        source: "supabase",
        note: "not_in_remote",
      });
    }

    // 先清除或檢查關聯上架紀錄（若 books 有 ON DELETE CASCADE 則會一併處理）
    const { error } = await supabase.from("books").delete().eq("id", targetId);
    if (error) {
      return NextResponse.json(
        { persisted: false, error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json({ persisted: true, source: "supabase" });
  } catch {
    return NextResponse.json({ persisted: false }, { status: 500 });
  }
}
