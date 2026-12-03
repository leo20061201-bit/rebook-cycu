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

  // 1. Gemini Vision + Google Search Grounding（最高準確率，防腦補 + 聯網核對 ISBN-13）
  const geminiKey = clientGeminiKey || process.env.GEMINI_API_KEY;
  let geminiErrorMsg: string | null = null;
  if (geminiKey) {
    try {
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
        '  "series": "教材系列名稱（如 Skillful、Q: Skills for Success，無則 null）",',
        '  "title": "完整主書名（若有副標題請用冒號連接）",',
        '  "levelOrVolume": "冊次或級數（如 3、Level 3，無則 null）",',
        '  "skillFocus": "技能方向（如 Reading and Writing、Listening & Speaking，無則 null）",',
        '  "authors": ["作者1", "作者2"],',
        '  "edition": "版次（例如：10th Edition / 第三版，若無或無法確定填 null）",',
        '  "publisher": "出版社名稱（若無法確定填 null）",',
        '  "isbn_13": "13碼純數字ISBN（核對後填入，若無法確定填 null）",',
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
        text: "請辨識這本書的封面與書況，並透過 Google 搜尋核對正確的書名、版次與 ISBN-13。",
      });

      const GEMINI_MODELS = [
        "gemini-2.5-flash",
        "gemini-3.8-flash",
        "gemini-flash-latest",
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
      ];

      let res: Response | null = null;
      for (const modelName of GEMINI_MODELS) {
        try {
          const attempt = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ parts }],
                tools: [{ googleSearch: {} }],
                generationConfig: {
                  temperature: 0.1,
                },
              }),
              signal: AbortSignal.timeout(18000),
            }
          );
          if (attempt.ok) {
            res = attempt;
            break;
          }
          geminiErrorMsg = `Gemini (${modelName}) 回傳 ${attempt.status}`;
          if (attempt.status === 401 || attempt.status === 403) {
            break; // 金鑰無效或無權限，無需重試其他模型
          }
          // 若模型不支援 googleSearch 工具 (400) 或免費額度受 Search Grounding 限制 (429)，改用無 tools 純視覺辨識備援一次
          if (attempt.status === 400 || attempt.status === 429) {
            const fallbackAttempt = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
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
            if (fallbackAttempt.ok) {
              res = fallbackAttempt;
              break;
            }
            geminiErrorMsg = `Gemini (${modelName}) 回傳 ${fallbackAttempt.status}`;
          }
        } catch {
          geminiErrorMsg = `Gemini (${modelName}) 連線逾時`;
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

  // 2. Google Cloud Vision TEXT_DETECTION
  const visionKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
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
                features: [{ type: "TEXT_DETECTION" }],
                imageContext: { languageHints: ["zh-Hant", "en"] },
              },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          responses?: Array<{
            fullTextAnnotation?: { text?: string };
            textAnnotations?: Array<{ description?: string }>;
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

        if (lines.length > 0) {
          return NextResponse.json({
            ocrAvailable: true,
            provider: "google_vision",
            lines,
          });
        }
      }
    } catch {
      // Fallback to client OCR
    }
  }

  return NextResponse.json({
    ocrAvailable: false,
    provider: null,
    lines: [],
    geminiError: geminiErrorMsg,
  });
}
