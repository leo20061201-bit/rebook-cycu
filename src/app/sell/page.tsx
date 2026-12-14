"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Barcode,
  BookOpen,
  Camera,
  CheckCircle2,
  Gift,
  GraduationCap,
  ImagePlus,
  Keyboard,
  Loader2,
  MapPin,
  PenLine,
  Search,
  Sparkles,
} from "lucide-react";
import {
  AiConditionSuggestion,
  CoverCandidate,
  CoverPhotoRecognizer,
} from "@/components/CoverPhotoRecognizer";
import { BookstorePriceCompare } from "@/components/BookstorePriceCompare";
import { CourseMultiSelector } from "@/components/CourseMultiSelector";
import { IsbnBarcodeScanner } from "@/components/IsbnBarcodeScanner";
import { useRebook } from "@/context/RebookContext";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import {
  getAllCourseOptions,
  matchCoursesByTitle,
  normalizeIsbn,
  validateISBN,
} from "@/lib/isbn";
import { verifyBookConsistency, VisionSignals } from "@/lib/bookVerification";
import { compressCoverFileToDataUrl } from "@/lib/imageUtils";
import { saveVerifiedBookEntry } from "@/lib/verifiedBookCache";
import {
  BookCard,
  BookCondition,
  BookLookupResponse,
  CourseOption,
  GradeLevel,
  ListingMode,
  MeetupLocation,
  NotesLevel,
} from "@/types/rebook";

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

const STEPS = [
  { num: 1, label: "掃描 ISBN" },
  { num: 2, label: "書目與課程" },
  { num: 3, label: "書況與定價" },
  { num: 4, label: "完成上架" },
] as const;

