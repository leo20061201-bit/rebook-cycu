import { NextRequest, NextResponse } from "next/server";
import { normalizeIsbn } from "@/lib/isbn";

export type RecognizedCondition = "全新" | "近全新" | "良好" | "普通";
export type RecognizedNotesLevel =
  | "無筆記無畫線"
  | "少量重點畫線"
  | "完整課堂筆記"
  | "含考古題／補充講義";

export interface AiConditionAnalysis {
  condition: RecognizedCondition;
  notesLevel?: RecognizedNotesLevel;
  conditionNotes?: string;
  conditionReason?: string;
}

export interface StructuredCoverBook {
  series?: string;
  title: string;
  levelOrVolume?: string;
  skillFocus?: string;
  author: string;
  publisher: string;
  edition: string;
  publishYear?: number;
  isbn13?: string;
  language?: string;
  confidence?: "high" | "medium" | "low";
  missingReason?: string;
  condition?: RecognizedCondition;
  notesLevel?: RecognizedNotesLevel;
  conditionNotes?: string;
  conditionReason?: string;
}

const VALID_CONDITIONS: RecognizedCondition[] = ["全新", "近全新", "良好", "普通"];
const VALID_NOTES: RecognizedNotesLevel[] = [
  "無筆記無畫線",
  "少量重點畫線",
  "完整課堂筆記",
  "含考古題／補充講義",
];

function parseDataUrl(raw: string): { mimeType: string; data: string } | null {
  if (!raw) return null;
  const mimeMatch = raw.match(/^data:(image\/[a-zA-Z+]+);base64,/);
  const mimeType = mimeMatch?.[1] ?? "image/jpeg";
  const data = raw.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
  return data ? { mimeType, data } : null;
}

export async function GET() {
  return NextResponse.json({
    serverGeminiEnabled: Boolean(process.env.GEMINI_API_KEY?.trim()),
    cloudVisionEnabled: Boolean(
      process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim() ||
        process.env.GOOGLE_BOOKS_API_KEY?.trim()
    ),
  });
}

/**
 * POST /api/books/recognize
 * 依序嘗試：
 * 1. Gemini Vision (若設定 GEMINI_API_KEY 或前端傳入 geminiApiKey) — 直接辨識書名/作者/出版社/ISBN 與書況等級、筆記程度
 * 2. Google Cloud Vision TEXT_DETECTION (若設定 GOOGLE_CLOUD_VISION_API_KEY)
 * 3. 若皆未設定，回傳 ocrAvailable: false，由前端執行高對比預處理 + BarcodeDetector + Tesseract OCR
 */
