"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  ImagePlus,
  KeyRound,
  Loader2,
  PenLine,
  RefreshCw,
  ScanText,
  Search,
  Sparkles,
} from "lucide-react";
import { normalizeIsbn, validateISBN } from "@/lib/isbn";
import {
  ConsistencyResult,
  verifyBookConsistency,
  VisionSignals,
} from "@/lib/bookVerification";
import { findVerifiedBookInCache } from "@/lib/verifiedBookCache";
import type { BookCondition, NotesLevel } from "@/types/rebook";

export interface AiConditionSuggestion {
  condition: BookCondition;
  notesLevel?: NotesLevel;
  conditionNotes?: string;
  conditionReason?: string;
}

export interface GeminiCoverAnalysis {
  series: string | null;
  title: string;
  levelOrVolume: string | null;
  skillFocus: string | null;
  edition: string | null;
  authors: string[];
  publisher: string;
  isbn: string | null;
  language?: string | null;
  confidence?: "high" | "medium" | "low";
  missingReason?: string | null;
  searchKeywords: string;
  conditionLevel: "全新" | "九成新" | "八成新" | "七成新以下";
  conditionNote: string;
}

export interface CoverCandidate {
  title: string;
  author: string;
  publisher: string;
  edition?: string;
  series?: string;
  levelOrVolume?: string;
  skillFocus?: string;
  publishYear: number;
  isbn13?: string;
  coverUrl?: string;
  source: "verified_cache" | "catalog_db" | "google_books" | "open_library" | "gemini_ai";
  conditionSuggestion?: AiConditionSuggestion;
  consistency?: ConsistencyResult;
  visionSignals?: VisionSignals;
}

interface CoverPhotoRecognizerProps {
  /** 照片中直接辨識出 ISBN（條碼或文字）時呼叫 */
  onIsbnFound: (
    isbn13: string,
    photoDataUrl: string,
    conditionSuggestion?: AiConditionSuggestion
  ) => void;
  /** 使用者從候選清單選定書目時呼叫 */
  onCandidatePicked: (candidate: CoverCandidate, photoDataUrl: string) => void;
  /** 找不到時，帶著照片與辨識文字直接手動填寫 */
  onManualWithPhoto: (
    photoDataUrl: string,
    guessedTitle: string,
    conditionSuggestion?: AiConditionSuggestion
  ) => void;
}

type Phase = "idle" | "processing" | "results";

const SOURCE_LABEL: Record<CoverCandidate["source"], string> = {
  verified_cache: "✓ 已核對快取",
  catalog_db: "本站圖鑑",
  google_books: "Google Books",
  open_library: "Open Library",
  gemini_ai: "Gemini AI 辨識",
};

function mapConditionLevel(
  level?: string
): BookCondition {
  if (level === "全新") return "全新";
  if (level === "九成新") return "近全新";
  if (level === "七成新以下") return "普通";
  return "良好";
}

/** 驗證 ISBN 檢查碼，避免 OCR 誤判的數字串 */
function isValidIsbnChecksum(raw: string): boolean {
  const s = raw.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (s.length === 13 && /^\d{13}$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
    return (10 - (sum % 10)) % 10 === Number(s[12]);
  }
  if (s.length === 10 && /^\d{9}[\dX]$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (s[i] === "X" ? 10 : Number(s[i])) * (10 - i);
    return sum % 11 === 0;
  }
  return false;
}

/** 從 OCR 文字中找出合法 ISBN */
function extractIsbnFromText(text: string): string | null {
  const matches = text.match(/[0-9Xx][0-9Xx\s\-–]{8,22}[0-9Xx]/g) ?? [];
  for (const m of matches) {
    const clean = m.replace(/[^0-9Xx]/g, "");
    const candidates = [clean];
    const idx = clean.search(/97[89]\d{10}/);
    if (idx >= 0) candidates.unshift(clean.slice(idx, idx + 13));
    for (const c of candidates) {
      if ((c.length === 13 || c.length === 10) && isValidIsbnChecksum(c)) {
        const norm = normalizeIsbn(c);
        if (norm.isbn13) return norm.isbn13;
      }
    }
  }
  return null;
}

