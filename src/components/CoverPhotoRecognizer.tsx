"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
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
import { normalizeIsbn } from "@/lib/isbn";
import type { BookCondition, NotesLevel } from "@/types/rebook";

export interface AiConditionSuggestion {
  condition: BookCondition;
  notesLevel?: NotesLevel;
  conditionNotes?: string;
  conditionReason?: string;
}

export interface CoverCandidate {
  title: string;
  author: string;
  publisher: string;
  publishYear: number;
  isbn13?: string;
  coverUrl?: string;
  source: "catalog_db" | "google_books" | "open_library";
  conditionSuggestion?: AiConditionSuggestion;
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
  catalog_db: "本站圖鑑",
  google_books: "Google Books",
  open_library: "Open Library",
};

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

/** 將圖片縮小為最長邊 1600px 的 JPEG */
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
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [progress, setProgress] = useState(0);
  const [ocrLines, setOcrLines] = useState<string[]>([]);
  const [ocrProvider, setOcrProvider] = useState<string>("");
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const condInputRef = useRef<HTMLInputElement>(null);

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
    extraCandidate?: CoverCandidate
  ) => {
    const trimmed = q.trim();
    if (trimmed.length < 2 && !extraCandidate) {
      setCandidates([]);
      setSearchMessage("辨識到的文字太少，請手動輸入書名關鍵字再搜尋。");
      return;
    }
    setSearching(true);
    setSearchMessage("");
    try {
      const res = await fetch(`/api/books/search?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as {
        candidates: CoverCandidate[];
        message?: string;
      };
      const merged = extraCandidate
        ? [
            extraCandidate,
            ...(data.candidates ?? []).filter(
              (c) =>
                (c.isbn13 && c.isbn13 !== extraCandidate.isbn13) ||
                c.title.toLowerCase() !== extraCandidate.title.toLowerCase()
            ),
          ]
        : (data.candidates ?? []);

      setCandidates(merged);
      if (!merged.length) {
        setSearchMessage(
          data.message ?? "找不到相符書目，可修改關鍵字重新搜尋，或直接手動填寫。"
        );
      }
    } catch {
      setCandidates(extraCandidate ? [extraCandidate] : []);
      if (!extraCandidate) {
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
    };
  } | null> => {
    try {
      const res = await fetch("/api/books/recognize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          conditionImageBase64: condDataUrl || undefined,
          geminiApiKey: geminiKey || undefined,
        }),
      });
      const data = (await res.json()) as {
        ocrAvailable: boolean;
        provider?: string | null;
        lines: string[];
        geminiError?: string | null;
        conditionAnalysis?: AiConditionSuggestion;
        structured?: {
          title: string;
          author: string;
          publisher: string;
          edition: string;
          publishYear?: number;
          isbn13?: string;
        };
      };
      if (data.geminiError && !data.ocrAvailable) {
        setSearchMessage(
          `AI 雲端視覺暫時無法使用（${data.geminiError}），已改用離線辨識；若書名不準請直接於下方輸入書名搜尋。`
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

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSearchMessage("請選擇圖片檔案（JPG / PNG / HEIC）。");
      return;
    }

    setPhase("processing");
    setCandidates([]);
    setOcrLines([]);
    setSearchMessage("");
    setProgress(0);
    setStatusText("正在強化影像畫質...");

    let dataUrl = "";
    try {
      dataUrl = await downscaleImage(file);
    } catch {
      setPhase("idle");
      setSearchMessage("無法讀取這張照片，請換一張再試。");
      return;
    }
    setPhoto(dataUrl);

    // Step A: 多區域條碼偵測
    setStatusText("掃描照片中的 ISBN 條碼...");
    const barcodeIsbn = await tryDecodeBarcode(dataUrl);
    if (barcodeIsbn) {
      setStatusText(`偵測到 ISBN 條碼：${barcodeIsbn}`);
      if ("vibrate" in navigator) navigator.vibrate?.(100);
      let condSugg: AiConditionSuggestion | undefined;
      if (conditionPhoto || geminiKey) {
        setStatusText("條碼已掃描，同步透過 AI 評估書況中...");
        const aiRes = await tryServerOcr(dataUrl, conditionPhoto);
        condSugg = aiRes?.conditionAnalysis;
        if (condSugg) setConditionSuggestion(condSugg);
      }
      onIsbnFound(barcodeIsbn, dataUrl, condSugg);
      return;
    }

    // Step B: 伺服器端 AI Vision / Cloud Vision -> 本地高對比 Tesseract OCR
    setStatusText("AI 辨識封面書目與書況中...");
    const serverRes = await tryServerOcr(dataUrl, conditionPhoto);
    const condSugg = serverRes?.conditionAnalysis;
    if (condSugg) setConditionSuggestion(condSugg);

    if (serverRes?.structured) {
      setOcrProvider(serverRes.provider);
      setOcrLines(serverRes.lines);
      const st = serverRes.structured;
      if (st.isbn13) {
        onIsbnFound(st.isbn13, dataUrl, condSugg);
        return;
      }
      setQuery(st.title);
      setPhase("results");
      await searchCandidates(st.title, {
        title: st.title,
        author: st.author,
        publisher: st.publisher,
        publishYear: st.publishYear ?? new Date().getFullYear(),
        isbn13: st.isbn13,
        coverUrl: dataUrl,
        source: "catalog_db",
        conditionSuggestion: condSugg,
      });
      return;
    }

    let lines: string[] = [];
    if (serverRes) {
      lines = serverRes.lines;
      setOcrProvider(serverRes.provider);
    } else {
      try {
        lines = await runBrowserOcr(dataUrl);
        setOcrProvider("瀏覽器端高對比 Tesseract OCR");
      } catch {
        lines = [];
        setOcrProvider("");
      }
    }
    setOcrLines(lines);

    // Step C: 檢查 OCR 文字內是否直接包含合法 ISBN（如封底或版權頁）
    const textIsbn = extractIsbnFromText(lines.join("\n"));
    if (textIsbn) {
      setStatusText(`從文字中辨識到 ISBN：${textIsbn}`);
      onIsbnFound(textIsbn, dataUrl, condSugg);
      return;
    }

    // Step D: 智慧書名萃取與多來源書目比對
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
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
            <Sparkles className="h-3.5 w-3.5 text-[#2B7FA3]" />
            AI 封面與書況影像辨識（Gemini Vision）
            {geminiKey && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                ✓ 已設定本機 Key
              </span>
            )}
          </span>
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

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void searchCandidates(query);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="修正書名關鍵字後重新搜尋"
                    className="min-w-0 flex-1 rounded-xl border border-[#DCECEF] bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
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
                                c.source === "catalog_db"
                                  ? "bg-teal-100 text-teal-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {SOURCE_LABEL[c.source]}
                            </span>
                            {c.isbn13 && <span className="font-mono text-slate-400">ISBN {c.isbn13}</span>}
                          </p>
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
