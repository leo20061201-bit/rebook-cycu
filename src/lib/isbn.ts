import { INITIAL_COURSES } from "@/data/mockCourses";
import { CourseOption } from "@/types/rebook";

export interface NormalizedIsbn {
  valid: boolean;
  raw: string;
  isbn13: string | null;
  isbn10: string | null;
}

/**
 * 計算 ISBN-13 檢查碼（前 12 碼數字）
 */
function computeIsbn13CheckDigit(twelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

/**
 * 將 ISBN-10 轉換為 ISBN-13
 */
export function isbn10To13(isbn10: string): string | null {
  const clean = isbn10.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (clean.length !== 10) return null;
  const base12 = `978${clean.slice(0, 9)}`;
  if (!/^\d{12}$/.test(base12)) return null;
  return `${base12}${computeIsbn13CheckDigit(base12)}`;
}

/**
 * 正規化 ISBN（移除連字號與空白，支援 10 碼與 13 碼）
 */
export function normalizeIsbn(rawInput: string): NormalizedIsbn {
  const cleaned = rawInput.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (cleaned.length === 13 && /^\d{13}$/.test(cleaned)) {
    const isbn10 =
      cleaned.startsWith("978") ? deriveIsbn10From13(cleaned) : null;
    return {
      valid: true,
      raw: cleaned,
      isbn13: cleaned,
      isbn10,
    };
  }
  if (cleaned.length === 10 && /^\d{9}[\dX]$/.test(cleaned)) {
    return {
      valid: true,
      raw: cleaned,
      isbn13: isbn10To13(cleaned),
      isbn10: cleaned,
    };
  }
  return {
    valid: false,
    raw: cleaned,
    isbn13: null,
    isbn10: null,
  };
}

function deriveIsbn10From13(isbn13: string): string | null {
  if (!isbn13.startsWith("978") || isbn13.length !== 13) return null;
  const body9 = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(body9[i]) * (10 - i);
  }
  const rem = 11 - (sum % 11);
  const check = rem === 10 ? "X" : rem === 11 ? "0" : String(rem);
  return `${body9}${check}`;
}

export const GENERAL_COURSE_OPTION: CourseOption = {
  id: "ge-general",
  collegeId: "general",
  departmentId: "ge",
  departmentName: "通識教育／共同必修／其他",
  departmentShort: "通用教材",
  courseCode: "GE-000",
  courseName: "其他 / 通用教材",
  professor: "各系適用",
  grade: "大一",
  isGeneral: true,
};

/**
 * 取得所有可供選擇的課程清單（對接 /courses 課程資料 + 通用教材選項）
 */
export function getAllCourseOptions(): CourseOption[] {
  const mapped: CourseOption[] = INITIAL_COURSES.filter(
    (c) => c.category !== "選修分類"
  ).map((c) => ({
    id: c.id,
    collegeId: c.collegeId,
    departmentId: c.departmentId,
    departmentName: c.departmentName,
    departmentShort: c.departmentShort,
    courseCode: c.id.toUpperCase(),
    courseName: c.courseName,
    grade: c.grade,
    isGeneral: false,
  }));

  return [...mapped, GENERAL_COURSE_OPTION];
}

const KEYWORD_SYNONYMS: Array<{ bookKeywords: string[]; courseKeywords: string[] }> = [
  { bookKeywords: ["calculus", "微積分"], courseKeywords: ["微積分"] },
  { bookKeywords: ["physics", "普通物理", "物理"], courseKeywords: ["普通物理"] },
  { bookKeywords: ["linear algebra", "線性代數"], courseKeywords: ["線性代數"] },
  { bookKeywords: ["probability", "statistics", "機率", "統計"], courseKeywords: ["機率", "統計"] },
  { bookKeywords: ["circuits", "circuit", "電路"], courseKeywords: ["電路學"] },
  { bookKeywords: ["electronics", "electronic", "電子學"], courseKeywords: ["電子學"] },
  { bookKeywords: ["database", "sql", "資料庫"], courseKeywords: ["資料庫"] },
  { bookKeywords: ["data structure", "資料結構"], courseKeywords: ["資料結構"] },
  { bookKeywords: ["operations research", "作業研究"], courseKeywords: ["作業研究"] },
  { bookKeywords: ["economics", "經濟學"], courseKeywords: ["經濟學", "工程經濟"] },
  { bookKeywords: ["signals", "訊號與系統"], courseKeywords: ["訊號與系統"] },
  { bookKeywords: ["electromagnetics", "電磁學"], courseKeywords: ["電磁學"] },
  { bookKeywords: ["machine learning", "機器學習"], courseKeywords: ["機器學習"] },
  { bookKeywords: ["deep learning", "深度學習"], courseKeywords: ["深度學習"] },
  { bookKeywords: ["english", "英語", "英文"], courseKeywords: ["英語聽講"] },
];

/**
 * 依書名關鍵字與現有 /courses 資料庫進行模糊比對，推薦對應課程
 */
export function matchCoursesByTitle(
  title: string,
  courses: CourseOption[] = getAllCourseOptions(),
  limit = 6
): CourseOption[] {
  const lower = title.toLowerCase();
  if (!lower.trim()) return [];

  const matched = new Map<string, { score: number; course: CourseOption }>();

  for (const course of courses) {
    if (course.isGeneral) continue;
    const cleanCourse = course.courseName
      .replace(/[（(][^)）]*[)）]/g, "")
      .trim()
      .toLowerCase();
    if (cleanCourse.length >= 2 && lower.includes(cleanCourse)) {
      matched.set(course.id, { score: 10, course });
      continue;
    }

    for (const rule of KEYWORD_SYNONYMS) {
      const hitBook = rule.bookKeywords.some((kw) => lower.includes(kw));
      const hitCourse = rule.courseKeywords.some((kw) =>
        course.courseName.toLowerCase().includes(kw)
      );
      if (hitBook && hitCourse) {
        matched.set(course.id, { score: 6, course });
        break;
      }
    }
  }

  return Array.from(matched.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.course);
}

/**
 * 決定中原大學圖書館館藏查詢關鍵字：
 * 1. 優先使用有效 10 或 13 碼純數字 ISBN（排除「無 ISBN」或「自編教材」等非數字字串）
 * 2. 若無有效 ISBN，則使用清理後的書籍主標題
 */
export function getLibrarySearchQuery(book: {
  isbn?: string | null;
  isbn_13?: string | null;
  title: string;
}): string {
  const rawIsbn = (book.isbn_13 ?? book.isbn ?? "").trim();
  if (rawIsbn) {
    const norm = normalizeIsbn(rawIsbn);
    if (norm.valid && (norm.isbn13 || norm.isbn10)) {
      return norm.isbn13 ?? norm.isbn10!;
    }
  }
  return book.title.replace(/\s+/g, " ").trim();
}

/**
 * 取得中原大學張靜愚紀念圖書館查詢網址
 * 支援透過 NEXT_PUBLIC_CYCU_LIB_SEARCH_URL 環境變數配置自訂搜尋樣板（含 {query}）
 */
export function getCycuLibrarySearchUrl(query: string): string {
  const template = process.env.NEXT_PUBLIC_CYCU_LIB_SEARCH_URL?.trim();
  if (template) {
    return template.includes("{query}")
      ? template.replace(/\{query\}/g, encodeURIComponent(query))
      : template;
  }
  return "https://cylis.lib.cycu.edu.tw/";
}