/** 清理 OCR 行：移除中文字間多餘空白、雜訊符號 */
function cleanLine(line: string): string {
  return line
    .replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, "")
    .replace(/[|_~^`"“”«»<>{}[\]\\•·]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const NOISE_RE =
  /(isbn|global edition|international edition|\d+(st|nd|rd|th)\s+edition|edition|第\s*[0-9一二三四五六七八九十]+\s*版|修訂[新]?版|出版|publisher|pearson|mcgraw|wiley|cengage|addison-wesley|o'reilly|gotop|碁峰|華泰|東華|滄海|全華|遠流|印行|編著|www\.|http|\.com|定價|nt\$)/i;

/** 依辨識行分數挑出最可能為書名的搜尋關鍵字 */
function buildQueryFromLines(lines: string[]): string {
  const scored = lines
    .map((raw, idx) => {
      const cleaned = cleanLine(raw);
      const cjkCount = (cleaned.match(/[\u4e00-\u9fff]/g) ?? []).length;
      const enWords = (cleaned.match(/[A-Za-z]{2,}/g) ?? []).length;
      const letters = (cleaned.match(/[A-Za-z\u4e00-\u9fff]/g) ?? []).length;
      const ratio = cleaned.length > 0 ? letters / cleaned.length : 0;

      if (letters < 2 || ratio < 0.55 || NOISE_RE.test(cleaned)) {
        return { text: cleaned, score: -1 };
      }

      // 偏好字數適中的書名行（中文 4~20 字或英文 2~8 字），並給予上半部行小幅加分
      let score = cjkCount * 2.2 + enWords * 2.5;
      if (cleaned.length > 42) score *= 0.6;
      if (idx < 5) score += 3;
      return { text: cleaned, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored
    .slice(0, 2)
    .map((s) => s.text)
    .join(" ")
    .slice(0, 80);
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = src;
  });
}

/** 將圖片等比例壓縮（長邊最大 1024px、JPEG 品質 0.8），並回傳純 Base64 字串（不含前綴） */
async function compressForGeminiBase64(dataUrl: string): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const maxSide = 1024;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return dataUrl.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const compressed = canvas.toDataURL("image/jpeg", 0.8);
  return compressed.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
}

/**
 * 直接呼叫 Gemini Vision API（優先 gemini-2.5-flash + Google Search Grounding，防腦補 + 聯網核對 ISBN-13）
 */
async function callDirectGeminiVision(
  pureBase64: string,
  apiKey: string,
  condBase64?: string
): Promise<{ ok: true; data: GeminiCoverAnalysis } | { ok: false; error: string }> {
  const systemPrompt = [
    "你是一個精準的台灣大專院校教科書書目辨識助手。你的任務是分析使用者上傳的書籍封面照片，並透過 Google 搜尋核對真實的出版資訊。",
    "",
    "【執行規則】",
    "1. 視覺提取：先辨識封面上的主書名、副標題、作者、譯者、版次（如 10th Edition 或 第五版）及出版社。",
    "2. 聯網核對：務必使用 Google 搜尋查詢該書名與作者，核對台灣常見流通版本（包含原文書國際版 International Edition 或中譯本）的完整書名與 13 碼 ISBN。",
    "3. 嚴格防腦補：若封面反光、模糊或未標示版次，且搜尋結果無法唯一確定版本，請將該欄位填為 null，絕對禁止自行猜測版次或編造 ISBN。",
    "4. 輸出格式：僅輸出合法的 JSON 格式，不要包含任何 Markdown 標記或額外說明文字。",
    "",
    "【JSON 輸出格式】",
    "{",
    '  "series": "教材系列名稱（例如 Skillful、Q: Skills for Success，若無則為 null）",',
    '  "title": "完整主書名（若有副標題請用冒號連接）",',
    '  "levelOrVolume": "冊次或級數（例如 3、Level 3，若無則為 null）",',
    '  "skillFocus": "技能方向（例如 Reading and Writing、Listening & Speaking，若無則為 null）",',
    '  "authors": ["作者1", "作者2"],',
    '  "edition": "版次（例如：10th Edition / 第三版，若無或無法確定填 null）",',
    '  "publisher": "出版社名稱（無法確定填 null）",',
    '  "isbn_13": "13碼純數字ISBN（核對後填入，若無法確定填 null）",',
    '  "language": "繁體中文 / 英文 / 其他",',
    '  "confidence": "high / medium / low",',
    '  "missing_reason": "若 confidence 不是 high，簡短說明原因（例如：封面未標示版次、反光遮擋書名），否則填 null",',
    '  "searchKeywords": "最適合拿去搜尋書目與書店的精簡英文或中文書名關鍵字",',
    '  "conditionLevel": "根據封面磨損、折痕、髒污評估書況（回傳：全新 / 九成新 / 八成新 / 七成新以下）",',
    '  "conditionNote": "簡短描述封面外觀狀況（15字內）"',
    "}",
  ].join("\n");

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ inlineData: { mimeType: "image/jpeg", data: pureBase64 } }];
  if (condBase64) {
    parts.push({ inlineData: { mimeType: "image/jpeg", data: condBase64 } });
  }
  parts.push({
    text: "請辨識這本書的封面，並透過 Google 搜尋核對正確的書名、版次與 ISBN-13。",
  });

  const models = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-flash-latest",
  ];

  let lastError = "Gemini API 連線失敗";
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!res.ok) {
        let detail = "";
        try {
          const errBody = (await res.json()) as { error?: { message?: string } };
          detail = errBody.error?.message ?? "";
        } catch {
          // ignore
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          return {
            ok: false,
            error: `Gemini API Key 無效或無權限（HTTP ${res.status}）${detail ? `：${detail}` : ""}`,
          };
        }
        if (res.status === 429) {
          return {
            ok: false,
            error: "Gemini API 額度已達上限或請求過於頻繁（HTTP 429），請稍後再試或改用本機 OCR。",
          };
        }
        lastError = `Gemini (${model}) 暫時無法回應（HTTP ${res.status}）`;
        continue; // 404 / 503 自動嘗試備援模型
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = (json.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? "")
        .join("\n")
        .replace(/```json|```/gi, "")
        .trim();
      const match = rawText.match(/\{[\s\S]*\}/);
      if (!match) {
        lastError = "Gemini 回傳格式非預期 JSON";
        continue;
      }

      const parsed = JSON.parse(match[0]) as Partial<GeminiCoverAnalysis> & {
        isbn_13?: string | null;
        missing_reason?: string | null;
      };
      const rawIsbn = parsed.isbn_13 || parsed.isbn || null;
      const confVal =
        parsed.confidence === "high" ||
        parsed.confidence === "medium" ||
        parsed.confidence === "low"
          ? parsed.confidence
          : undefined;
      return {
        ok: true,
        data: {
          series: parsed.series && parsed.series !== "null" ? String(parsed.series).trim() : null,
          title: (parsed.title ?? "").trim(),
          levelOrVolume:
            parsed.levelOrVolume && parsed.levelOrVolume !== "null"
              ? String(parsed.levelOrVolume).trim()
              : null,
          skillFocus:
            parsed.skillFocus && parsed.skillFocus !== "null"
              ? String(parsed.skillFocus).trim()
              : null,
          edition: parsed.edition && parsed.edition !== "null" ? String(parsed.edition).trim() : null,
          authors: Array.isArray(parsed.authors)
            ? parsed.authors.map((a) => String(a).trim()).filter(Boolean)
            : [],
          publisher: parsed.publisher && parsed.publisher !== "null" ? String(parsed.publisher).trim() : "",
          isbn: rawIsbn && rawIsbn !== "null" ? String(rawIsbn).trim() : null,
          language: parsed.language && parsed.language !== "null" ? String(parsed.language).trim() : null,
          confidence: confVal,
          missingReason:
            parsed.missing_reason && parsed.missing_reason !== "null"
              ? String(parsed.missing_reason).trim()
              : null,
          searchKeywords: (parsed.searchKeywords ?? parsed.title ?? "").trim(),
          conditionLevel: (["全新", "九成新", "八成新", "七成新以下"].includes(
            String(parsed.conditionLevel)
          )
            ? parsed.conditionLevel
            : "八成新") as GeminiCoverAnalysis["conditionLevel"],
          conditionNote: (parsed.conditionNote ?? "封面外觀正常").trim().slice(0, 20),
        },
      };
    } catch {
      lastError = "網路連線逾時或異常，無法連接 Gemini API";
    }
  }

  return { ok: false, error: lastError };
}
async function downscaleImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(dataUrl);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  if (scale === 1 && file.type === "image/jpeg") return dataUrl;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

/**
 * 產生高對比灰階預處理圖片，消除彩色封面背景干擾，提升 Tesseract OCR 辨識率
 */
async function preprocessForOcr(dataUrl: string): Promise<string> {
  try {
    const img = await loadImageElement(dataUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;

    ctx.filter = "grayscale(100%) contrast(165%) brightness(105%)";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    return dataUrl;
  }
}

/** 裁切圖片局部區域（用於多區域條碼偵測） */
async function cropImageRegion(
  dataUrl: string,
  yRatioStart: number,
  yRatioHeight: number
): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const sy = Math.round(img.height * yRatioStart);
  const sh = Math.round(img.height * yRatioHeight);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.filter = "grayscale(100%) contrast(150%)";
  ctx.drawImage(img, 0, sy, img.width, sh, 0, 0, img.width, sh);
  return canvas.toDataURL("image/jpeg", 0.92);
}

function dataUrlToFile(dataUrl: string, name: string): File {
  const [meta, b64] = dataUrl.split(",");
  const mime = meta.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

export function CoverPhotoRecognizer({
  onIsbnFound,
  onCandidatePicked,
  onManualWithPhoto,
}: CoverPhotoRecognizerProps) {
  const rawId = useId().replace(/:/g, "");
  const barcodeHostId = `cover-barcode-${rawId}`;

  const [phase, setPhase] = useState<Phase>("idle");
  const [photo, setPhoto] = useState<string>("");
  const [conditionPhoto, setConditionPhoto] = useState<string>("");
  const [conditionSuggestion, setConditionSuggestion] = useState<AiConditionSuggestion | undefined>(undefined);
  const [geminiKey, setGeminiKey] = useState<string>("");
  const [geminiKeyDraft, setGeminiKeyDraft] = useState<string>("");
  const [serverGeminiEnabled, setServerGeminiEnabled] = useState(false);
  const [cloudVisionEnabled, setCloudVisionEnabled] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [progress, setProgress] = useState(0);
  const [ocrLines, setOcrLines] = useState<string[]>([]);
  const [ocrProvider, setOcrProvider] = useState<string>("");
  const [geminiResult, setGeminiResult] = useState<GeminiCoverAnalysis | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const condInputRef = useRef<HTMLInputElement>(null);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const recognitionCacheRef = useRef<Map<string, GeminiCoverAnalysis>>(new Map());

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem("rebook_gemini_key") ?? "";
        if (saved) {
          setGeminiKey(saved);
          setGeminiKeyDraft(saved);
        }
      } catch {
        // ignore storage errors
      }
      fetch("/api/books/recognize")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { serverGeminiEnabled?: boolean; cloudVisionEnabled?: boolean } | null) => {
          if (data?.serverGeminiEnabled) {
            setServerGeminiEnabled(true);
          }
          if (data?.cloudVisionEnabled) {
            setCloudVisionEnabled(true);
          }
        })
        .catch(() => {
          // ignore
        });
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const saveGeminiKey = () => {
    const trimmed = geminiKeyDraft.trim();
    try {
      if (trimmed) localStorage.setItem("rebook_gemini_key", trimmed);
      else localStorage.removeItem("rebook_gemini_key");
    } catch {
      // ignore
    }
    setGeminiKey(trimmed);
    setShowKeyBox(false);
  };

  const searchCandidates = async (
    q: string,
    extraCandidate?: CoverCandidate,
    activeSignals?: VisionSignals
  ) => {
    const trimmed = q.trim();
    if (trimmed.length < 2 && !extraCandidate) {
      setCandidates([]);
      setSearchMessage("辨識到的文字太少，請手動輸入書名關鍵字再搜尋。");
      return;
    }
    setSearching(true);
    setSearchMessage("");

    const signals: VisionSignals | undefined =
      activeSignals ??
      (geminiResult
        ? {
            series: geminiResult.series,
            title: geminiResult.title,
            levelOrVolume: geminiResult.levelOrVolume,
            skillFocus: geminiResult.skillFocus,
            edition: geminiResult.edition,
            publisher: geminiResult.publisher,
            isbn: geminiResult.isbn,
          }
        : undefined);

    const cacheHit = findVerifiedBookInCache({
      isbn: validateISBN(trimmed).valid ? trimmed : signals?.isbn,
      title: signals?.title ?? trimmed,
      series: signals?.series,
      levelOrVolume: signals?.levelOrVolume,
    });
    const cachedCandidate: CoverCandidate | null = cacheHit
      ? {
          title: cacheHit.title,
          author: cacheHit.author,
          publisher: cacheHit.publisher,
          edition: cacheHit.edition,
          series: cacheHit.series,
          levelOrVolume: cacheHit.levelOrVolume,
          skillFocus: cacheHit.skillFocus,
          publishYear: cacheHit.publishYear,
          isbn13: cacheHit.isbn13,
          coverUrl: cacheHit.coverUrl,
          source: "verified_cache",
          visionSignals: signals,
        }
      : null;

    try {
      const res = await fetch(`/api/books/search?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as {
        candidates: CoverCandidate[];
        message?: string;
      };
      const baseList: CoverCandidate[] = [];
      if (cachedCandidate) baseList.push(cachedCandidate);
      if (extraCandidate) baseList.push(extraCandidate);
      for (const c of data.candidates ?? []) {
        const dup = baseList.some(
          (b) =>
            (c.isbn13 && b.isbn13 === c.isbn13) ||
            b.title.toLowerCase() === c.title.toLowerCase()
        );
        if (!dup) baseList.push(c);
      }

      const verifiedList = baseList.map((c) => {
        const consistency = signals
          ? verifyBookConsistency(signals, c)
          : undefined;
        return { ...c, consistency, visionSignals: signals };
      });

      setCandidates(verifiedList);
      if (!verifiedList.length) {
        setSearchMessage(
          data.message ?? "找不到相符書目，可修改關鍵字重新搜尋，或直接手動填寫。"
        );
      }
    } catch {
      const fallbackList = [cachedCandidate, extraCandidate].filter(
        (x): x is CoverCandidate => Boolean(x)
      );
      setCandidates(fallbackList);
      if (!fallbackList.length) {
        setSearchMessage("書目搜尋連線失敗，請稍後再試或直接手動填寫。");
      }
    } finally {
      setSearching(false);
    }
  };

  /** 1) 強化條碼辨識：優先使用瀏覽器原生 BarcodeDetector，備援 html5-qrcode 多區域掃描 */
  const tryDecodeBarcode = async (dataUrl: string): Promise<string | null> => {
    // 1a. 原生 BarcodeDetector（Android Chrome / 支援環境極準）
    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector: new (opts?: { formats?: string[] }) => {
              detect: (img: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;
        const detector = new DetectorCtor({
          formats: ["ean_13", "ean_8", "upc_a", "code_128"],
        });
        const img = await loadImageElement(dataUrl);
        const hits = await detector.detect(img);
        for (const h of hits) {
          if (!h.rawValue) continue;
          const norm = normalizeIsbn(h.rawValue);
          if (norm.valid && norm.isbn13 && isValidIsbnChecksum(norm.isbn13)) {
            return norm.isbn13;
          }
        }
      } catch {
        // Fallback to html5-qrcode
      }
    }

    // 1b. html5-qrcode 多區域嘗試（全圖 -> 下半部 -> 上半部）
    let reader: { scanFile: (f: File, showImage?: boolean) => Promise<string>; clear: () => void } | null = null;
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      reader = new Html5Qrcode(barcodeHostId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
        ],
        verbose: false,
      });

      const crops = [
        dataUrl,
        await cropImageRegion(dataUrl, 0.5, 0.5),
        await cropImageRegion(dataUrl, 0, 0.5),
      ];
      for (const src of crops) {
        try {
          const text = await reader.scanFile(dataUrlToFile(src, "scan.jpg"), false);
          const norm = normalizeIsbn(text);
          if (norm.valid && norm.isbn13 && isValidIsbnChecksum(norm.isbn13)) {
            return norm.isbn13;
          }
        } catch {
          // try next region
        }
      }
      return null;
    } catch {
      return null;
    } finally {
      try {
        reader?.clear();
      } catch {
        // ignore
      }
    }
  };

  /** 2) 伺服器端 AI Vision / Cloud Vision OCR */
  const tryServerOcr = async (
    dataUrl: string,
    condDataUrl?: string
  ): Promise<{
    provider: string;
    lines: string[];
    conditionAnalysis?: AiConditionSuggestion;
    structured?: {
      title: string;
      author: string;
      publisher: string;
      edition: string;
      publishYear?: number;
      isbn13?: string;
      series?: string;
      levelOrVolume?: string;
      skillFocus?: string;
    };
  } | null> => {
    try {
      const compressedMain = `data:image/jpeg;base64,${await compressForGeminiBase64(dataUrl)}`;
      const compressedCond = condDataUrl
        ? `data:image/jpeg;base64,${await compressForGeminiBase64(condDataUrl)}`
        : undefined;
      const res = await fetch("/api/books/recognize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: compressedMain,
          conditionImageBase64: compressedCond,
          geminiApiKey: geminiKey || undefined,
        }),
      });
      const data = (await res.json()) as {
        ocrAvailable: boolean;
        provider?: string | null;
        lines: string[];
        geminiError?: string | null;
        visionError?: string | null;
        conditionAnalysis?: AiConditionSuggestion;
        structured?: {
          title: string;
          author: string;
          publisher: string;
          edition: string;
          publishYear?: number;
          isbn13?: string;
          series?: string;
          levelOrVolume?: string;
          skillFocus?: string;
        };
      };
      const cloudReason = data.visionError || data.geminiError;
      if (cloudReason && !data.ocrAvailable) {
        setSearchMessage(
          `AI 雲端視覺暫時無法使用（${cloudReason}），已改用離線辨識；若書名不準請直接於下方輸入書名搜尋。`
        );
      }
      if (
        data.ocrAvailable &&
        (data.lines?.length > 0 || data.structured || data.conditionAnalysis)
      ) {
        return {
          provider:
            data.provider === "gemini_vision"
              ? "Gemini AI 視覺辨識"
              : "Google Cloud Vision",
          lines: data.lines ?? [],
          conditionAnalysis: data.conditionAnalysis,
          structured: data.structured,
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  /** 3) 瀏覽器端高對比預處理 + Tesseract OCR（繁中 + 英文，過濾低信心雜訊行） */
  const runBrowserOcr = async (dataUrl: string): Promise<string[]> => {
    const processedUrl = await preprocessForOcr(dataUrl);
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker(["chi_tra", "eng"], 1, {
      logger: (m) => {
        if (m.status === "recognizing text") {
          setStatusText("高對比強化辨識封面文字中...");
          setProgress(Math.round(m.progress * 100));
        } else if (/loading|initializ/i.test(m.status)) {
          setStatusText("載入文字辨識模型中（首次使用約需數秒）...");
          setProgress(Math.round(m.progress * 100));
        }
      },
    });
    try {
      const { data } = await worker.recognize(processedUrl);
      const pageLines = (
        data as unknown as { lines?: Array<{ text?: string; confidence?: number }> }
      ).lines;
      const rawLines = pageLines?.length
        ? pageLines
            .filter((l) => (l.confidence ?? 100) >= 38)
            .map((l) => (l.text ?? "").trim())
            .filter(Boolean)
        : data.text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
      return rawLines;
    } finally {
      await worker.terminate();
    }
  };

  const runLocalTesseractFallback = async (
    targetPhoto: string,
    condSugg?: AiConditionSuggestion
  ) => {
    setPhase("processing");
    setGeminiError(null);
    setStatusText("使用本機離線 OCR 辨識文字中...");
    let lines: string[] = [];
    try {
      lines = await runBrowserOcr(targetPhoto);
      setOcrProvider("瀏覽器端高對比 Tesseract OCR");
    } catch {
      lines = [];
      setOcrProvider("");
    }
    setOcrLines(lines);

    const textIsbn = extractIsbnFromText(lines.join("\n"));
    if (textIsbn) {
      setStatusText(`從文字中辨識到 ISBN：${textIsbn}`);
      onIsbnFound(textIsbn, targetPhoto, condSugg);
      return;
    }

    const q = buildQueryFromLines(lines);
    setQuery(q);
    setPhase("results");
    if (!lines.length || !q) {
      setSearchMessage(
        "辨識到的有效文字較少，請確認封面光線充足、文字清晰，或直接輸入書名搜尋。"
      );
      return;
    }
    await searchCandidates(q);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSearchMessage("請選擇圖片檔案（JPG / PNG / HEIC）。");
      return;
    }

    setPhase("processing");
    setCandidates([]);
    setOcrLines([]);
    setGeminiResult(null);
    setGeminiError(null);
    setConditionSuggestion(undefined);
    setSearchMessage("");
    setProgress(0);
    setStatusText("正在壓縮與處理封面圖片...");

    let dataUrl = "";
    try {
      dataUrl = await downscaleImage(file);
    } catch {
      setPhase("idle");
      setSearchMessage("無法讀取這張照片，請換一張再試。");
      return;
    }
    setPhoto(dataUrl);

    // ── 分支 A：已設定本機 Gemini API Key -> 直接呼叫 Gemini Vision API（不執行 Tesseract OCR） ──
    if (geminiKey) {
      setStatusText("✨ 正在透過 Gemini Vision AI 辨識書目與封面書況...");
      try {
        const pureBase64 = await compressForGeminiBase64(dataUrl);
        const condBase64 = conditionPhoto
          ? await compressForGeminiBase64(conditionPhoto)
          : undefined;
        const cacheKey = `${pureBase64.slice(0, 80)}:${pureBase64.length}:${condBase64?.length ?? 0}`;
        const cachedAi = recognitionCacheRef.current.get(cacheKey);
        const result = cachedAi
          ? ({ ok: true, data: cachedAi } as const)
          : await callDirectGeminiVision(pureBase64, geminiKey, condBase64);

        if (!result.ok) {
          // 若本機 Gemini 失敗，自動備援嘗試伺服器 Cloud Vision（以圖搜書＋文字擷取）
          setStatusText("Gemini 暫時無法回應，改用 Google Cloud Vision 以圖搜書...");
          const serverFallback = await tryServerOcr(dataUrl, conditionPhoto);
          if (serverFallback?.structured || (serverFallback && serverFallback.lines.length > 0)) {
            setOcrProvider(serverFallback.provider);
            setOcrLines(serverFallback.lines);
            if (serverFallback.conditionAnalysis) {
              setConditionSuggestion(serverFallback.conditionAnalysis);
            }
            const st = serverFallback.structured;
            const q = st?.isbn13 || st?.title || buildQueryFromLines(serverFallback.lines);
            setQuery(q);
            setPhase("results");
            if (q) {
              await searchCandidates(
                q,
                st
                  ? {
                      title: st.title,
                      author: st.author,
                      publisher: st.publisher,
                      edition: st.edition || undefined,
                      publishYear: st.publishYear ?? new Date().getFullYear(),
                      isbn13: st.isbn13,
                      coverUrl: dataUrl,
                      source: "catalog_db",
                      conditionSuggestion: serverFallback.conditionAnalysis,
                    }
                  : undefined
              );
            }
            return;
          }
          setGeminiError(result.error);
          setPhase("results");
          return;
        }

        const ai = result.data;
        recognitionCacheRef.current.set(cacheKey, ai);
        setGeminiResult(ai);

        const mappedCondition = mapConditionLevel(ai.conditionLevel);
        const condSugg: AiConditionSuggestion = {
          condition: mappedCondition,
          conditionNotes: ai.conditionNote,
          conditionReason: `AI 評估為「${ai.conditionLevel}」：${ai.conditionNote}`,
        };
        setConditionSuggestion(condSugg);

        const isbnCheck = ai.isbn ? validateISBN(ai.isbn) : null;
        const validIsbn13 =
          isbnCheck?.valid && isbnCheck.isbn13 ? isbnCheck.isbn13 : undefined;
        const seriesComboQuery = [
          ai.series,
          ai.levelOrVolume,
          ai.skillFocus,
          ai.publisher,
        ]
          .filter(Boolean)
          .join(" ");
        const autoQuery =
          validIsbn13 || ai.searchKeywords || seriesComboQuery || ai.title;

        const signals: VisionSignals = {
          series: ai.series,
          title: ai.title,
          levelOrVolume: ai.levelOrVolume,
          skillFocus: ai.skillFocus,
          edition: ai.edition,
          publisher: ai.publisher,
          authors: ai.authors,
          isbn: validIsbn13 ?? null,
        };

        setQuery(autoQuery);
        setPhase("results");

        const geminiCandidate: CoverCandidate = {
          title: ai.title || autoQuery,
          author: ai.authors.join(" / "),
          publisher: ai.publisher,
          edition: ai.edition ?? undefined,
          series: ai.series ?? undefined,
          levelOrVolume: ai.levelOrVolume ?? undefined,
          skillFocus: ai.skillFocus ?? undefined,
          publishYear: new Date().getFullYear(),
          isbn13: validIsbn13,
          coverUrl: dataUrl,
          source: "gemini_ai",
          conditionSuggestion: condSugg,
          visionSignals: signals,
        };

        // 自動觸發多源搜尋 + 一致性交叉比對（無需手動再按搜尋）
        await searchCandidates(autoQuery, geminiCandidate, signals);
        return;
      } catch {
        setGeminiError("呼叫 Gemini Vision API 時發生未預期錯誤，請重試或改用本機 OCR。");
        setPhase("results");
        return;
      }
    }

    // ── 分支 B：未設定本機 Gemini API Key -> 條碼掃描 + 伺服器 OCR + 降級本機 Tesseract OCR ──
    setStatusText("掃描照片中的 ISBN 條碼...");
    const barcodeIsbn = await tryDecodeBarcode(dataUrl);
    if (barcodeIsbn) {
      setStatusText(`偵測到 ISBN 條碼：${barcodeIsbn}`);
      if ("vibrate" in navigator) navigator.vibrate?.(100);
      onIsbnFound(barcodeIsbn, dataUrl, undefined);
      return;
    }

    setStatusText("檢查伺服器端視覺辨識服務...");
    const serverRes = await tryServerOcr(dataUrl, conditionPhoto);
    const condSugg = serverRes?.conditionAnalysis;
    if (condSugg) setConditionSuggestion(condSugg);

    if (serverRes?.structured) {
      setOcrProvider(serverRes.provider);
      setOcrLines(serverRes.lines);
      const st = serverRes.structured;
      const validIsbn = st.isbn13 ? validateISBN(st.isbn13) : null;
      const cleanIsbn13 =
        validIsbn?.valid && validIsbn.isbn13 ? validIsbn.isbn13 : undefined;
      const signals: VisionSignals = {
        series: st.series || null,
        title: st.title,
        levelOrVolume: st.levelOrVolume || null,
        skillFocus: st.skillFocus || null,
        edition: st.edition || null,
        publisher: st.publisher || null,
        isbn: cleanIsbn13 ?? null,
      };
      const autoQuery =
        cleanIsbn13 ||
        [st.series, st.levelOrVolume, st.skillFocus, st.publisher]
          .filter(Boolean)
          .join(" ") ||
        st.title;
      setQuery(autoQuery);
      setPhase("results");
      await searchCandidates(
        autoQuery,
        {
          title: st.title,
          author: st.author,
          publisher: st.publisher,
          edition: st.edition || undefined,
          series: st.series || undefined,
          levelOrVolume: st.levelOrVolume || undefined,
          skillFocus: st.skillFocus || undefined,
          publishYear: st.publishYear ?? new Date().getFullYear(),
          isbn13: cleanIsbn13,
          coverUrl: dataUrl,
          source:
            serverRes.provider === "gemini_vision" ? "gemini_ai" : "catalog_db",
          conditionSuggestion: condSugg,
          visionSignals: signals,
        },
        signals
      );
      return;
    }

    if (serverRes && serverRes.lines.length > 0) {
      setOcrProvider(serverRes.provider);
      setOcrLines(serverRes.lines);
      const textIsbn = extractIsbnFromText(serverRes.lines.join("\n"));
      if (textIsbn) {
        onIsbnFound(textIsbn, dataUrl, condSugg);
        return;
      }
      const q = buildQueryFromLines(serverRes.lines);
      setQuery(q);
      setPhase("results");
      if (q) await searchCandidates(q);
      return;
    }

    await runLocalTesseractFallback(dataUrl, condSugg);
  };

  const handleConditionFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const dataUrl = await downscaleImage(file);
      setConditionPhoto(dataUrl);
    } catch {
      // ignore invalid condition image
    }
  };

  const reset = () => {
    setPhase("idle");
    setPhoto("");
    setConditionPhoto("");
    setConditionSuggestion(undefined);
    setGeminiResult(null);
    setGeminiError(null);
    setCandidates([]);
    setOcrLines([]);
    setQuery("");
    setSearchMessage("");
  };

  return (
    <div className="space-y-4">
      <div id={barcodeHostId} className="hidden" />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={condInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleConditionFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* AI Key 設定列（選填：若伺服器尚未設定 GEMINI_API_KEY 可於此設定） */}
      <div className="rounded-xl border border-[#DCECEF] bg-white px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-[#2B7FA3]" />
              AI 封面與書況影像辨識（Gemini Vision）
              {geminiKey ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  ✓ 已啟用本機自訂 API Key
                </span>
              ) : serverGeminiEnabled || cloudVisionEnabled ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  ✓ 已連結 {cloudVisionEnabled ? "Cloud Vision 以圖搜書" : "共用 AI 金鑰"}
                </span>
              ) : null}
            </span>
            {!geminiKey && (serverGeminiEnabled || cloudVisionEnabled) && (
              <p className="text-[11px] text-emerald-700">
                網站已連結雲端視覺辨識（{cloudVisionEnabled ? "Google Cloud Vision 以圖搜書＋文字擷取" : "Gemini Vision"}），所有使用者皆可直接拍封面辨識。
              </p>
            )}
            {!geminiKey && !serverGeminiEnabled && !cloudVisionEnabled && (
              <p className="text-[11px] text-amber-700">
                輸入本機 Gemini API Key 可啟用高精準度 AI 封面辨識（未設定將退回離線 OCR）。
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowKeyBox((v) => !v)}
            className="inline-flex items-center gap-1 font-bold text-[#2B7FA3] hover:underline"
          >
            <KeyRound className="h-3 w-3" />
            {showKeyBox ? "收起" : geminiKey ? "更換 API Key" : "設定 Gemini API Key"}
          </button>
        </div>
        {showKeyBox && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#DCECEF] pt-2.5">
            <input
              type="password"
              value={geminiKeyDraft}
              onChange={(e) => setGeminiKeyDraft(e.target.value)}
              placeholder="貼上 Gemini API Key (AIza...)"
              className="min-w-[200px] flex-1 rounded-lg border border-[#DCECEF] bg-[#F7FBFC] px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#2B7FA3]"
            />
            <button
              type="button"
              onClick={saveGeminiKey}
              className="rounded-lg bg-[#2B7FA3] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e5bb8]"
            >
              儲存
            </button>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[#2B7FA3] hover:underline"
            >
              取得免費 Key ↗
            </a>
          </div>
        )}
      </div>

      {phase === "idle" && (
        <div className="rounded-2xl border border-dashed border-[#2B7FA3]/40 bg-[#F7FBFC] p-5 text-center sm:p-8">
          <ScanText className="mx-auto h-10 w-10 text-[#2B7FA3]" />
          <p className="mt-2 text-sm font-extrabold text-slate-900">
            拍書本封面或上傳照片，AI 智慧辨識書目與書況
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            支援無條碼封面辨識、書頁書況等級推薦、多區域條碼掃描，並自動比對本站圖鑑、Google Books 與 Open Library。
          </p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-3 text-sm font-bold text-white hover:bg-[#1e5bb8]"
            >
              <Camera className="h-4 w-4" />
              拍攝書本封面
            </button>
            <button
              type="button"
              onClick={() => albumInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCECEF] bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:border-[#2B7FA3]"
            >
              <ImagePlus className="h-4 w-4" />
              從相簿上傳封面
            </button>
            <button
              type="button"
              onClick={() => condInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCECEF] bg-white px-4 py-3 text-xs font-bold text-slate-600 hover:border-[#2B7FA3]"
            >
              <ImagePlus className="h-4 w-4 text-[#2B7FA3]" />
              {conditionPhoto ? "✓ 已附書況照（可更換）" : "加附書頁／書況照（選填）"}
            </button>
          </div>
          {conditionPhoto && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <span>已附加書頁／書況照片，拍攝或上傳封面後將一併由 AI 評估書況等級</span>
              <button
                type="button"
                onClick={() => setConditionPhoto("")}
                className="font-bold text-emerald-900 underline"
              >
                移除
              </button>
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-400">
            小技巧：對準書封大字書名、封底條碼或版權頁拍攝，避免反光與傾斜，辨識率最高。
          </p>
          {searchMessage && (
            <p className="mt-3 text-xs font-semibold text-amber-700">{searchMessage}</p>
          )}
        </div>
      )}

      {phase !== "idle" && (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex shrink-0 flex-col items-center gap-2 sm:w-36">
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo}
                alt="上傳的書本照片"
                className="h-48 w-36 rounded-xl border border-[#DCECEF] object-cover"
              />
            )}
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2B7FA3] hover:underline"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              換一張照片
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            {phase === "processing" && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] px-4 py-10 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-[#2B7FA3]" />
                <p className="text-sm font-bold text-slate-800">{statusText}</p>
                {progress > 0 && progress < 100 && (
                  <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-[#2B7FA3] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {phase === "results" && (
              <>
                {geminiError && (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <div className="flex items-start gap-2 font-bold">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{geminiError}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void runLocalTesseractFallback(photo, conditionSuggestion)}
                        className="rounded-lg bg-white px-3 py-1.5 font-bold text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100"
                      >
                        改用本機 OCR 辨識
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowKeyBox(true)}
                        className="rounded-lg bg-rose-700 px-3 py-1.5 font-bold text-white hover:bg-rose-800"
                      >
                        檢查／更換 API Key
                      </button>
                    </div>
                  </div>
                )}

                {geminiResult ? (
                  <div className="space-y-2 rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-teal-900">
                        <Sparkles className="h-4 w-4 text-teal-600" />
                        ✨ Gemini Vision + Google 搜尋核對結果
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {geminiResult.confidence && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              geminiResult.confidence === "high"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {geminiResult.confidence === "high"
                              ? "高信心核對"
                              : geminiResult.confidence === "medium"
                                ? "中信心・請核對"
                                : "低信心・請手動確認"}
                          </span>
                        )}
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          書況預估：{geminiResult.conditionLevel}
                        </span>
                      </div>
                    </div>
                    {geminiResult.missingReason && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                        ⚠️ 辨識提醒：{geminiResult.missingReason}（未確認之欄位已留空防腦補）
                      </div>
                    )}
                    <dl className="grid gap-1.5 rounded-xl bg-white/80 p-2.5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <dt className="text-[10px] text-slate-400">辨識書名</dt>
                        <dd className="font-bold text-slate-900">{geminiResult.title || "未辨識出書名"}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-slate-400">版次</dt>
                        <dd className="font-semibold text-slate-800">{geminiResult.edition || "未標註"}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-slate-400">作者</dt>
                        <dd className="font-semibold text-slate-800">
                          {geminiResult.authors.length > 0 ? geminiResult.authors.join(" / ") : "未標註"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-slate-400">出版社</dt>
                        <dd className="font-semibold text-slate-800">{geminiResult.publisher || "未標註"}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-slate-400">AI 書況評估</dt>
                        <dd className="font-semibold text-emerald-800">
                          {geminiResult.conditionLevel}（{geminiResult.conditionNote}）
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : (
                  <>
                    {conditionSuggestion && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                        <span className="font-extrabold">
                          ✨ AI 推薦書況：{conditionSuggestion.condition}
                        </span>
                        {conditionSuggestion.notesLevel && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold">
                            {conditionSuggestion.notesLevel}
                          </span>
                        )}
                        {conditionSuggestion.conditionReason && (
                          <p className="mt-0.5 text-[11px] text-emerald-800">
                            {conditionSuggestion.conditionReason}
                          </p>
                        )}
                      </div>
                    )}

                    {ocrLines.length > 0 && (
                      <details className="rounded-xl border border-[#DCECEF] bg-[#F7FBFC] p-3 text-xs">
                        <summary className="cursor-pointer font-bold text-slate-700">
                          辨識到的封面文字（{ocrLines.length} 行{ocrProvider ? ` · ${ocrProvider}` : ""}）
                        </summary>
                        <ul className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-600">
                          {ocrLines.slice(0, 15).map((l, i) => (
                            <li key={i}>{l}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const check = validateISBN(query);
                    if (check.valid && check.isbn13) {
                      onIsbnFound(check.isbn13, photo, conditionSuggestion);
                      return;
                    }
                    void searchCandidates(query);
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    ref={queryInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="修正書名關鍵字或貼上 ISBN 後搜尋"
                    className="min-w-[180px] flex-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2B7FA3] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1e5bb8] disabled:opacity-60"
                  >
                    {searching ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    搜尋
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const text = (await navigator.clipboard.readText()).trim();
                        if (!text) {
                          queryInputRef.current?.focus();
                          return;
                        }
                        setQuery(text);
                        const check = validateISBN(text);
                        if (check.valid && check.isbn13) {
                          onIsbnFound(check.isbn13, photo, conditionSuggestion);
                          return;
                        }
                        void searchCandidates(text);
                      } catch {
                        queryInputRef.current?.focus();
                        setSearchMessage("請在上方欄位長按或按 Ctrl+V 貼上智慧鏡頭複製的書名／ISBN，再點搜尋。");
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-xs font-bold text-[#2B7FA3] hover:border-[#2B7FA3]"
                    title="若使用手機 Google 智慧鏡頭複製了書名或 ISBN，點此一鍵貼上並查詢"
                  >
                    貼上智慧鏡頭文字
                  </button>
                </form>

                {searching ? (
                  <div className="flex items-center gap-2 rounded-xl bg-[#F7FBFC] p-4 text-xs font-semibold text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在比對本站圖鑑與外部書目資料庫...
                  </div>
                ) : candidates.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700">
                      找到 {candidates.length} 筆最相近的書目，請點選確認：
                    </p>
                    {candidates.map((c, idx) => (
                      <button
                        key={`${c.isbn13 ?? c.title}-${idx}`}
                        type="button"
                        onClick={() =>
                          onCandidatePicked(
                            {
                              ...c,
                              conditionSuggestion:
                                c.conditionSuggestion ?? conditionSuggestion,
                            },
                            photo
                          )
                        }
                        className="flex w-full items-center gap-3 rounded-xl border border-[#DCECEF] bg-white p-2.5 text-left transition hover:border-[#2B7FA3] hover:bg-[#F7FBFC]"
                      >
                        <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100">
                          {c.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.coverUrl} alt={c.title} className="h-full w-full object-cover" />
                          ) : (
                            <BookOpen className="h-5 w-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-bold text-slate-900">{c.title}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {[c.author, c.publisher, c.publishYear].filter(Boolean).join(" · ")}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`rounded-full px-1.5 py-0.5 font-bold ${
                                c.source === "verified_cache"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : c.source === "catalog_db" || c.source === "gemini_ai"
                                    ? "bg-teal-100 text-teal-800"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {SOURCE_LABEL[c.source]}
                            </span>
                            {c.isbn13 && <span className="font-mono text-slate-400">ISBN {c.isbn13}</span>}
                            {c.consistency?.hasConflict && (
                              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
                                ⚠ 辨識結果需核對
                              </span>
                            )}
                          </p>
                          {c.consistency?.hasConflict && (
                            <p className="mt-1 text-[10px] font-semibold text-amber-700">
                              {c.consistency.conflictReasons[0]}
                            </p>
                          )}
                        </div>
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-slate-300" />
                      </button>
                    ))}
                  </div>
                ) : (
                  searchMessage && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                      {searchMessage}
                    </p>
                  )
                )}

                <button
                  type="button"
                  onClick={() => onManualWithPhoto(photo, query, conditionSuggestion)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  都不是？用這張照片當封面，直接手動填寫 →
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