export async function POST(req: NextRequest) {
  let rawImage = "";
  let rawConditionImage = "";
  let clientGeminiKey = "";
  try {
    const body = (await req.json()) as {
      imageBase64?: string;
      conditionImageBase64?: string;
      geminiApiKey?: string;
    };
    rawImage = body.imageBase64 ?? "";
    rawConditionImage = body.conditionImageBase64 ?? "";
    clientGeminiKey = (body.geminiApiKey ?? "").trim();
  } catch {
    return NextResponse.json({ error: "無效的請求格式" }, { status: 400 });
  }

  const mainImg = parseDataUrl(rawImage);
  const condImg = parseDataUrl(rawConditionImage);

  if (!mainImg && !condImg) {
    return NextResponse.json({ error: "缺少圖片資料" }, { status: 400 });
  }

  const imageBase64 = mainImg?.data ?? condImg!.data;

  // 1. Gemini Vision（純視覺 JSON 模式 + 多組免費 Key 輪替；若同時已設 Cloud Vision，縮短逾時以確保不卡住後段）
  const visionKey =
    process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim() ||
    process.env.GOOGLE_BOOKS_API_KEY?.trim();
  const rawKeySource = clientGeminiKey || process.env.GEMINI_API_KEY || "";
  const geminiKeys = rawKeySource
    .split(/[,\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  let geminiErrorMsg: string | null = null;
  if (geminiKeys.length > 0) {
    try {
      const systemPrompt = [
        "你是一個精準的台灣大專院校教科書書目辨識助手。請仔細辨識使用者上傳的書籍封面（及選填的書頁／書況）照片中的文字與外觀。",
        "",
        "【執行規則】",
        "1. 視覺提取：精準辨識封面上的系列名、主書名、副標題、冊次／級數、技能方向、作者、譯者、版次（如 10th Edition 或 第五版）、出版社與印製的 ISBN。",
        "2. 嚴格防腦補：若封面反光、模糊或未標示版次／ISBN，請將該欄位填為 null，絕對禁止自行猜測版次或編造 ISBN。",
        "3. 輸出格式：僅輸出合法的 JSON 格式，不要包含任何 Markdown 標記或額外說明文字。",
        "",
        "【JSON 輸出格式】",
        "{",
        '  "series": "教材系列名稱（如 Skillful、Q: Skills for Success，無則 null）",',
        '  "title": "完整主書名（若有副標題請用冒號連接）",',
        '  "levelOrVolume": "冊次或級數（如 3、Level 3，無則 null）",',
        '  "skillFocus": "技能方向（如 Reading and Writing、Listening & Speaking，無則 null）",',
        '  "authors": ["作者1", "作者2"],',
        '  "edition": "版次（例如：10th Edition / 第三版，若無或無法確定填 null）",',
        '  "publisher": "出版社名稱（無法確定填 null）",',
        '  "isbn_13": "若圖片中有清晰印出 ISBN 請填入純數字，否則填 null",',
        '  "language": "繁體中文 / 英文 / 其他",',
        '  "confidence": "high / medium / low",',
        '  "missing_reason": "若 confidence 不是 high，簡短說明原因（例如：封面未標示版次、反光遮擋書名），否則填 null",',
        '  "condition": "根據封面磨損、摺痕、污漬與書頁筆記狀況推薦書況，只能是 全新、近全新、良好、普通 四者之一",',
        '  "notesLevel": "只能是 無筆記無畫線、少量重點畫線、完整課堂筆記、含考古題／補充講義 四者之一",',
        '  "conditionNotes": "一句簡短繁體中文描述觀察到的書況與筆記（15字內）",',
        '  "conditionReason": "15~30字繁體中文說明推薦此書況等級的依據",',
        '  "lines": ["圖片中讀到的主要文字行"]',
        "}",
      ].join("\n");

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];
      if (mainImg) parts.push({ inlineData: mainImg });
      if (condImg) parts.push({ inlineData: condImg });
      parts.push({
        text: "請辨識這本書的封面書目資訊與書況，並嚴格只輸出 JSON。",
      });

      const GEMINI_MODELS = [
        "gemini-2.5-flash",
        "gemini-flash-latest",
        "gemini-2.0-flash",
      ];
      const geminiTimeoutMs = visionKey ? 3500 : 7500;

      let res: Response | null = null;
      outer: for (const activeKey of geminiKeys) {
        for (const modelName of GEMINI_MODELS) {
          try {
            const attempt = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(activeKey)}`,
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
                signal: AbortSignal.timeout(geminiTimeoutMs),
              }
            );
            if (attempt.ok) {
              res = attempt;
              break outer;
            }
            geminiErrorMsg = `Gemini (${modelName}) 回傳 ${attempt.status}`;
            if (attempt.status === 401 || attempt.status === 403 || attempt.status === 429) {
              // 此把 Key 無效或達額度上限，直接切換下一把 Key
              break;
            }
          } catch {
            geminiErrorMsg = `Gemini (${modelName}) 連線逾時`;
          }
        }
      }

      if (res && res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText = (data.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? "")
          .join("\n")
          .replace(/```json|```/gi, "")
          .trim();
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            series?: string | null;
            title?: string | null;
            levelOrVolume?: string | null;
            skillFocus?: string | null;
            authors?: string[];
            author?: string | null;
            publisher?: string | null;
            edition?: string | null;
            publishYear?: number | string | null;
            isbn_13?: string | null;
            isbn?: string | null;
            language?: string | null;
            confidence?: string | null;
            missing_reason?: string | null;
            condition?: string;
            notesLevel?: string;
            conditionNotes?: string;
            conditionReason?: string;
            lines?: string[];
          };
          const rawIsbn = parsed.isbn_13 || parsed.isbn || "";
          const normIsbn =
            rawIsbn && rawIsbn !== "null" ? normalizeIsbn(rawIsbn) : null;
          const condition: RecognizedCondition = VALID_CONDITIONS.includes(
            parsed.condition as RecognizedCondition
          )
            ? (parsed.condition as RecognizedCondition)
            : "良好";
          const notesLevel: RecognizedNotesLevel | undefined = VALID_NOTES.includes(
            parsed.notesLevel as RecognizedNotesLevel
          )
            ? (parsed.notesLevel as RecognizedNotesLevel)
            : undefined;
          const conditionAnalysis: AiConditionAnalysis = {
            condition,
            notesLevel,
            conditionNotes: (parsed.conditionNotes ?? "").trim() || undefined,
            conditionReason: (parsed.conditionReason ?? "").trim() || undefined,
          };

          const authorText = Array.isArray(parsed.authors)
            ? parsed.authors.map((a) => String(a).trim()).filter(Boolean).join(" / ")
            : (parsed.author ?? "").trim();
          const cleanField = (val: string | null | undefined) =>
            val && val !== "null" ? String(val).trim() : "";
          const confVal = cleanField(parsed.confidence);
          const confidence: "high" | "medium" | "low" | undefined =
            confVal === "high" || confVal === "medium" || confVal === "low"
              ? confVal
              : undefined;

          const structured: StructuredCoverBook | undefined = cleanField(parsed.title)
            ? {
                series: cleanField(parsed.series) || undefined,
                title: cleanField(parsed.title),
                levelOrVolume: cleanField(parsed.levelOrVolume) || undefined,
                skillFocus: cleanField(parsed.skillFocus) || undefined,
                author: authorText,
                publisher: cleanField(parsed.publisher),
                edition: cleanField(parsed.edition),
                publishYear:
                  Number(parsed.publishYear) > 1950
                    ? Number(parsed.publishYear)
                    : undefined,
                isbn13: normIsbn?.valid && normIsbn.isbn13 ? normIsbn.isbn13 : undefined,
                language: cleanField(parsed.language) || undefined,
                confidence,
                missingReason: cleanField(parsed.missing_reason) || undefined,
                ...conditionAnalysis,
              }
            : undefined;

          if (structured || conditionAnalysis) {
            return NextResponse.json({
              ocrAvailable: true,
              provider: "gemini_vision",
              structured,
              conditionAnalysis,
              lines: Array.isArray(parsed.lines)
                ? parsed.lines.filter(Boolean)
                : structured
                  ? [structured.title, structured.author, structured.publisher].filter(Boolean)
                  : [],
            });
          }
        }
      }
    } catch {
      // Fallback to next OCR provider
    }
  }

  // 2. Google Cloud Vision TEXT_DETECTION + WEB_DETECTION（文字擷取＋以圖搜書，類似 Google 智慧鏡頭）
  let visionErrorMsg: string | null = null;
  if (visionKey) {
    try {
      const res = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(visionKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requests: [
              {
                image: { content: imageBase64 },
                features: [
                  { type: "TEXT_DETECTION" },
                  { type: "WEB_DETECTION", maxResults: 5 },
                ],
                imageContext: { languageHints: ["zh-Hant", "en"] },
              },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!res.ok) {
        let detail = "";
        try {
          const errJson = (await res.json()) as { error?: { message?: string } };
          detail = errJson.error?.message ?? "";
        } catch {
          // ignore
        }
        visionErrorMsg = `Cloud Vision (${res.status})${detail ? `：${detail}` : ""}`;
      } else {
        const data = (await res.json()) as {
          responses?: Array<{
            fullTextAnnotation?: { text?: string };
            textAnnotations?: Array<{ description?: string }>;
            webDetection?: {
              bestGuessLabels?: Array<{ label?: string }>;
              webEntities?: Array<{ description?: string; score?: number }>;
              pagesWithMatchingImages?: Array<{
                url?: string;
                pageTitle?: string;
              }>;
            };
          }>;
        };
        const first = data.responses?.[0];
        const fullText =
          first?.fullTextAnnotation?.text ??
          first?.textAnnotations?.[0]?.description ??
          "";
        const lines = fullText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        const web = first?.webDetection;
        const cleanPageTitle = (raw?: string) =>
          (raw ?? "")
            .replace(/<[^>]+>/g, "")
            .replace(/\s*[-|｜–]\s*(博客來|誠品線上|三民網路書店|金石堂|天瓏網路書店|敦煌書局|讀冊生活|Amazon\.com|momo購物網).*$/i, "")
            .replace(/^(博客來|誠品線上|天瓏網路書店)\s*[-|｜–]\s*/i, "")
            .trim();

        const bookstorePage = web?.pagesWithMatchingImages?.find((p) =>
          /(books\.com\.tw|eslite|sanmin|kingstone|tenlong|cavesbooks|taaze|amazon)/i.test(
            p.url ?? ""
          )
        );
        const rawWebTitle =
          cleanPageTitle(bookstorePage?.pageTitle) ||
          cleanPageTitle(web?.pagesWithMatchingImages?.[0]?.pageTitle) ||
          (web?.bestGuessLabels?.[0]?.label ?? "").trim();

        const isbnMatch = fullText.replace(/[-\s]/g, "").match(/97[89]\d{10}/);
        const normIsbn = isbnMatch ? normalizeIsbn(isbnMatch[0]) : null;

        const structured: StructuredCoverBook | undefined =
          rawWebTitle.length >= 2
            ? {
                title: rawWebTitle,
                author: "",
                publisher: "",
                edition: "",
                isbn13:
                  normIsbn?.valid && normIsbn.isbn13 ? normIsbn.isbn13 : undefined,
              }
            : undefined;

        if (lines.length > 0 || structured) {
          return NextResponse.json({
            ocrAvailable: true,
            provider: "google_vision",
            structured,
            lines:
              lines.length > 0
                ? lines
                : rawWebTitle
                  ? [rawWebTitle]
                  : [],
          });
        }
      }
    } catch {
      visionErrorMsg = "Cloud Vision 連線逾時";
    }
  }

  return NextResponse.json({
    ocrAvailable: false,
    provider: null,
    lines: [],
    geminiError: geminiErrorMsg,
    visionError: visionErrorMsg,
  });
}
