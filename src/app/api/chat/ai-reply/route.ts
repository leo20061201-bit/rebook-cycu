import { NextRequest, NextResponse } from "next/server";
import { ChatProductInfo } from "@/types/rebook";

interface AiReplyRequest {
  sellerName: string;
  product?: ChatProductInfo;
  userMessage: string;
  messageType?: "text" | "image" | "product_card";
  recentHistory?: Array<{ senderName: string; content: string }>;
}

function generateSmartFallbackReply({
  sellerName,
  product,
  userMessage,
  messageType,
}: AiReplyRequest): string {
  const msg = userMessage.trim().toLowerCase();
  const itemTitle = product?.title ? `《${product.title}》` : "這件商品";
  const priceText =
    product?.price === 0
      ? "免費贈書（NT$ 0）"
      : product?.price
        ? `NT$ ${product.price}`
        : "";

  if (messageType === "image") {
    return `收到你的圖片囉！沒問題，如果想約看實物或直接面交 ${itemTitle}，跟我說一聲全人村或教學大樓的時間就好～`;
  }

  if (/(還在|還有嗎|賣掉|售出|買|想收|我要)/.test(msg)) {
    return `${itemTitle} 目前還在喔！${
      priceText ? `現在價格是 ${priceText}，` : ""
    }中原校內（全人村、教學大樓或正門口）都可以約面交，你看什麼時候方便？`;
  }

  if (/(書況|幾成|筆記|畫線|劃記|破損|折到|附|光碟|考古)/.test(msg)) {
    return `${itemTitle} 書況保持得不錯，內頁完整沒有缺頁，只有少量重點畫線跟上課筆記，期末複習很實用！需要我再拍內頁給你看嗎？`;
  }

  if (/(便宜|算|議價|折扣|殺價|少一點|多少)/.test(msg)) {
    if (product?.price && product.price > 100) {
      const discounted = Math.max(50, Math.round((product.price - 30) / 10) * 10);
      return `大家都是中原同學，如果這週能在全人村或教學大樓直接面交的話，${itemTitle} 可以算你 NT$ ${discounted} 就好！`;
    }
    return `這個價格已經是幫學弟妹壓到最低的校友優惠價了～校內面交省運費很划算喔！`;
  }

  if (/(面交|地點|哪裡|全人村|教學|活動中心|正門|時間|幾點|今天|明天|週)/.test(msg)) {
    return `我平日中午 12:10–13:00 或下午 17:15 下課後都在學校，全人村 1F 或教學大樓門口都很方便面交，你哪一天比較順路呢？`;
  }

  if (/(謝謝|感謝|好|ok|可以|沒問題|收到)/i.test(msg)) {
    return `好喔沒問題！到時候見，有需要改時間再隨時聊聊跟我說～`;
  }

  if (/(你好|哈囉|嗨|請問|hi|hello)/i.test(msg)) {
    return `哈囉！我是 ${sellerName} 👋 請問是對 ${itemTitle} 有興趣嗎？想問書況、筆記內容或約校內面交時間都可以直接問我！`;
  }

  return `收到你的訊息了！關於 ${itemTitle}，如果有需要確認書況細節或約中原校內面交時間（全人村／教學大樓），隨時都可以告訴我喔 😊`;
}

/**
 * POST /api/chat/ai-reply
 * 產生賣家 AI 模擬回覆（有設定 GEMINI_API_KEY 時使用 Gemini 生成；否則使用智慧情境回覆引擎）
 */
export async function POST(req: NextRequest) {
  let body: AiReplyRequest;
  try {
    body = (await req.json()) as AiReplyRequest;
  } catch {
    return NextResponse.json({ error: "無效的請求格式" }, { status: 400 });
  }

  const sellerName = body.sellerName || "中原賣家";
  const geminiKey = process.env.GEMINI_API_KEY;

  if (geminiKey) {
    try {
      const historyText = (body.recentHistory ?? [])
        .slice(-6)
        .map((m) => `${m.senderName}: ${m.content}`)
        .join("\n");

      const prompt = [
        `你現在正在扮演中原大學（CYCU）校園二手書平台的賣家「${sellerName}」。`,
        body.product
          ? `目前討論的商品是「${body.product.title}」，價格為 ${
              body.product.price === 0 ? "免費贈書" : `NT$ ${body.product.price}`
            }。`
          : "",
        historyText ? `最近對話紀錄：\n${historyText}` : "",
        `買家剛傳來訊息：${
          body.messageType === "image" ? "[買家傳送了一張圖片]" : body.userMessage
        }`,
        "請用親切、簡短、像台灣大學生一樣自然的繁體中文（1～2 句話，最多 80 字）回覆買家，可提及中原校內面交點（全人村、教學大樓、活動中心、正門口）。不要使用 markdown 格式。",
      ]
        .filter(Boolean)
        .join("\n\n");

      for (const modelName of [
        "gemini-3.8-flash",
        "gemini-flash-latest",
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
      ]) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.7, maxOutputTokens: 160 },
              }),
              signal: AbortSignal.timeout(8000),
            }
          );

          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (aiText) {
              return NextResponse.json({ reply: aiText, provider: "gemini" });
            }
          }
        } catch {
          // try next model
        }
      }
    } catch {
      // Fallback to built-in smart simulator
    }
  }

  return NextResponse.json({
    reply: generateSmartFallbackReply(body),
    provider: "smart_simulator",
  });
}