function SellPageWizard({
  prefilledBook,
  prefilledCourseId,
  initialMode,
}: {
  prefilledBook?: BookCard;
  prefilledCourseId?: string;
  initialMode?: ListingMode;
}) {
  const { books, createListingWithBook, pushToast } = useRebook();
  const allCourses = useMemo(() => getAllCourseOptions(), []);

  const initialCourse = useMemo(
    () =>
      prefilledCourseId
        ? allCourses.find((c) => c.id === prefilledCourseId)
        : undefined,
    [allCourses, prefilledCourseId]
  );

  // Step 1 ~ 4
  const [step, setStep] = useState<1 | 2 | 3 | 4>(prefilledBook ? 2 : 1);
  const [scanTab, setScanTab] = useState<"camera" | "photo" | "manual">("camera");
  const [isbnQuery, setIsbnQuery] = useState(prefilledBook?.isbn ?? "");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupSource, setLookupSource] = useState<
    BookLookupResponse["source"] | "gemini_ai" | "verified_cache" | null
  >(prefilledBook ? "catalog_db" : null);
  const [lookupMessage, setLookupMessage] = useState<string>("");

  // Step 2: 書目主檔（皆可手動微調）
  const [existingBookId, setExistingBookId] = useState<string | undefined>(
    prefilledBook?.id
  );
  const [title, setTitle] = useState(prefilledBook?.title ?? "");
  const [author, setAuthor] = useState(prefilledBook?.author ?? "");
  const [isbn, setIsbn] = useState(prefilledBook?.isbn ?? "");
  const [publisher, setPublisher] = useState(prefilledBook?.publisher ?? "");
  const [edition, setEdition] = useState(prefilledBook?.edition ?? "第 1 版");
  const [publishYear, setPublishYear] = useState<number>(
    prefilledBook?.publishYear ?? new Date().getFullYear()
  );
  const [coverUrl, setCoverUrl] = useState<string | undefined>(
    prefilledBook?.coverUrl
  );
  const [newBookPrice, setNewBookPrice] = useState<number>(
    prefilledBook?.newBookPrice ?? 680
  );
  const [marketLowestPrice, setMarketLowestPrice] = useState<number | null>(null);
  const [marketLowestStore, setMarketLowestStore] = useState<string | null>(null);
  const [marketAveragePrice, setMarketAveragePrice] = useState<number | null>(null);
  const [priceManuallyEdited, setPriceManuallyEdited] = useState(false);

  // Step 2: 系所與多課程歸類
  const [departmentId, setDepartmentId] = useState<string>(
    prefilledBook?.departmentId ?? initialCourse?.departmentId ?? "im"
  );
  const [grade, setGrade] = useState<GradeLevel>(
    prefilledBook?.grade ?? initialCourse?.grade ?? "大二"
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(
    prefilledBook?.courseIds?.length
      ? prefilledBook.courseIds
      : initialCourse
        ? [initialCourse.id]
        : []
  );
  const [recommendedCourses, setRecommendedCourses] = useState<
    BookLookupResponse["matchedCourses"]
  >([]);
  const [courseName, setCourseName] = useState(
    prefilledBook?.courseName ?? initialCourse?.courseName ?? ""
  );
  const [instructor, setInstructor] = useState(
    prefilledBook?.instructor ?? initialCourse?.professor ?? ""
  );

  // Step 3: 個別上架資訊（Listing）
  const [mode, setMode] = useState<ListingMode>(initialMode ?? "出售");
  const [price, setPrice] = useState<number>(
    initialMode === "免費捐贈"
      ? 0
      : prefilledBook
        ? Math.round(prefilledBook.newBookPrice * 0.45)
        : 320
  );
  const [condition, setCondition] = useState<BookCondition>("近全新");
  const [notesLevel, setNotesLevel] = useState<NotesLevel>("少量重點畫線");
  const [bonusMaterials, setBonusMaterials] = useState("");
  const [listingPhotos, setListingPhotos] = useState<string[]>([]);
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
  const [aiConditionInfo, setAiConditionInfo] =
    useState<AiConditionSuggestion | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 4: 上架完成資訊
  const [publishedInfo, setPublishedInfo] = useState<{
    bookId: string;
    bookTitle: string;
    matchedWishCount: number;
    courseCount: number;
  } | null>(null);

  const SELL_DRAFT_STORAGE_KEY = "rebook-sell-draft-v1";

  // 載入「我要上架」即時暫存草稿（無指定預填書目／課程時）
  useEffect(() => {
    if (prefilledBook || initialCourse) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(SELL_DRAFT_STORAGE_KEY);
        if (!raw) return;
        const draft = JSON.parse(raw) as Partial<{
          title: string;
          author: string;
          isbn: string;
          publisher: string;
          edition: string;
          publishYear: number;
          coverUrl: string;
          newBookPrice: number;
          departmentId: string;
          grade: GradeLevel;
          courseName: string;
          instructor: string;
          mode: ListingMode;
          price: number;
          condition: BookCondition;
          notesLevel: NotesLevel;
          note: string;
        }>;
        if (draft.title) setTitle(draft.title);
        if (draft.author) setAuthor(draft.author);
        if (draft.isbn) setIsbn(draft.isbn);
        if (draft.publisher) setPublisher(draft.publisher);
        if (draft.edition) setEdition(draft.edition);
        if (draft.publishYear) setPublishYear(draft.publishYear);
        if (draft.coverUrl) setCoverUrl(draft.coverUrl);
        if (draft.newBookPrice) setNewBookPrice(draft.newBookPrice);
        if (draft.departmentId) setDepartmentId(draft.departmentId);
        if (draft.grade) setGrade(draft.grade);
        if (draft.courseName) setCourseName(draft.courseName);
        if (draft.instructor) setInstructor(draft.instructor);
        if (draft.mode) setMode(draft.mode);
        if (typeof draft.price === "number") setPrice(draft.price);
        if (draft.condition) setCondition(draft.condition);
        if (draft.notesLevel) setNotesLevel(draft.notesLevel);
        if (draft.note) setNote(draft.note);
      } catch {
        // ignore draft read errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [prefilledBook, initialCourse]);

  // 任一欄位異動時即時暫存草稿（避免重新整理遺失）
  useEffect(() => {
    if (step === 4) return;
    if (!title && !isbn && !author && !courseName) return;
    try {
      window.localStorage.setItem(
        SELL_DRAFT_STORAGE_KEY,
        JSON.stringify({
          title,
          author,
          isbn,
          publisher,
          edition,
          publishYear,
          coverUrl: coverUrl?.startsWith("data:") ? undefined : coverUrl,
          newBookPrice,
          departmentId,
          grade,
          courseName,
          instructor,
          mode,
          price,
          condition,
          notesLevel,
          note,
        })
      );
    } catch {
      // ignore draft quota errors
    }
  }, [
    step,
    title,
    author,
    isbn,
    publisher,
    edition,
    publishYear,
    coverUrl,
    newBookPrice,
    departmentId,
    grade,
    courseName,
    instructor,
    mode,
    price,
    condition,
    notesLevel,
    note,
  ]);

  // 若尚無推薦課程，依目前書名動態做關鍵字推薦（衍生值，不寫回 state）
  const effectiveRecommendedCourses = useMemo<
    BookLookupResponse["matchedCourses"]
  >(() => {
    if (recommendedCourses.length > 0 || !title.trim()) return recommendedCourses;
    return matchCoursesByTitle(title, allCourses, 4).map((c) => ({
      ...c,
      usageCount: 0,
      matchReason: "keyword_match" as const,
    }));
  }, [title, allCourses, recommendedCourses]);

  /** 若 ISBN 查無資料，套用封面辨識得到的候選書目／照片作為備援 */
  const applyFallbackBook = (
    fallback: { candidate?: CoverCandidate; photo?: string } | undefined
  ) => {
    if (!fallback) return false;
    if (fallback.candidate) {
      setTitle(fallback.candidate.title);
      setAuthor(fallback.candidate.author);
      setPublisher(fallback.candidate.publisher);
      if (fallback.candidate.edition) setEdition(fallback.candidate.edition);
      setPublishYear(fallback.candidate.publishYear);
    }
    const cover = fallback.candidate?.coverUrl || fallback.photo;
    if (cover) setCoverUrl(cover);
    return Boolean(fallback.candidate);
  };

  const handleLowestPriceFound = (lowest: number, storeName: string) => {
    setMarketLowestPrice(lowest);
    setMarketLowestStore(storeName);
    setNewBookPrice(lowest);
    if (!priceManuallyEdited) {
      const ratio =
        condition === "全新"
          ? 0.75
          : condition === "近全新"
            ? 0.6
            : condition === "良好"
              ? 0.5
              : 0.4;
      setPrice(Math.round(lowest * ratio));
    }
  };

  const handleAveragePriceFound = (avgPrice: number) => {
    setMarketAveragePrice(avgPrice);
  };

  const applyConditionSuggestion = (suggestion?: AiConditionSuggestion) => {
    if (!suggestion) return;
    setCondition(suggestion.condition);
    if (suggestion.notesLevel) setNotesLevel(suggestion.notesLevel);
    if (suggestion.conditionNotes) {
      setNote((prev) => prev || suggestion.conditionNotes || "");
    }
    setAiConditionInfo(suggestion);
  };

  const [coverRecognizedTitle, setCoverRecognizedTitle] = useState<string>("");
  const [visionSignals, setVisionSignals] = useState<VisionSignals | null>(null);
  const [bookVerified, setBookVerified] = useState(false);
  const [mismatchWarning, setMismatchWarning] = useState<string | null>(null);
  const [isLookingUpTitle, setIsLookingUpTitle] = useState(false);

  const handleMarkAsVerified = () => {
    if (!title.trim()) {
      pushToast("請先填寫書名再標記為已核對", "warning");
      return;
    }
    const isbnCheck = isbn.trim() ? validateISBN(isbn.trim()) : null;
    if (isbn.trim() && !isbnCheck?.valid) {
      pushToast("ISBN 校驗碼無效，請確認 10 或 13 碼數字是否正確（無 ISBN 可留空）", "warning");
      return;
    }
    if (isbnCheck?.valid && isbnCheck.isbn13) {
      saveVerifiedBookEntry({
        isbn13: isbnCheck.isbn13,
        title: title.trim(),
        author: author.trim(),
        publisher: publisher.trim(),
        edition: edition.trim() || "第 1 版",
        publishYear: Number(publishYear) || new Date().getFullYear(),
        series: visionSignals?.series ?? undefined,
        levelOrVolume: visionSignals?.levelOrVolume ?? undefined,
        skillFocus: visionSignals?.skillFocus ?? undefined,
        coverUrl,
      });
    }
    setBookVerified(true);
    setMismatchWarning(null);
    pushToast("已使用此書目並標記為已核對（已存入可複用快取）", "success");
  };

  const checkTitleMismatch = (a: string, b: string) => {
    const cleanA = a.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
    const cleanB = b.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
    if (!cleanA || !cleanB) return false;
    if (cleanA.includes(cleanB) || cleanB.includes(cleanA)) return false;
    const wordsA = new Set(cleanA.split(/\s+/).filter((w) => w.length >= 2));
    const wordsB = new Set(cleanB.split(/\s+/).filter((w) => w.length >= 2));
    if (wordsA.size === 0 || wordsB.size === 0) return false;
    let overlap = 0;
    wordsA.forEach((w) => {
      if (wordsB.has(w)) overlap += 1;
    });
    return overlap / Math.min(wordsA.size, wordsB.size) < 0.4;
  };

  const handleTitleLookup = async (
    targetTitle: string,
    fallbackCandidate?: CoverCandidate,
    fallbackPhoto?: string
  ) => {
    const cleanTitle = targetTitle.trim();
    if (cleanTitle.length < 2) {
      pushToast("請先輸入至少 2 個字的書名再查詢", "warning");
      return;
    }
    setIsLookingUpTitle(true);
    try {
      const res = await fetch(
        `/api/books/lookup?title=${encodeURIComponent(cleanTitle)}`
      );
      const data = (await res.json()) as BookLookupResponse;
      if (data.found && data.book) {
        const baseTitle = fallbackCandidate?.title || title.trim();
        const activeSignals: VisionSignals = visionSignals ?? {
          title: baseTitle,
          publisher: fallbackCandidate?.publisher || publisher,
          edition: fallbackCandidate?.edition || edition,
          series: fallbackCandidate?.series,
          levelOrVolume: fallbackCandidate?.levelOrVolume,
          skillFocus: fallbackCandidate?.skillFocus,
        };
        const consistency = baseTitle
          ? verifyBookConsistency(activeSignals, data.book)
          : null;
        if (
          consistency?.hasConflict ||
          (baseTitle && checkTitleMismatch(baseTitle, data.book.title))
        ) {
          const reason =
            consistency?.conflictReasons.join("；") ||
            `外部資料庫回傳「${data.book.title}」與目前書名「${baseTitle}」明顯不同`;
          setMismatchWarning(
            `${reason}。系統已保留原書名，請核對封面照片與 ISBN 是否為同一本書！`
          );
          if (!fallbackCandidate) {
            pushToast("辨識結果需核對：查詢書目與目前書名不一致", "warning");
          }
          return;
        }
        setMismatchWarning(null);
        if (data.existingBookId) setExistingBookId(data.existingBookId);
        if (!title.trim() || !fallbackCandidate) setTitle(data.book.title);
        if (data.book.author && (!author.trim() || !fallbackCandidate?.author)) {
          setAuthor(data.book.author);
        }
        if (data.book.publisher && (!publisher.trim() || !fallbackCandidate?.publisher)) {
          setPublisher(data.book.publisher);
        }
        if (data.book.isbn13) {
          setIsbn(data.book.isbn13);
        }
        if (data.book.publishYear) {
          setPublishYear(data.book.publishYear);
        }
        if (data.book.coverUrl && !fallbackPhoto) {
          setCoverUrl(data.book.coverUrl);
        }
        if (data.matchedCourses.length > 0) {
          setRecommendedCourses(data.matchedCourses);
        }
        setLookupSource(data.source);
        setLookupMessage(
          data.book.isbn13
            ? `已透過書名自動補全 ISBN-13（${data.book.isbn13}）與書目資訊！`
            : "已帶入外部書目資訊，請確認欄位是否正確。"
        );
        pushToast(
          data.book.isbn13 ? `已自動補全 ISBN：${data.book.isbn13}` : "已查到外部書目資訊",
          "success"
        );
      } else if (!fallbackCandidate) {
        pushToast("查無相符外部書目，可手動補齊或留空 ISBN", "info");
      }
    } catch {
      if (!fallbackCandidate) {
        pushToast("書名查詢逾時，請稍後再試", "warning");
      }
    } finally {
      setIsLookingUpTitle(false);
    }
  };

  const handleCandidatePicked = async (candidate: CoverCandidate, photo: string) => {
    applyConditionSuggestion(candidate.conditionSuggestion);
    setCoverRecognizedTitle(candidate.title);
    if (candidate.visionSignals) setVisionSignals(candidate.visionSignals);
    setBookVerified(candidate.source === "verified_cache");

    if (candidate.consistency?.hasConflict) {
      setMismatchWarning(
        `辨識結果需核對：${candidate.consistency.conflictReasons.join("；")}`
      );
      setExistingBookId(undefined);
      setIsbn(candidate.isbn13 ?? "");
      applyFallbackBook({ candidate, photo });
      setLookupSource(candidate.source);
      setLookupMessage("此候選書目與封面特徵有衝突，請確認或手動修正欄位後再繼續。");
      setStep(2);
      return;
    }

    setMismatchWarning(null);
    if (candidate.isbn13) {
      // 有 ISBN：走瀑布流查詢以帶出圖鑑紀錄與中原課程歸類
      void handleIsbnLookup(candidate.isbn13, { candidate, photo });
      return;
    }
    setExistingBookId(undefined);
    setIsbn("");
    applyFallbackBook({ candidate, photo });
    setRecommendedCourses([]);
    setLookupSource(candidate.source);
    setLookupMessage("已依封面辨識結果帶入書目，正在嘗試依書名自動補全 ISBN...");
    setStep(2);
    void handleTitleLookup(candidate.title, candidate, photo);
  };

  const handleManualWithPhoto = (
    photo: string,
    guessedTitle: string,
    suggestion?: AiConditionSuggestion
  ) => {
    applyConditionSuggestion(suggestion);
    setExistingBookId(undefined);
    if (photo) setCoverUrl(photo);
    if (guessedTitle && !title) setTitle(guessedTitle);
    setLookupSource("not_found");
    setLookupMessage("已將照片設為封面，請手動補齊書目資訊。");
    setStep(2);
  };

  const handleIsbnLookup = async (
    rawIsbnInput: string,
    fallback?: { candidate?: CoverCandidate; photo?: string }
  ) => {
    const norm = normalizeIsbn(rawIsbnInput);
    if (!norm.valid || !norm.isbn13) {
      pushToast("請輸入有效的 10 碼或 13 碼 ISBN", "warning");
      return;
    }

    const cleanIsbn13 = norm.isbn13;
    setIsbnQuery(cleanIsbn13);
    setIsLookingUp(true);
    setLookupMessage("");

    try {
      // 先比對前端 RebookContext（含剛才本地新增的書籍）
      const localFound = books.find((b) => {
        const clean = b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase();
        return clean === cleanIsbn13 || (norm.isbn10 && clean === norm.isbn10);
      });

      const res = await fetch(
        `/api/books/lookup?isbn=${encodeURIComponent(cleanIsbn13)}`
      );
      const data = (await res.json()) as BookLookupResponse;

      if (localFound && (!data.found || data.source !== "catalog_db")) {
        const linked = allCourses.filter((c) =>
          localFound.courseIds?.includes(c.id)
        );
        setExistingBookId(localFound.id);
        setTitle(localFound.title);
        setAuthor(localFound.author);
        setIsbn(cleanIsbn13);
        setPublisher(localFound.publisher);
        setEdition(localFound.edition);
        setPublishYear(localFound.publishYear);
        setCoverUrl(localFound.coverUrl || fallback?.candidate?.coverUrl || fallback?.photo);
        setDepartmentId(localFound.departmentId);
        setGrade(localFound.grade);
        setCourseName(localFound.courseName);
        setInstructor(localFound.instructor);
        setNewBookPrice(localFound.newBookPrice);
        setPrice(Math.round(localFound.newBookPrice * 0.45));
        if (linked.length > 0) {
          setSelectedCourseIds(linked.map((c) => c.id));
          setRecommendedCourses(
            linked.map((c) => ({
              ...c,
              usageCount: 1,
              matchReason: "catalog_history",
            }))
          );
        }
        setLookupSource("catalog_db");
        setLookupMessage("已從本站書本圖鑑自動帶入書目與先前歸類課程！");
        pushToast("已命中本站書本圖鑑，自動帶入完整書目！", "success");
        setStep(2);
        return;
      }

      if (data.found && data.book) {
        setExistingBookId(data.existingBookId);
        setTitle(data.book.title);
        setAuthor(data.book.author);
        setIsbn(data.book.isbn13 || cleanIsbn13);
        setPublisher(data.book.publisher);
        setEdition(data.book.edition || "第 1 版");
        setPublishYear(data.book.publishYear || new Date().getFullYear());
        setCoverUrl(data.book.coverUrl || fallback?.candidate?.coverUrl || fallback?.photo);
        setLookupSource(data.source);

        if (data.matchedCourses.length > 0) {
          setRecommendedCourses(data.matchedCourses);
          // 若為圖鑑歷史紀錄，自動預選高熱度課程；否則也依最相近課程預填系所與課程名稱
          const historyCourses = data.matchedCourses.filter(
            (c) => c.matchReason === "catalog_history"
          );
          if (historyCourses.length > 0 && !prefilledCourseId) {
            setSelectedCourseIds(historyCourses.map((c) => c.id));
            setDepartmentId(historyCourses[0].departmentId);
            setCourseName(historyCourses[0].courseName);
            if (historyCourses[0].professor) {
              setInstructor(historyCourses[0].professor);
            }
          } else if (!prefilledCourseId) {
            const topCourse = data.matchedCourses[0];
            setSelectedCourseIds([topCourse.id]);
            setDepartmentId(topCourse.departmentId);
            setCourseName(topCourse.courseName);
            if (topCourse.professor) {
              setInstructor(topCourse.professor);
            }
          }
        } else {
          setRecommendedCourses([]);
        }

        const sourceText =
          data.source === "catalog_db"
            ? "已命中本站書本圖鑑，並帶出中原常用課程！"
            : data.source === "google_books"
              ? "已透過 Google Books 自動帶入書目，請確認或微調欄位！"
              : data.source === "open_library"
                ? "已透過 Open Library 備援帶入書目，請確認或微調欄位！"
                : data.source === "tw_bookstore"
                  ? "已透過台灣書店書目庫自動帶入書目，請確認或微調欄位！"
                  : "已透過 Google 搜尋聯網核對帶入書目，請確認或微調欄位！";
        setLookupMessage(sourceText);
        pushToast(sourceText, "success");
      } else {
        setExistingBookId(undefined);
        setIsbn(cleanIsbn13);
        const usedCandidate = applyFallbackBook(fallback);
        setLookupSource(usedCandidate ? fallback!.candidate!.source : "not_found");
        setLookupMessage(
          usedCandidate
            ? "已依封面辨識結果帶入書目，請確認或微調欄位！"
            : data.message ||
                "國內外資料庫皆查無此 ISBN，已保留條碼編號，請手動補齊書目資訊。"
        );
        pushToast(
          usedCandidate ? "已帶入封面辨識書目" : "查無外部資料，已保留 ISBN 請手動補齊",
          "info"
        );
      }

      setStep(2);
    } catch {
      setIsbn(cleanIsbn13);
      applyFallbackBook(fallback);
      setLookupSource("not_found");
      setLookupMessage("查詢外部書目服務逾時，已保留 ISBN，請直接手動填寫。");
      pushToast("查詢連線異常，請直接手動補齊書目", "warning");
      setStep(2);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 3);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setListingPhotos((prev) => [...prev, reader.result as string].slice(0, 3));
        }
      };
      reader.readAsDataURL(file);
    }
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

  const goToStep3 = () => {
    if (!title.trim() || !author.trim()) {
      pushToast("請填寫書名與作者後再繼續", "warning");
      return;
    }
    setStep(3);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      pushToast("書名與作者不可為空", "warning");
      return;
    }

    setIsSubmitting(true);
    try {
      const primaryCourse: CourseOption | undefined = allCourses.find((c) =>
        selectedCourseIds.includes(c.id)
      );
      const resolvedDeptId =
        primaryCourse && !primaryCourse.isGeneral
          ? primaryCourse.departmentId
          : departmentId === "all" || departmentId === "ge"
            ? "im"
            : departmentId;
      const resolvedDept = CYCU_DEPARTMENTS.find((d) => d.id === resolvedDeptId);
      const resolvedCollegeId = resolvedDept?.collegeId ?? "business";
      const resolvedCourseName =
        courseName.trim() || primaryCourse?.courseName || "通用教材／未指定課程";
      const resolvedGrade = primaryCourse?.grade ?? grade;

      // 1. 呼叫後端上架 API（寫入 Supabase books 與 listings）
      const apiRes = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          author: author.trim(),
          publisher: publisher.trim(),
          edition: edition.trim(),
          publishYear: Number(publishYear) || new Date().getFullYear(),
          isbn: isbn.trim(),
          coverUrl: coverUrl || listingPhotos[0],
          departmentId: resolvedDeptId,
          grade: resolvedGrade,
          courseName: resolvedCourseName,
          instructor: instructor.trim() || "待確認教師",
          newBookPrice: Number(newBookPrice) || 600,
          courseIds: selectedCourseIds,
          price: mode === "免費捐贈" ? 0 : Number(price) || 0,
          mode,
          condition,
          notesLevel,
          description: note.trim(),
          images: listingPhotos,
          meetupLocations,
          meetupLocation: meetupLocations.join("、"),
          meetupTimeSlots,
        }),
      }).catch(() => null);

      if (apiRes) {
        const apiData = (await apiRes.json().catch(() => null)) as {
          error?: string;
          persistedToSupabase?: boolean;
          bookPersisted?: boolean;
        } | null;
        if (!apiRes.ok || (apiData?.error && !apiData?.bookPersisted)) {
          pushToast(
            `雲端存檔提醒：${apiData?.error ?? "連線異常"}（已先保存於本機）`,
            "warning"
          );
        }
      }

      // 2. 同步更新本地 RebookContext（確保圖鑑與 /courses 即時呈現）
      const res = createListingWithBook({
        existingBookId,
        title: title.trim(),
        author: author.trim(),
        isbn: isbn.trim(),
        publisher: publisher.trim() || "未指定出版社",
        edition: edition.trim() || "第 1 版",
        publishYear: Number(publishYear) || new Date().getFullYear(),
        collegeId: resolvedCollegeId,
        departmentId: resolvedDeptId,
        grade: resolvedGrade,
        courseName: resolvedCourseName,
        courseIds: selectedCourseIds,
        instructor: instructor.trim() || "待確認教師",
        newBookPrice: Number(newBookPrice) || 600,
        coverUrl: coverUrl || listingPhotos[0],
        images: listingPhotos,
        mode,
        price: mode === "免費捐贈" ? 0 : Number(price) || 0,
        condition,
        notesLevel,
        bonusMaterials: bonusMaterials.trim() || undefined,
        meetupLocations,
        meetupDateRange: meetupDateRange.trim() || "平日皆可",
        meetupTimeSlots,
        note: note.trim() || undefined,
        isDemoAiRecognized: lookupSource !== null && lookupSource !== "not_found",
      });

      try {
        window.localStorage.removeItem(SELL_DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }

      setPublishedInfo({
        bookId: res.book.id,
        bookTitle: res.book.title,
        matchedWishCount: res.matchedWishCount,
        courseCount: selectedCourseIds.length,
      });
      setStep(4);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForNextBook = () => {
    try {
      window.localStorage.removeItem(SELL_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setStep(1);
    setScanTab("camera");
    setIsbnQuery("");
    setExistingBookId(undefined);
    setTitle("");
    setAuthor("");
    setIsbn("");
    setPublisher("");
    setEdition("第 1 版");
    setPublishYear(new Date().getFullYear());
    setCoverUrl(undefined);
    setSelectedCourseIds([]);
    setRecommendedCourses([]);
    setCourseName("");
    setInstructor("");
    setListingPhotos([]);
    setNote("");
    setLookupSource(null);
    setLookupMessage("");
    setPublishedInfo(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-5 pb-24 sm:px-6 sm:py-8 md:pb-12">
      {/* Top Banner + 4-Step Progress Bar */}
      <div className="rounded-3xl border border-[#2B7FA3]/15 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B7FA3] px-3 py-1 text-xs font-bold text-white">
            <Barcode className="h-3.5 w-3.5" />
            手機掃碼智慧上架
          </span>
          <span className="text-xs font-semibold text-slate-500">
            步驟 {step} / 4
          </span>
        </div>

        <h1 className="mt-2.5 text-xl font-black text-slate-900 sm:text-2xl">
          掃描書背條碼，自動歸檔中原課程與圖鑑
        </h1>

        {/* 進度條 */}
        <div className="mt-4 grid grid-cols-4 gap-1.5 sm:gap-3">
          {STEPS.map((s) => {
            const isCurrent = step === s.num;
            const isCompleted = step > s.num;
            const canJump = s.num < step && step < 4;
            return (
              <button
                key={s.num}
                type="button"
                disabled={!canJump}
                onClick={() => canJump && setStep(s.num as 1 | 2 | 3)}
                className={`flex flex-col items-center gap-1 rounded-2xl border p-2 text-center transition sm:flex-row sm:justify-center sm:gap-2 sm:py-2.5 ${
                  isCurrent
                    ? "border-[#2B7FA3] bg-[#E8F5F8] text-[#1e5bb8]"
                    : isCompleted
                      ? "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                      : "border-slate-200 bg-slate-50 text-slate-400"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    isCurrent
                      ? "bg-[#2B7FA3] text-white"
                      : isCompleted
                        ? "bg-teal-600 text-white"
                        : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isCompleted ? "✓" : s.num}
                </span>
                <span className="text-[11px] font-bold leading-tight sm:text-xs">
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ════════════════════════════════════════════
          STEP 1: 手機掃描 ISBN / 手動輸入 ISBN
      ════════════════════════════════════════════ */}
      {step === 1 && (
        <div className="rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => setScanTab("camera")}
              className={`inline-flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs ${
                scanTab === "camera"
                  ? "bg-[#2B7FA3] text-white shadow-xs"
                  : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-700"
              }`}
            >
              <Barcode className="h-4 w-4" />
              掃描 ISBN 條碼
            </button>
            <button
              type="button"
              onClick={() => setScanTab("photo")}
              className={`inline-flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs ${
                scanTab === "photo"
                  ? "bg-[#2B7FA3] text-white shadow-xs"
                  : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-700"
              }`}
            >
              <Camera className="h-4 w-4" />
              拍封面／傳照片
            </button>
            <button
              type="button"
              onClick={() => setScanTab("manual")}
              className={`inline-flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs ${
                scanTab === "manual"
                  ? "bg-[#2B7FA3] text-white shadow-xs"
                  : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-700"
              }`}
            >
              <Keyboard className="h-4 w-4" />
              手動輸入 ISBN
            </button>
          </div>

          {isLookingUp ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] py-14 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-[#2B7FA3]" />
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  正在查詢書目與中原課程關聯...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  依序比對：本站書本圖鑑 ➔ Google Books ➔ Open Library
                </p>
              </div>
            </div>
          ) : scanTab === "photo" ? (
            <CoverPhotoRecognizer
              onIsbnFound={(code, photo, suggestion) => {
                applyConditionSuggestion(suggestion);
                void handleIsbnLookup(code, { photo });
              }}
              onCandidatePicked={handleCandidatePicked}
              onManualWithPhoto={handleManualWithPhoto}
            />
          ) : scanTab === "camera" ? (
            <IsbnBarcodeScanner
              onDetected={(code) => void handleIsbnLookup(code)}
              onFallbackToManual={() => setScanTab("manual")}
              onSkipToForm={() => {
                setLookupSource(null);
                setStep(2);
              }}
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleIsbnLookup(isbnQuery);
              }}
              className="space-y-4 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4 sm:p-5"
            >
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  輸入書本背面的 10 碼或 13 碼 ISBN（支援含連字號或空白）
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={isbnQuery}
                    onChange={(e) => setIsbnQuery(e.target.value)}
                    placeholder="例如：9789863479123 或 978-0-13-468599-1"
                    className="flex-1 rounded-xl border border-[#DCECEF] bg-white px-4 py-3 font-mono text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-3 text-sm font-bold text-white hover:bg-[#1e5bb8]"
                  >
                    <Search className="h-4 w-4" />
                    自動查詢帶入
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#DCECEF] pt-3">
                <p className="text-[11px] font-bold text-slate-500">
                  快速測試範例 ISBN（點擊立即體驗瀑布流查詢）：
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { code: "9789865038410", label: "管理資訊系統（站內圖鑑）" },
                    { code: "9780134685991", label: "Effective Java" },
                    { code: "9789863479123", label: "資料庫系統（示範書目）" },
                    { code: "9780134093413", label: "Campbell Biology（外部 API）" },
                  ].map((sample) => (
                    <button
                      key={sample.code}
                      type="button"
                      onClick={() => void handleIsbnLookup(sample.code)}
                      className="rounded-lg border border-[#DCECEF] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setLookupSource(null);
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  沒有 ISBN（老師自編講義）？直接手動填寫 →
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════
          STEP 2: 確認書目資訊 & 中原課程歸類
      ════════════════════════════════════════════ */}
      {step === 2 && (
        <div className="space-y-5 rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-sm sm:p-6">
          {/* 查詢來源提示 */}
          {mismatchWarning && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-900">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="flex-1 space-y-1">
                <p className="font-extrabold">⚠️ 辨識結果需核對（偵測到書目衝突）</p>
                <p>{mismatchWarning}</p>
                <button
                  type="button"
                  onClick={handleMarkAsVerified}
                  className="mt-1 inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  使用此書目並標記為已核對
                </button>
              </div>
            </div>
          )}
          {!mismatchWarning && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-600">
                {bookVerified ? (
                  <span className="font-bold text-emerald-700">
                    ✓ 已標記為已核對書目（已快取供日後復用）
                  </span>
                ) : (
                  "請確認下方書名、版次、出版社與 ISBN 是否正確"
                )}
              </span>
              <button
                type="button"
                onClick={handleMarkAsVerified}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                  bookVerified
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-[#2B7FA3] text-white hover:bg-[#1e5bb8]"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {bookVerified ? "已核對（更新快取）" : "使用此書目並標記為已核對"}
              </button>
            </div>
          )}
          {coverRecognizedTitle &&
            title.trim() &&
            !mismatchWarning &&
            checkTitleMismatch(coverRecognizedTitle, title) && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p>
                  ⚠️ 目前輸入的書名「{title}」與封面辨識結果「{coverRecognizedTitle}」不同，請確認封面與 ISBN 為同一本書。
                </p>
              </div>
            )}
          {lookupMessage && (
            <div
              className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs font-semibold ${
                lookupSource === "not_found"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-teal-200 bg-teal-50 text-teal-900"
              }`}
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>{lookupMessage}</p>
                <p className="mt-0.5 text-[11px] opacity-80">
                  所有自動帶入的欄位皆可直接點擊微調（避免抓到舊版或英文書名）。
                </p>
                {lookupSource === "not_found" && isbn.trim() && (
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(isbn.trim())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                  >
                    在 Google 搜尋 ISBN「{isbn.trim()}」↗
                  </a>
                )}
              </div>
            </div>
          )}

          {/* 書目基本資料表單 */}
          <div className="flex flex-col gap-4 sm:flex-row">
            {/* 書封預覽 */}
            <div className="flex shrink-0 flex-col items-center gap-2 sm:w-32">
              <div className="flex h-40 w-28 items-center justify-center overflow-hidden rounded-xl border border-[#DCECEF] bg-slate-100">
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={title || "書籍封面"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="p-2 text-center text-[11px] font-semibold text-slate-400">
                    <BookOpen className="mx-auto mb-1 h-6 w-6" />
                    尚無書封
                  </div>
                )}
              </div>
              <label className="cursor-pointer text-[11px] font-bold text-[#2B7FA3] hover:underline">
                更換封面圖片
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const compressed = await compressCoverFileToDataUrl(file, 480, 0.75);
                    setCoverUrl(compressed);
                  }}
                />
              </label>
            </div>

            {/* 可編輯書目欄位 */}
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  書名 *
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="請輸入完整書名（例：Skillful 3 Reading and Writing）"
                    className="min-w-0 flex-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#2B7FA3]"
                  />
                  <button
                    type="button"
                    disabled={isLookingUpTitle || title.trim().length < 2}
                    onClick={() => void handleTitleLookup(title)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#2B7FA3]/30 bg-[#E8F5F8] px-3.5 py-2.5 text-xs font-bold text-[#2B7FA3] hover:bg-[#d8eaf5] disabled:opacity-50"
                  >
                    {isLookingUpTitle ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    依書名補全 ISBN
                  </button>
                </div>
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
                  placeholder="例如：陳會安 / Kenneth Laudon"
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ISBN-13 / ISBN-10
                </label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="例：9789863479123（講義可留空）"
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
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
                  placeholder="例如：碁峰、東華、Pearson"
                  className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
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
                    placeholder="第 5 版"
                    className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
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
                    className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 各大書店即時比價 */}
          <BookstorePriceCompare
            isbn={isbn}
            title={title}
            edition={edition}
            author={author}
            referenceListPrice={newBookPrice}
            onLowestPriceFound={handleLowestPriceFound}
            onAveragePriceFound={handleAveragePriceFound}
          />

          {/* 中原大學「系所 / 課程」智慧歸類 */}
          <CourseMultiSelector
            allCourses={allCourses}
            recommendedCourses={effectiveRecommendedCourses}
            selectedCourseIds={selectedCourseIds}
            onChangeSelectedCourseIds={setSelectedCourseIds}
            activeDepartmentId={departmentId}
            onChangeDepartmentId={setDepartmentId}
            customCourseName={courseName}
            onChangeCustomCourseName={setCourseName}
            instructor={instructor}
            onChangeInstructor={setInstructor}
          />

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              重掃 ISBN
            </button>
            <button
              type="button"
              onClick={goToStep3}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1e5bb8]"
            >
              下一步：書況與定價
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════
          STEP 3: 書況、劃記程度、定價與校內面交
      ════════════════════════════════════════════ */}
      {step === 3 && (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="space-y-5 rounded-3xl border border-[#DCECEF] bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="rounded-2xl bg-[#F7FBFC] p-3.5 text-xs">
            <p className="font-extrabold text-slate-900">{title}</p>
            <p className="mt-0.5 text-slate-500">
              {author} · ISBN {isbn || "無"} · 已歸類{" "}
              {selectedCourseIds.length > 0
                ? `${selectedCourseIds.length} 門課程`
                : courseName || "一般教材"}
            </p>
          </div>

          {/* 上架模式與售價 */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                上架方式
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(["出售", "免費捐贈", "開放交換"] as ListingMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-xl py-2.5 text-xs font-bold transition ${
                      mode === m
                        ? m === "免費捐贈"
                          ? "bg-teal-600 text-white"
                          : "bg-[#2B7FA3] text-white"
                        : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-700"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                售價（NT$）
              </label>
              {mode === "免費捐贈" ? (
                <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-bold text-teal-800">
                  免費捐贈給下一屆學弟妹（NT$ 0）
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={price}
                      onChange={(e) => {
                        setPriceManuallyEdited(true);
                        setPrice(Number(e.target.value));
                      }}
                      className="min-w-[110px] flex-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-[#2B7FA3]"
                    />
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {[
                        { label: "全新 75折", ratio: 0.75 },
                        { label: "九成新 6折", ratio: 0.6 },
                        { label: "八成新 5折", ratio: 0.5 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setPriceManuallyEdited(true);
                            setPrice(
                              Math.round((marketLowestPrice ?? (newBookPrice || 600)) * preset.ratio)
                            );
                          }}
                          className="rounded-lg border border-[#DCECEF] bg-white px-2 py-2 text-[11px] font-bold text-slate-600 hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">
                      {marketLowestPrice
                        ? `市面最低新書價：${marketLowestStore ?? "通路"} NT$ ${marketLowestPrice}`
                        : `參考新書原價：NT$ ${newBookPrice || 680}`}
                      {marketAveragePrice ? ` · 市場均價 NT$ ${marketAveragePrice}` : ""}
                    </span>
                    {(marketLowestPrice ?? newBookPrice) > price && price > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                        比市面最低價再省 ${(marketLowestPrice ?? newBookPrice) - price}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <BookstorePriceCompare
            isbn={isbn}
            title={title}
            edition={edition}
            author={author}
            referenceListPrice={newBookPrice}
            onLowestPriceFound={handleLowestPriceFound}
            onAveragePriceFound={handleAveragePriceFound}
            compact
          />

          {/* AI 書況推薦提示 */}
          {aiConditionInfo && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <p className="font-extrabold">
                ✨ AI 已根據照片自動帶入推薦書況：{aiConditionInfo.condition}
                {aiConditionInfo.notesLevel ? `（${aiConditionInfo.notesLevel}）` : ""}
              </p>
              {aiConditionInfo.conditionReason && (
                <p className="mt-0.5 text-[11px] text-emerald-800">
                  判斷依據：{aiConditionInfo.conditionReason}（仍可下方手動調整）
                </p>
              )}
            </div>
          )}

          {/* 書況 & 劃記程度 */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                書況等級
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CONDITIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCondition(c)}
                    className={`rounded-xl py-2 text-xs font-bold transition ${
                      condition === c
                        ? "bg-[#2B7FA3] text-white"
                        : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-700"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                劃記／筆記程度
              </label>
              <select
                value={notesLevel}
                onChange={(e) => setNotesLevel(e.target.value as NotesLevel)}
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
              >
                {NOTES_LEVELS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 實拍照片上傳 */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              書況實拍照片（最多 3 張，選填）
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[#2B7FA3]/50 bg-[#F7FBFC] px-4 py-2.5 text-xs font-bold text-[#2B7FA3] hover:bg-[#E8F5F8]">
                <ImagePlus className="h-4 w-4" />
                上傳書況照片
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
              </label>
              {listingPhotos.map((src, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={idx}
                  src={src}
                  alt={`實拍圖 ${idx + 1}`}
                  className="h-14 w-14 rounded-xl border border-[#DCECEF] object-cover"
                />
              ))}
            </div>
          </div>

          {/* 校內面交地點與時段 */}
          <div className="space-y-3 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <MapPin className="h-4 w-4 text-[#2B7FA3]" />
              中原校內面交地點與時段
            </div>
            <div className="flex flex-wrap gap-2">
              {MEETUP_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => toggleLocation(loc)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    meetupLocations.includes(loc)
                      ? "bg-[#2B7FA3] text-white"
                      : "border border-[#DCECEF] bg-white text-slate-600"
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleTimeSlot(slot)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    meetupTimeSlots.includes(slot)
                      ? "bg-[#E8F5F8] text-[#1e5bb8] ring-1 ring-[#2B7FA3]"
                      : "border border-[#DCECEF] bg-white text-slate-500"
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={meetupDateRange}
                onChange={(e) => setMeetupDateRange(e.target.value)}
                placeholder="可面交日期（例：週一至週五）"
                className="rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
              <input
                type="text"
                value={bonusMaterials}
                onChange={(e) => setBonusMaterials(e.target.value)}
                placeholder="附贈資料（例：附期中考古題電子檔）"
                className="rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
            </div>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="補充說明書況、折角或可約時間..."
              className="w-full rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2B7FA3]"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              返回修改書目
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  上架處理中...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  確認發布上架
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* ════════════════════════════════════════════
          STEP 4: 完成上架
      ════════════════════════════════════════════ */}
      {step === 4 && publishedInfo && (
        <div className="rounded-3xl border border-teal-200 bg-teal-50/70 p-6 text-center shadow-sm sm:p-8">
          <CheckCircle2 className="mx-auto h-12 w-12 text-teal-600" />
          <h2 className="mt-3 text-xl font-black text-teal-950 sm:text-2xl">
            「{publishedInfo.bookTitle}」已成功上架！
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-teal-800 sm:text-sm">
            系統已將此書正規化歸檔至「書本圖鑑」，並同步關聯至{" "}
            <span className="font-bold">{publishedInfo.courseCount || 1}</span>{" "}
            門中原課程底下。
            {publishedInfo.matchedWishCount > 0 &&
              ` 同時自動媒合了 ${publishedInfo.matchedWishCount} 筆同學的許願清單！`}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {mode === "免費捐贈" && (
              <Link
                href="/donate"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2e9d62] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#248250]"
              >
                <Gift className="h-4 w-4" />
                前往愛心捐書區查看
              </Link>
            )}
            <Link
              href={`/books/${publishedInfo.bookId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800"
            >
              <BookOpen className="h-4 w-4" />
              前往書本圖鑑頁查看
            </Link>
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-5 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
            >
              <GraduationCap className="h-4 w-4" />
              前往課程瀏覽確認
            </Link>
            <button
              type="button"
              onClick={resetForNextBook}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              繼續上架下一本書
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SellPageInner() {
  const searchParams = useSearchParams();
  const { books } = useRebook();
  const bookIdParam = searchParams.get("bookId");
  const courseIdParam = searchParams.get("courseId") ?? undefined;
  const modeParam = searchParams.get("mode");
  const initialMode: ListingMode | undefined =
    modeParam === "donate" ? "免費捐贈" : undefined;
  const prefilledBook = bookIdParam
    ? books.find((b) => b.id === bookIdParam)
    : undefined;

  return (
    <SellPageWizard
      key={`${prefilledBook?.id ?? "new"}-${courseIdParam ?? "none"}-${initialMode ?? "sell"}`}
      prefilledBook={prefilledBook}
      prefilledCourseId={courseIdParam}
      initialMode={initialMode}
    />
  );
}

export default function SellPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-500">
          正在載入智慧上架工具...
        </div>
      }
    >
      <SellPageInner />
    </Suspense>
  );
}
