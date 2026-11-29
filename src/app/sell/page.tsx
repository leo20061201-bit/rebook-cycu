"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Barcode,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  ImagePlus,
  Loader2,
  MapPin,
  Sparkles,
  Upload,
} from "lucide-react";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import {
  bookRecognitionService,
  MOCK_RECOGNITION_PRESETS,
} from "@/lib/services/bookRecognition";
import {
  BookCard,
  BookCondition,
  GradeLevel,
  ListingMode,
  MeetupLocation,
  NotesLevel,
  RecognitionCandidate,
} from "@/types/rebook";

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];
const CONDITIONS: BookCondition[] = ["全新", "近全新", "良好", "普通"];
const NOTES_LEVELS: NotesLevel[] = [
  "無筆記無畫線",
  "少量重點畫線",
  "完整課堂筆記",
  "含考古題／補充講義",
];
const MEETUP_LOCATIONS: MeetupLocation[] = [
  "全人村",
  "教學大樓",
  "活動中心",
  "正門口",
];
const TIME_SLOTS = [
  "10:10 - 12:00",
  "12:10 - 13:00",
  "13:10 - 15:00",
  "15:10 - 17:00",
  "17:15 - 18:30",
  "彈性私訊約時間",
];

function SellPageForm({ prefilledBook }: { prefilledBook?: BookCard }) {
  const { createListingWithBook, pushToast } = useRebook();

  const [inputMode, setInputMode] = useState<"photo" | "isbn">("photo");
  const [isbnInput, setIsbnInput] = useState(
    prefilledBook?.isbn ?? "9789863479123"
  );
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(undefined);
  const [uploadedFileName, setUploadedFileName] = useState<string>("");

  const [isRecognizing, setIsRecognizing] = useState(false);
  const [recognitionStep, setRecognitionStep] = useState<number>(0);
  const [recognitionResult, setRecognitionResult] =
    useState<RecognitionCandidate | null>(null);

  // Editable Book Fields
  const [existingBookId, setExistingBookId] = useState<string | undefined>(
    prefilledBook?.id
  );
  const [title, setTitle] = useState(prefilledBook?.title ?? "");
  const [author, setAuthor] = useState(prefilledBook?.author ?? "");
  const [isbn, setIsbn] = useState(prefilledBook?.isbn ?? "");
  const [publisher, setPublisher] = useState(prefilledBook?.publisher ?? "");
  const [edition, setEdition] = useState(prefilledBook?.edition ?? "第 1 版");
  const [publishYear, setPublishYear] = useState(
    prefilledBook?.publishYear ?? 2024
  );
  const [collegeId, setCollegeId] = useState(
    prefilledBook?.collegeId ?? "business"
  );
  const [departmentId, setDepartmentId] = useState(
    prefilledBook?.departmentId ?? "im"
  );
  const [grade, setGrade] = useState<GradeLevel>(prefilledBook?.grade ?? "大二");
  const [courseName, setCourseName] = useState(prefilledBook?.courseName ?? "");
  const [instructor, setInstructor] = useState(prefilledBook?.instructor ?? "");
  const [newBookPrice, setNewBookPrice] = useState(
    prefilledBook?.newBookPrice ?? 680
  );

  // Seller Listing & Meetup Fields
  const [mode, setMode] = useState<ListingMode>("出售");
  const [price, setPrice] = useState(
    prefilledBook ? Math.round(prefilledBook.newBookPrice * 0.45) : 320
  );
  const [condition, setCondition] = useState<BookCondition>("近全新");
  const [notesLevel, setNotesLevel] = useState<NotesLevel>("少量重點畫線");
  const [bonusMaterials, setBonusMaterials] = useState("");
  const [meetupLocations, setMeetupLocations] = useState<MeetupLocation[]>([
    "全人村",
    "教學大樓",
  ]);
  const [meetupDateRange, setMeetupDateRange] = useState("週一至週五");
  const [meetupTimeSlots, setMeetupTimeSlots] = useState<string[]>([
    "12:10 - 13:00",
    "17:15 - 18:30",
  ]);
  const [note, setNote] = useState("");

  const [publishedInfo, setPublishedInfo] = useState<{
    bookId: string;
    bookTitle: string;
    matchedWishCount: number;
  } | null>(null);

  const applyCandidate = (candidate: RecognitionCandidate) => {
    setRecognitionResult(candidate);
    setExistingBookId(undefined);
    setTitle(candidate.title);
    setAuthor(candidate.author);
    setIsbn(candidate.isbn);
    setPublisher(candidate.publisher);
    setEdition(candidate.edition);
    setPublishYear(candidate.publishYear);
    setCollegeId(candidate.suggestedCollegeId);
    setDepartmentId(candidate.suggestedDepartmentId);
    setGrade(candidate.suggestedGrade);
    setCourseName(candidate.suggestedCourseName);
    setInstructor(candidate.suggestedInstructor);
    setNewBookPrice(candidate.newBookPrice);
    setPrice(Math.round(candidate.newBookPrice * 0.45));
  };

  const runSimulatedRecognition = async (
    task: () => Promise<RecognitionCandidate | null>
  ) => {
    setIsRecognizing(true);
    setRecognitionStep(1);
    await new Promise((r) => setTimeout(r, 420));
    setRecognitionStep(2);
    await new Promise((r) => setTimeout(r, 480));
    setRecognitionStep(3);
    await new Promise((r) => setTimeout(r, 420));
    const result = await task();
    setIsRecognizing(false);
    setRecognitionStep(0);

    if (result) {
      applyCandidate(result);
      pushToast("已完成模擬書目辨識，請確認或調整帶入資料！", "info");
    } else {
      pushToast("請輸入有效的 10 碼或 13 碼 ISBN", "warning");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);

    void runSimulatedRecognition(() =>
      bookRecognitionService.recognizeFromImage(file)
    );
  };

  const handleSamplePhotoRecognize = (sampleIsbn: string, label: string) => {
    setUploadedFileName(`${label}（示範封面樣本）`);
    setPreviewUrl(undefined);
    const fakeFile = new File(["demo"], `${sampleIsbn}.jpg`, {
      type: "image/jpeg",
    });
    void runSimulatedRecognition(() =>
      bookRecognitionService.recognizeFromImage(fakeFile, sampleIsbn)
    );
  };

  const handleIsbnRecognize = (e?: React.FormEvent) => {
    e?.preventDefault();
    void runSimulatedRecognition(() =>
      bookRecognitionService.recognizeFromIsbn(isbnInput)
    );
  };

  const toggleLocation = (loc: MeetupLocation) => {
    setMeetupLocations((prev) =>
      prev.includes(loc)
        ? prev.length > 1
          ? prev.filter((item) => item !== loc)
          : prev
        : [...prev, loc]
    );
  };

  const toggleTimeSlot = (slot: string) => {
    setMeetupTimeSlots((prev) =>
      prev.includes(slot)
        ? prev.length > 1
          ? prev.filter((item) => item !== slot)
          : prev
        : [...prev, slot]
    );
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      pushToast("請先完成書籍辨識或填寫書名與作者", "warning");
      return;
    }

    const res = createListingWithBook({
      existingBookId,
      title: title.trim(),
      author: author.trim(),
      isbn: isbn.trim() || "待補 ISBN",
      publisher: publisher.trim() || "未指定出版社",
      edition: edition.trim() || "第 1 版",
      publishYear: Number(publishYear) || 2024,
      collegeId,
      departmentId,
      grade,
      courseName: courseName.trim() || "課程未分類",
      instructor: instructor.trim() || "待確認教師",
      newBookPrice: Number(newBookPrice) || 600,
      coverUrl: previewUrl,
      mode,
      price: mode === "免費捐贈" ? 0 : Number(price) || 0,
      condition,
      notesLevel,
      bonusMaterials: bonusMaterials.trim() || undefined,
      meetupLocations,
      meetupDateRange: meetupDateRange.trim() || "平日皆可",
      meetupTimeSlots,
      note: note.trim() || undefined,
      isDemoAiRecognized: Boolean(recognitionResult),
    });

    setPublishedInfo({
      bookId: res.book.id,
      bookTitle: res.book.title,
      matchedWishCount: res.matchedWishCount,
    });
  };

  const departmentsForCollege = CYCU_DEPARTMENTS.filter(
    (d) => d.collegeId === collegeId
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="rounded-3xl border border-[#2B7FA3]/15 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B7FA3] px-3 py-1 text-xs font-bold text-white">
            <Sparkles className="h-3.5 w-3.5" />
            AI 智慧拍照辨識上架
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
            模擬辨識示範流程（尚未串接真實 Cloud Vision / Books API）
          </span>
        </div>
        <h1 className="mt-2.5 text-2xl font-black text-slate-900 sm:text-3xl">
          拍張封面或掃描 ISBN，30 秒完成二手書上架
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          系統會先以模擬 OCR 與示範書目庫帶入書名、作者、出版社與對應系所課程，確認後即可上架到書籍圖鑑與交易清單。
        </p>
      </div>

      {/* Published Confirmation Banner */}
      {publishedInfo && (
        <div className="rounded-3xl border border-teal-200 bg-teal-50 p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-extrabold text-teal-900">
                <CheckCircle2 className="h-5 w-5 text-teal-600" />
                「{publishedInfo.bookTitle}」已成功上架至 RE:BOOK！
              </div>
              <p className="text-xs text-teal-800">
                現在已可在首頁系所書籍圖鑑牆與書籍詳細頁看到這筆刊登。
                {publishedInfo.matchedWishCount > 0 &&
                  `（同時自動觸發 ${publishedInfo.matchedWishCount} 筆許願清單媒合提醒！）`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/books/${publishedInfo.bookId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                前往書籍詳細頁查看
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/"
                className="rounded-xl border border-teal-300 bg-white px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
              >
                回圖鑑牆
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Step 1: AI Recognition Method */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-900">
            步驟 1｜選擇書籍辨識方式
          </h2>
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setInputMode("photo")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                inputMode === "photo"
                  ? "bg-[#2B7FA3] text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              <Camera className="h-4 w-4" />
              拍攝／上傳書籍封面
            </button>
            <button
              type="button"
              onClick={() => setInputMode("isbn")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                inputMode === "isbn"
                  ? "bg-[#2B7FA3] text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              <Barcode className="h-4 w-4" />
              輸入 ISBN／模擬掃條碼
            </button>
          </div>
        </div>

        {inputMode === "photo" ? (
          <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#2B7FA3]/35 bg-[#F7FBFC] p-6 text-center transition hover:border-[#2B7FA3] hover:bg-[#E8F5F8]/40">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
                className="hidden"
              />
              {previewUrl ? (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="書籍封面預覽"
                    className="mx-auto h-40 rounded-xl object-contain shadow-sm"
                  />
                  <p className="text-xs font-bold text-[#2B7FA3]">
                    已選擇：{uploadedFileName}（點擊可重新拍攝或更換）
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F5F8] text-[#2B7FA3]">
                    <ImagePlus className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-extrabold text-slate-800">
                    點擊上傳書籍封面照片，或開啟手機相機拍攝
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    支援 JPG / PNG / WebP，上傳後將觸發模擬 OCR 辨識流程
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white">
                    <Upload className="h-3.5 w-3.5" />
                    選擇照片檔案
                  </span>
                </>
              )}
            </label>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-extrabold text-slate-800">
                手邊暫時沒照片？點選下列示範書封立即測試 OCR：
              </p>
              <div className="mt-3 space-y-2">
                {Object.values(MOCK_RECOGNITION_PRESETS).map((preset) => (
                  <button
                    key={preset.isbn}
                    type="button"
                    onClick={() =>
                      handleSamplePhotoRecognize(preset.isbn, preset.title)
                    }
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-[#2B7FA3]/40 hover:bg-[#E8F5F8]/40"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-bold text-slate-800">
                        {preset.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {preset.suggestedCourseName} · ISBN {preset.isbn}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#E8F5F8] px-2 py-1 text-[11px] font-bold text-[#2B7FA3]">
                      模擬辨識
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleIsbnRecognize} className="space-y-3">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={isbnInput}
                onChange={(e) => setIsbnInput(e.target.value)}
                placeholder="輸入 10 或 13 碼 ISBN，例如 9789863479123"
                className="flex-1 rounded-xl border border-slate-200 bg-[#F7FBFC] px-4 py-2.5 font-mono text-sm outline-none focus:border-[#2B7FA3]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#47A1BE]"
              >
                <Barcode className="h-4 w-4" />
                模擬掃描查詢 ISBN
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">快速帶入測試條碼：</span>
              {Object.values(MOCK_RECOGNITION_PRESETS).map((preset) => (
                <button
                  key={preset.isbn}
                  type="button"
                  onClick={() => {
                    setIsbnInput(preset.isbn);
                    void runSimulatedRecognition(() =>
                      bookRecognitionService.recognizeFromIsbn(preset.isbn)
                    );
                  }}
                  className="rounded-lg border border-slate-200 bg-[#F7FBFC] px-2.5 py-1 font-mono text-[11px] font-bold text-[#2B7FA3] hover:bg-[#E8F5F8]"
                >
                  {preset.isbn}
                </button>
              ))}
            </div>
          </form>
        )}

        {/* Loading Progress Animation */}
        {isRecognizing && (
          <div className="mt-4 rounded-2xl border border-[#2B7FA3]/25 bg-[#E8F5F8]/70 p-4">
            <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#2B7FA3]">
              <Loader2 className="h-5 w-5 animate-spin" />
              正在執行模擬 AI 書籍辨識流程...
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {[
                { step: 1, text: "1. 封面影像 / 條碼擷取" },
                { step: 2, text: "2. 模擬 OCR 文字與書目解析" },
                { step: 3, text: "3. 比對中原系所課程資料庫" },
              ].map((s) => (
                <div
                  key={s.step}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    recognitionStep >= s.step
                      ? "bg-[#2B7FA3] text-white"
                      : "bg-white/70 text-slate-400"
                  }`}
                >
                  {s.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OCR Result Preview */}
        {recognitionResult && !isRecognizing && (
          <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-900">
                <FileText className="h-4 w-4 text-teal-700" />
                {recognitionResult.sourceLabel}（模擬信心度{" "}
                {Math.round(recognitionResult.confidence * 100)}%）
              </span>
              <span className="text-[11px] font-semibold text-teal-700">
                以下欄位已自動填入，請於步驟 2 確認或修改
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {recognitionResult.ocrExtractedLines.map((line, i) => (
                <span
                  key={i}
                  className="rounded-md border border-teal-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                >
                  {line}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Step 2 & 3: Confirm Book Info & Meetup Settings */}
      <form
        onSubmit={handlePublish}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            步驟 2｜確認或修改書籍資料與對應課程
          </h2>
          <p className="text-xs text-slate-500">
            若該 ISBN 已存在於圖鑑，系統會自動關聯至該書籍；若為全新教材，將自動建立新書籍加入圖鑑。
          </p>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                書名 *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="請先使用上方辨識，或手動輸入書名"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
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
                placeholder="作者姓名"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                ISBN
              </label>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978..."
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 font-mono text-sm outline-none focus:border-[#2B7FA3]"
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
                placeholder="例：碁峰資訊"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  版次
                </label>
                <input
                  type="text"
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  出版年份
                </label>
                <input
                  type="number"
                  value={publishYear}
                  onChange={(e) => setPublishYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                對應學院
              </label>
              <select
                value={collegeId}
                onChange={(e) => {
                  const nextCollege = e.target.value;
                  setCollegeId(nextCollege);
                  const firstDept = CYCU_DEPARTMENTS.find(
                    (d) => d.collegeId === nextCollege
                  );
                  if (firstDept) setDepartmentId(firstDept.id);
                }}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
              >
                {CYCU_COLLEGES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                對應系所
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
              >
                {departmentsForCollege.map((d) => (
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
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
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
                對應課程名稱
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="例：資料庫管理系統"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                授課教師
              </label>
              <input
                type="text"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                placeholder="例：林家宏 教授"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                新書參考定價（NT$）
              </label>
              <input
                type="number"
                min={0}
                value={newBookPrice}
                onChange={(e) => setNewBookPrice(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>
        </div>

        {/* Step 3: Condition, Price, and CYCU Meetup Settings */}
        <div className="border-t border-slate-100 pt-5">
          <h2 className="text-base font-extrabold text-slate-900">
            步驟 3｜書況、流通方式與中原校內面交設定
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                流通方式
              </label>
              <select
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as ListingMode;
                  setMode(next);
                  if (next === "免費捐贈") setPrice(0);
                }}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-bold text-[#2B7FA3] outline-none focus:border-[#2B7FA3]"
              >
                <option value="出售">二手出售</option>
                <option value="免費捐贈">免費捐贈（傳承下一屆）</option>
                <option value="開放交換">開放交換課本</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                二手售價（NT$）
              </label>
              <input
                type="number"
                min={0}
                disabled={mode === "免費捐贈"}
                value={mode === "免費捐贈" ? 0 : price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-extrabold text-[#2B7FA3] outline-none focus:border-[#2B7FA3] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                書況標籤
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as BookCondition)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
              >
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                筆記與畫線狀況
              </label>
              <select
                value={notesLevel}
                onChange={(e) => setNotesLevel(e.target.value as NotesLevel)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm font-semibold outline-none focus:border-[#2B7FA3]"
              >
                {NOTES_LEVELS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <MapPin className="h-4 w-4 text-[#2B7FA3]" />
                校內可面交地點（可複選）
              </label>
              <div className="grid grid-cols-2 gap-2">
                {MEETUP_LOCATIONS.map((loc) => {
                  const selected = meetupLocations.includes(loc);
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => toggleLocation(loc)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        selected
                          ? "border-[#2B7FA3] bg-[#E8F5F8] text-[#2B7FA3]"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {selected ? "✓ " : ""}中原 {loc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  可面交日期
                </label>
                <input
                  type="text"
                  value={meetupDateRange}
                  onChange={(e) => setMeetupDateRange(e.target.value)}
                  placeholder="例如：週一至週五、週二及週四"
                  className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  可面交時段（可複選）
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_SLOTS.map((slot) => {
                    const active = meetupTimeSlots.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => toggleTimeSlot(slot)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? "border-[#2B7FA3] bg-[#2B7FA3] text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                附贈資料（選填）
              </label>
              <input
                type="text"
                value={bonusMaterials}
                onChange={(e) => setBonusMaterials(e.target.value)}
                placeholder="例：附期中重點筆記、透明書套"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                其他補充說明（選填）
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例：全人村 7-11 前面交最方便"
                className="w-full rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#2B7FA3] px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-[#47A1BE]"
          >
            <CheckCircle2 className="h-4 w-4" />
            確認上架至書籍圖鑑與商品列表
          </button>
        </div>
      </form>

      {/* Architecture & API Integration Blueprint */}
      <section className="rounded-3xl border border-slate-200 bg-slate-50/90 p-5">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
          <Cpu className="h-4 w-4 text-[#2B7FA3]" />
          未來外部 API 與後端串接架構狀態（已於程式碼預留介面）
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            {
              name: bookRecognitionService.visionProvider.providerName,
              desc: "已定義 VisionOcrProvider 介面，未來可替換為 Google Cloud Vision TEXT_DETECTION。",
            },
            {
              name: bookRecognitionService.googleBooksProvider.providerName,
              desc: "已定義 GoogleBooksProvider 介面，未來可依書名或 ISBN 取得官方封面與摘要。",
            },
            {
              name: bookRecognitionService.isbnProvider.providerName,
              desc: "已定義 IsbnLookupProvider 介面，協助比對各版次並整合 Supabase Storage。",
            },
          ].map((item) => (
            <div
              key={item.name}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs"
            >
              <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                尚未連線（示範模式）
              </span>
              <p className="mt-1.5 font-bold text-slate-900">{item.name}</p>
              <p className="mt-1 text-slate-500">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function SellPageContent() {
  const searchParams = useSearchParams();
  const prefillBookId = searchParams.get("bookId");
  const { books } = useRebook();
  const prefilledBook = prefillBookId
    ? books.find((b) => b.id === prefillBookId)
    : undefined;

  return <SellPageForm key={prefilledBook?.id ?? "new"} prefilledBook={prefilledBook} />;
}

export default function SellPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">
          載入 AI 智慧上架介面中...
        </div>
      }
    >
      <SellPageContent />
    </Suspense>
  );
}
