import { NextRequest, NextResponse } from "next/server";
import { normalizeIsbn } from "@/lib/isbn";

export interface StructuredCoverBook {
  title: string;
  author: string;
  publisher: string;
  edition: string;
  publishYear?: number;
  isbn13?: string;
}

/**
 * POST /api/books/recognize
 * 依序嘗試：
 * 1. Gemini Vision (若設定 GEMINI_API_KEY) — 直接理解封面結構化書名/作者/出版社/ISBN
 * 2. Google Cloud Vision TEXT_DETECTION (若設定 GOOGLE_CLOUD_VISION_API_KEY)
 * 3. 若皆未設定，回傳 ocrAvailable: false，由前端執行高對比預處理 + BarcodeDetector + Tesseract OCR
 */
export async function POST(req: NextRequest) {
  let rawImage = "";
  try {
    const body = (await req.json()) as { imageBase64?: string };
    rawImage = body.imageBase64 ?? "";
  } catch {
    return NextResponse.json({ error: "無效的請求格式" }, { status: 400 });
  }

  const mimeMatch = rawImage.match(/^data:(image\/[a-zA-Z+]+);base64,/);
  const mimeType = mimeMatch?.[1] ?? "image/jpeg";
  const imageBase64 = rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");

  if (!imageBase64) {
    return NextResponse.json({ error: "缺少圖片資料" }, { status: 400 });
  }

  // 1. Gemini Vision（最高準確率，直接辨識結構化書目）
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const prompt = [
        "你是大學教科書與二手書封面辨識專家。請仔細辨識這張書本照片（可能是封面、封底或版權頁），並只回傳純 JSON（不要 markdown code block）：",
        "{",
        '  "title": "完整書名（若有中文主書名與英文副書名可保留主書名）",',
        '  "author": "作者（多人以 / 分隔，看不出則空字串）",',
        '  "publisher": "出版社（看不出則空字串）",',
        '  "edition": "版次，如 第5版 或 17th Edition（看不出則空字串）",',
        '  "publishYear": 2024,',
        '  "isbn": "13碼或10碼純數字ISBN（看不出則空字串）",',
        '  "lines": ["圖片中讀到的主要文字行"]',
        "}",
      ].join("\n");

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: imageBase64 } },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(18000),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            title?: string;
            author?: string;
            publisher?: string;
            edition?: string;
            publishYear?: number | string;
            isbn?: string;
            lines?: string[];
          };
          const normIsbn = parsed.isbn ? normalizeIsbn(parsed.isbn) : null;
          const structured: StructuredCoverBook | undefined = parsed.title?.trim()
            ? {
                title: parsed.title.trim(),
                author: (parsed.author ?? "").trim(),
                publisher: (parsed.publisher ?? "").trim(),
                edition: (parsed.edition ?? "").trim(),
                publishYear:
                  Number(parsed.publishYear) > 1950
                    ? Number(parsed.publishYear)
                    : undefined,
                isbn13: normIsbn?.valid && normIsbn.isbn13 ? normIsbn.isbn13 : undefined,
              }
            : undefined;

          if (structured) {
            return NextResponse.json({
              ocrAvailable: true,
              provider: "gemini_vision",
              structured,
              lines: Array.isArray(parsed.lines)
                ? parsed.lines.filter(Boolean)
                : [structured.title, structured.author, structured.publisher].filter(Boolean),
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

  return NextResponse.json({ ocrAvailable: false, provider: null, lines: [] });
}
