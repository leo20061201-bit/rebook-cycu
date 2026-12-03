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

  // 1. Gemini Vision（最高準確率，直接辨識結構化書目 + 書況等級推薦）
  const geminiKey = clientGeminiKey || process.env.GEMINI_API_KEY;
  let geminiErrorMsg: string | null = null;
  if (geminiKey) {
    try {
      const prompt = [
        "你是大學教科書與二手書平台（中原大學 RE:BOOK）的 AI 辨識專家。請仔細分析附圖（可能是書籍封面、封底、版權頁，或書頁／書況實拍照；若附有兩張圖，請綜合判斷書目與書況），並只回傳純 JSON（不要 markdown code block）：",
        "{",
        '  "series": "教材系列名稱（如 Skillful、Q: Skills for Success，無則空字串）",',
        '  "title": "完整書名（若有中文主書名與英文副書名可保留主書名；若僅拍內頁無法得知書名則空字串）",',
        '  "levelOrVolume": "冊次或級數（如 3、Level 3，無則空字串）",',
        '  "skillFocus": "技能方向（如 Reading and Writing、Listening & Speaking，無則空字串）",',
        '  "author": "作者（多人以 / 分隔，看不出則空字串）",',
        '  "publisher": "出版社（看不出則空字串）",',
        '  "edition": "版次，如 第5版 或 17th Edition（看不出則空字串）",',
        '  "publishYear": 2024,',
        '  "isbn": "13碼或10碼純數字ISBN（看不出則空字串）",',
        '  "condition": "根據封面磨損、摺痕、污漬、書頁筆記與畫線狀況推薦書況等級，只能是 全新、近全新、良好、普通 四者之一",',
        '  "notesLevel": "只能是 無筆記無畫線、少量重點畫線、完整課堂筆記、含考古題／補充講義 四者之一",',
        '  "conditionNotes": "一句簡短繁體中文描述觀察到的書況與筆記（如：書角輕微磨損，內頁有少量螢光筆畫線）",',
        '  "conditionReason": "15~30字繁體中文說明推薦此書況等級的依據",',
        '  "lines": ["圖片中讀到的主要文字行"]',
        "}",
      ].join("\n");

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [{ text: prompt }];
      if (mainImg) parts.push({ inlineData: mainImg });
      if (condImg) parts.push({ inlineData: condImg });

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
                contents: [{ parts }],
                generationConfig: {
                  temperature: 0.1,
                  responseMimeType: "application/json",
                },
              }),
              signal: AbortSignal.timeout(15000),
            }
          );
          if (attempt.ok) {
            res = attempt;
            break;
          }
          geminiErrorMsg = `Gemini (${modelName}) 回傳 ${attempt.status}`;
          if (attempt.status === 400 || attempt.status === 401 || attempt.status === 403) {
            break; // 金鑰無效或無權限，無需重試其他模型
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
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            series?: string;
            title?: string;
            levelOrVolume?: string;
            skillFocus?: string;
            author?: string;
            publisher?: string;
            edition?: string;
            publishYear?: number | string;
            isbn?: string;
            condition?: string;
            notesLevel?: string;
            conditionNotes?: string;
            conditionReason?: string;
            lines?: string[];
          };
          const normIsbn = parsed.isbn ? normalizeIsbn(parsed.isbn) : null;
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

          const structured: StructuredCoverBook | undefined = parsed.title?.trim()
            ? {
                series: (parsed.series ?? "").trim() || undefined,
                title: parsed.title.trim(),
                levelOrVolume: (parsed.levelOrVolume ?? "").trim() || undefined,
                skillFocus: (parsed.skillFocus ?? "").trim() || undefined,
                author: (parsed.author ?? "").trim(),
                publisher: (parsed.publisher ?? "").trim(),
                edition: (parsed.edition ?? "").trim(),
                publishYear:
                  Number(parsed.publishYear) > 1950
                    ? Number(parsed.publishYear)
                    : undefined,
                isbn13: normIsbn?.valid && normIsbn.isbn13 ? normIsbn.isbn13 : undefined,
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
