"use client";

import { useEffect, useState } from "react";
import {
  Barcode,
  BookPlus,
  Camera,
  ImagePlus,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import { BookstorePriceCompare } from "@/components/BookstorePriceCompare";
import {
  CoverCandidate,
  CoverPhotoRecognizer,
} from "@/components/CoverPhotoRecognizer";
import { IsbnBarcodeScanner } from "@/components/IsbnBarcodeScanner";
import { compressCoverFileToDataUrl } from "@/lib/imageUtils";
import { validateISBN } from "@/lib/isbn";
import { saveVerifiedBookEntry } from "@/lib/verifiedBookCache";
import type { BookCard, BookLookupResponse, GradeLevel } from "@/types/rebook";

const DRAFT_STORAGE_KEY = "rebook-add-catalog-draft-v1";

export interface PrefillCourseInfo {
  id: string;
  departmentId: string;
  grade: GradeLevel;
  courseName: string;
  instructor?: string;
}

interface AddCatalogBookModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (book: BookCard) => void;
  onUpdated?: (book: BookCard) => void;
  prefillCourse?: PrefillCourseInfo | null;
  editingBook?: BookCard | null;
}

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

export function AddCatalogBookModal({
  open,
  onClose,
  onCreated,
  onUpdated,
  prefillCourse,
  editingBook,
}: AddCatalogBookModalProps) {
  const { addCatalogBook, updateCatalogBook, pushToast } = useRebook();

  const [isbn, setIsbn] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [edition, setEdition] = useState("第 1 版");
  const [publishYear, setPublishYear] = useState<string>(
    String(new Date().getFullYear())
  );
  const [departmentId, setDepartmentId] = useState<string>("im");
  const [grade, setGrade] = useState<GradeLevel>("大二");
  const [courseName, setCourseName] = useState("");
  const [instructor, setInstructor] = useState("");
  const [newBookPrice, setNewBookPrice] = useState<string>("600");
  const [coverUrl, setCoverUrl] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [scanMode, setScanMode] = useState<"input" | "barcode" | "photo">("input");

  // 開啟時自動載入尚未送出的即時草稿，或載入編輯書目／指定課程資訊
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (editingBook) {
        setScanMode("input");
        setIsbn(editingBook.isbn ?? "");
        setTitle(editingBook.title ?? "");
        setAuthor(editingBook.author ?? "");
        setPublisher(editingBook.publisher ?? "");
        setEdition(editingBook.edition ?? "第 1 版");
        setPublishYear(String(editingBook.publishYear ?? new Date().getFullYear()));
        setDepartmentId(editingBook.departmentId ?? "im");
        setGrade(editingBook.grade ?? "大二");
        setCourseName(editingBook.courseName ?? "");
        setInstructor(editingBook.instructor ?? "");
        setNewBookPrice(String(editingBook.newBookPrice ?? 600));
        setCoverUrl(editingBook.coverUrl ?? "");
        return;
      }

      // 每次以「新增模式」開啟時，先清空上一本書的殘留狀態
      setScanMode("input");
      setIsbn("");
      setTitle("");
      setAuthor("");
      setPublisher("");
      setEdition("第 1 版");
      setPublishYear(String(new Date().getFullYear()));
      setDepartmentId(prefillCourse?.departmentId ?? "im");
      setGrade(prefillCourse?.grade ?? "大二");
      setCourseName(prefillCourse?.courseName ?? "");
      setInstructor(prefillCourse?.instructor ?? "");
      setNewBookPrice("600");
      setCoverUrl("");

      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const draft = JSON.parse(raw) as Partial<{
            isbn: string;
            title: string;
            author: string;
            publisher: string;
            edition: string;
            publishYear: number | string;
            departmentId: string;
            grade: GradeLevel;
            courseName: string;
            instructor: string;
            newBookPrice: number | string;
            coverUrl: string;
          }>;
          const sameCourseDraft =
            !prefillCourse ||
            !draft.courseName ||
            draft.courseName === prefillCourse.courseName;
          if (sameCourseDraft) {
            if (draft.isbn) setIsbn(draft.isbn);
            if (draft.title) setTitle(draft.title);
            if (draft.author) setAuthor(draft.author);
            if (draft.publisher) setPublisher(draft.publisher);
            if (draft.edition) setEdition(draft.edition);
            if (draft.publishYear) setPublishYear(String(draft.publishYear));
            if (draft.departmentId && !prefillCourse) {
              setDepartmentId(draft.departmentId);
            }
            if (draft.grade && !prefillCourse) setGrade(draft.grade);
            if (draft.courseName && !prefillCourse) setCourseName(draft.courseName);
            if (draft.instructor) setInstructor(draft.instructor);
            if (draft.newBookPrice) setNewBookPrice(String(draft.newBookPrice));
            if (draft.coverUrl) setCoverUrl(draft.coverUrl);
          }
        }
      } catch {
        // ignore draft read errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, prefillCourse, editingBook]);

  // 任一欄位異動時即時寫入草稿（僅新增模式）
  useEffect(() => {
    if (!open || editingBook) return;
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          isbn,
          title,
          author,
          publisher,
          edition,
          publishYear,
          departmentId,
          grade,
          courseName,
          instructor,
          newBookPrice,
          coverUrl,
        })
      );
    } catch {
      // ignore draft quota errors
    }
  }, [
    open,
    editingBook,
    isbn,
    title,
    author,
    publisher,
    edition,
    publishYear,
    departmentId,
    grade,
    courseName,
    instructor,
    newBookPrice,
    coverUrl,
  ]);

  if (!open) return null;

  const handleLookupIsbn = async (overrideIsbn?: string, fallbackPhoto?: string) => {
    const target = (overrideIsbn ?? isbn).trim();
    const check = validateISBN(target);
    if (!check.valid || !check.isbn13) {
      pushToast("請先輸入有效的 10 碼或 13 碼 ISBN", "warning");
      return;
    }
    setLookingUp(true);
    try {
      const [lookupRes, pricesRes] = await Promise.allSettled([
        fetch(`/api/books/lookup?isbn=${encodeURIComponent(check.isbn13)}`),
        fetch(`/api/book-prices?isbn=${encodeURIComponent(check.isbn13)}`),
      ]);

      const data =
        lookupRes.status === "fulfilled" && lookupRes.value.ok
          ? ((await lookupRes.value.json()) as BookLookupResponse)
          : null;

      const priceData =
        pricesRes.status === "fulfilled" && pricesRes.value.ok
          ? ((await pricesRes.value.json()) as {
              lowestPrice?: number | null;
              summary?: { averagePrice?: number | null } | null;
              googleReference?: { listPriceTwd?: number | null } | null;
              items?: Array<{
                price?: number | null;
                listPrice?: number | null;
                editionMatch?: string;
              }>;
            })
          : null;

      const detectedListPrice =
        priceData?.items?.find(
          (i) => i.listPrice && i.editionMatch !== "possible_mismatch"
        )?.listPrice ??
        priceData?.googleReference?.listPriceTwd ??
        priceData?.summary?.averagePrice ??
        priceData?.lowestPrice ??
        null;

      if (data?.found && data.book) {
        setIsbn(data.book.isbn13 || check.isbn13);
        setTitle(data.book.title);
        setAuthor(data.book.author || "");
        setPublisher(data.book.publisher || "");
        if (data.book.edition) setEdition(data.book.edition);
        if (data.book.publishYear) {
          setPublishYear(String(data.book.publishYear));
        }
        if (detectedListPrice && detectedListPrice >= 50) {
          setNewBookPrice(String(detectedListPrice));
        }
        if (data.book.coverUrl) setCoverUrl(data.book.coverUrl);
        else if (fallbackPhoto) setCoverUrl(fallbackPhoto);
        if (data.matchedCourses.length > 0) {
          const top = data.matchedCourses[0];
          setDepartmentId(top.departmentId);
          setCourseName(top.courseName);
          if (top.professor) setInstructor(top.professor);
        }
        pushToast("已自動帶入書目與參考價格，可微調後儲存！", "success");
      } else {
        setIsbn(check.isbn13);
        if (detectedListPrice && detectedListPrice >= 50) {
          setNewBookPrice(String(detectedListPrice));
        }
        if (fallbackPhoto) setCoverUrl((prev) => prev || fallbackPhoto);
        pushToast("外部資料庫查無此 ISBN，請直接手動填寫書目。", "info");
      }
    } catch {
      pushToast("查書連線逾時，請稍後再試或手動填寫。", "warning");
    } finally {
      setLookingUp(false);
    }
  };

  const handleCandidatePicked = (candidate: CoverCandidate, photoDataUrl: string) => {
    setScanMode("input");
    setTitle(candidate.title);
    if (candidate.author) setAuthor(candidate.author);
    if (candidate.publisher) setPublisher(candidate.publisher);
    if (candidate.edition) setEdition(candidate.edition);
    if (candidate.publishYear) setPublishYear(String(candidate.publishYear));
    if (candidate.isbn13) {
      setIsbn(candidate.isbn13);
      void handleLookupIsbn(candidate.isbn13, candidate.coverUrl || photoDataUrl);
      return;
    }
    if (candidate.coverUrl || photoDataUrl) {
      setCoverUrl(candidate.coverUrl || photoDataUrl);
    }
    pushToast("已依封面辨識結果帶入書目，可微調後儲存！", "success");
  };

  const handleCoverUpload = async (file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressCoverFileToDataUrl(file, 480, 0.72);
      setCoverUrl(compressed);
    } catch {
      pushToast("無法讀取這張圖片，請換一張再試", "warning");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      pushToast("請填寫書名", "warning");
      return;
    }
    if (!author.trim()) {
      pushToast("請填寫作者", "warning");
      return;
    }
    const isbnCheck = isbn.trim() ? validateISBN(isbn.trim()) : null;
    if (isbn.trim() && !isbnCheck?.valid) {
      pushToast("ISBN 校驗碼無效，請確認後再儲存（無 ISBN 可留空）", "warning");
      return;
    }

    const dept =
      CYCU_DEPARTMENTS.find((d) => d.id === departmentId) ?? CYCU_DEPARTMENTS[0];
    const cleanIsbn13 = isbnCheck?.isbn13 ?? "";

    if (cleanIsbn13) {
      saveVerifiedBookEntry({
        isbn13: cleanIsbn13,
        title: title.trim(),
        author: author.trim(),
        publisher: publisher.trim() || "未標註出版社",
        edition: edition.trim() || "第 1 版",
        publishYear: Number(publishYear) || new Date().getFullYear(),
        coverUrl: coverUrl.trim() || undefined,
      });
    }

    if (editingBook) {
      const updated = updateCatalogBook(editingBook.id, {
        title: title.trim(),
        author: author.trim(),
        isbn: cleanIsbn13 || isbn.trim(),
        publisher: publisher.trim(),
        edition: edition.trim() || "第 1 版",
        publishYear: Number(publishYear) || new Date().getFullYear(),
        collegeId: dept.collegeId,
        departmentId: dept.id,
        grade,
        courseName: courseName.trim(),
        instructor: instructor.trim(),
        coverUrl: coverUrl.trim() || undefined,
        newBookPrice: Number(newBookPrice) || 600,
      });
      if (updated) {
        onUpdated?.(updated);
      }
      onClose();
      return;
    }

    const created = addCatalogBook({
      title: title.trim(),
      author: author.trim(),
      isbn: cleanIsbn13 || isbn.trim(),
      publisher: publisher.trim(),
      edition: edition.trim() || "第 1 版",
      publishYear: Number(publishYear) || new Date().getFullYear(),
      collegeId: dept.collegeId,
      departmentId: dept.id,
      grade,
      courseName: courseName.trim(),
      instructor: instructor.trim(),
      courseIds: prefillCourse ? [prefillCourse.id] : undefined,
      coverUrl: coverUrl.trim() || undefined,
      newBookPrice: Number(newBookPrice) || 600,
    });

    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    onCreated?.(created);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[#DCECEF] bg-white p-4 pb-8 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-[#DCECEF] pb-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F5F8] text-[#2B7FA3]">
              <BookPlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#243B4A]">
                {editingBook ? "編輯圖鑑書目" : "新增書籍至圖鑑"}
              </h2>
              <p className="text-xs text-[#5F7785]">
                {editingBook
                  ? "可修改書名、作者、ISBN、授課老師或重新掃描／更換封面照片。"
                  : "輸入 ISBN 可自動帶入書目，或直接手動建立新教材圖鑑卡。"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {prefillCourse && (
            <div className="rounded-2xl border border-[#BFE2EE] bg-[#EDF8FB] px-3.5 py-2.5 text-xs text-[#243B4A]">
              <span className="font-bold text-[#2B7FA3]">課程教材綁定：</span>
              正在為「<span className="font-bold">{prefillCourse.courseName}</span>」
              {prefillCourse.instructor ? `（授課教師：${prefillCourse.instructor}）` : ""}
              新增教材，儲存後將直接顯示於該課程下。
            </div>
          )}
          {/* ISBN 掃描／拍照辨識／手動查詢切換 */}
          <div className="space-y-3 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#243B4A]">
                ISBN 掃描或拍封面辨識（自動帶入書目）
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setScanMode("input")}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    scanMode === "input"
                      ? "bg-[#2B7FA3] text-white"
                      : "border border-[#DCECEF] bg-white text-slate-600 hover:border-[#2B7FA3]"
                  }`}
                >
                  <Search className="h-3 w-3" />
                  輸入 ISBN
                </button>
                <button
                  type="button"
                  onClick={() => setScanMode("barcode")}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    scanMode === "barcode"
                      ? "bg-[#2B7FA3] text-white"
                      : "border border-[#DCECEF] bg-white text-slate-600 hover:border-[#2B7FA3]"
                  }`}
                >
                  <Barcode className="h-3 w-3" />
                  掃描條碼
                </button>
                <button
                  type="button"
                  onClick={() => setScanMode("photo")}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    scanMode === "photo"
                      ? "bg-[#2B7FA3] text-white"
                      : "border border-[#DCECEF] bg-white text-slate-600 hover:border-[#2B7FA3]"
                  }`}
                >
                  <Camera className="h-3 w-3" />
                  拍封面辨識
                </button>
              </div>
            </div>

            {scanMode === "barcode" && (
              <IsbnBarcodeScanner
                onDetected={(code) => {
                  setScanMode("input");
                  setIsbn(code);
                  void handleLookupIsbn(code);
                }}
                onFallbackToManual={() => setScanMode("input")}
                onSkipToForm={() => setScanMode("input")}
              />
            )}

            {scanMode === "photo" && (
              <CoverPhotoRecognizer
                onIsbnFound={(isbn13, photoDataUrl) => {
                  setScanMode("input");
                  setIsbn(isbn13);
                  if (photoDataUrl) setCoverUrl(photoDataUrl);
                  void handleLookupIsbn(isbn13, photoDataUrl);
                }}
                onCandidatePicked={handleCandidatePicked}
                onManualWithPhoto={(photoDataUrl, guessedTitle) => {
                  if (photoDataUrl) setCoverUrl(photoDataUrl);
                  if (guessedTitle && !title) setTitle(guessedTitle);
                  setScanMode("input");
                }}
              />
            )}

            {scanMode === "input" && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleLookupIsbn();
                    }
                  }}
                  placeholder="例：9786269789504（或點上方掃描條碼／拍封面）"
                  className="min-w-0 flex-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={() => void handleLookupIsbn()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1e5bb8] disabled:opacity-60"
                >
                  {lookingUp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  查書自動帶入
                </button>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                書名 *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：工程圖學與AUTOCAD"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                作者 *
              </label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="多人請以 / 分隔"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                出版社
              </label>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="例如：洪雅書坊、碁峰"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                適用系所
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              >
                {CYCU_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                適用年級
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value as GradeLevel)}
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                使用課程名稱
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="例如：工程圖學"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                授課老師
              </label>
              <input
                type="text"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                placeholder="例如：王小明 教授"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:col-span-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  版次
                </label>
                <input
                  type="text"
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  出版年份
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={publishYear}
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/[^0-9]/g, "")
                      .replace(/^0+(?=\d)/, "");
                    setPublishYear(digits.slice(0, 4));
                  }}
                  placeholder="2024"
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  參考新書價
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newBookPrice}
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/[^0-9]/g, "")
                      .replace(/^0+(?=\d)/, "");
                    setNewBookPrice(digits.slice(0, 5));
                  }}
                  placeholder="例如：650"
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                封面圖片網址或上傳照片（選填）
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://... 或點右側上傳圖片"
                  className="min-w-[180px] flex-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs font-bold text-[#2B7FA3] hover:border-[#2B7FA3]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  上傳封面
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          </div>

          {(isbn.trim().length >= 10 || title.trim().length >= 2) && (
            <BookstorePriceCompare
              isbn={isbn}
              title={title}
              edition={edition}
              author={author}
              referenceListPrice={Number(newBookPrice) || undefined}
              onAveragePriceFound={(avg) => {
                if (!newBookPrice || newBookPrice === "600") {
                  setNewBookPrice(String(avg));
                }
              }}
              compact
            />
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#DCECEF] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#DCECEF] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-2 text-xs font-bold text-white hover:bg-[#1e5bb8]"
            >
              <BookPlus className="h-4 w-4" />
              {editingBook ? "儲存修改" : "確認新增至圖鑑"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
