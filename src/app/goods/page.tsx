"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useChat } from "@/context/ChatContext";
import { useRebook } from "@/context/RebookContext";
import { AddGoodModal } from "@/components/AddGoodModal";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Info,
  MapPin,
  MessageCircle,
  Package,
  PackagePlus,
  Pencil,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import {
  GOODS,
  GOODS_CATEGORIES,
  GoodItem,
  SELLERS,
  SellerProfile,
  escapeHtml,
  formatGoodsTime,
} from "@/data/mockGoods";

const GOODS_STORAGE_KEY = "rebook-goods-items-v1";
const GOODS_FAVS_STORAGE_KEY = "rebook-goods-favs-v1";

/**
 * 解析目前的 hash 路由：
 * - #goods 或 空字串 -> { view: "home" }
 * - #goods-分類代號 -> { view: "category", catId }
 * - #good-商品編號 -> { view: "detail", goodId }
 * - #seller-賣家編號 -> { view: "seller", sellerId }
 */
type HashRoute =
  | { view: "home" }
  | { view: "category"; catId: string }
  | { view: "detail"; goodId: string }
  | { view: "seller"; sellerId: string }
  | { view: "not_found"; reason: string };

function parseHashRoute(hash: string): HashRoute {
  const clean = hash.replace(/^#/, "").trim();
  if (!clean || clean === "goods") {
    return { view: "home" };
  }
  if (clean.startsWith("goods-")) {
    return { view: "category", catId: clean.slice("goods-".length) };
  }
  if (clean.startsWith("good-")) {
    return { view: "detail", goodId: clean.slice("good-".length) };
  }
  if (clean.startsWith("seller-")) {
    return { view: "seller", sellerId: clean.slice("seller-".length) };
  }
  return { view: "not_found", reason: "網址路徑不存在" };
}

/** 由暱稱首字計算賣家頭像色相 */
function getSellerHue(name: string): number {
  const firstChar = name.charAt(0) || "賣";
  return (firstChar.charCodeAt(0) * 53) % 360;
}

/** 檢舉原因選項 */
const REPORT_REASONS = [
  "疑似詐騙",
  "商品與描述不符",
  "違禁或不當物品",
  "重複或惡意刊登",
  "其他",
] as const;

interface PurchaseApplication {
  place: string;
  method: string;
  noteSafe: string; // 已過 escapeHtml
  submittedAt: string;
}

interface ChatLogItem {
  id: string;
  messageSafe: string; // 已過 escapeHtml
  time: string;
}

interface ReportLogItem {
  id: string;
  reason: string;
  detailSafe: string; // 已過 escapeHtml
  time: string;
}

/** 共用白底膠囊返回按鈕 */
function CapsuleBackButton({
  href,
  label,
  onClick,
}: {
  href?: string;
  label: string;
  onClick?: () => void;
}) {
  const inner = (
    <span
      className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:-translate-x-0.5 sm:text-sm"
      style={{
        background: "var(--card)",
        borderColor: "var(--border)",
        color: "var(--text-main)",
        boxShadow: "0 1px 2px rgba(35,45,61,.06)",
      }}
    >
      <span
        className="flex h-6 w-6 items-center justify-center rounded-full"
        style={{ background: "var(--primary-light)", color: "var(--primary)" }}
      >
        <ArrowLeft className="h-3.5 w-3.5" />
      </span>
      <span>{label}</span>
    </span>
  );

  if (href) {
    if (href.startsWith("#")) {
      return <a href={href}>{inner}</a>;
    }
    return <Link href={href}>{inner}</Link>;
  }
  return (
    <button type="button" onClick={onClick}>
      {inner}
    </button>
  );
}

/** 找不到目標提示元件 */
function NotFoundCard({ message }: { message: string }) {
  return (
    <div
      className="mx-auto max-w-md border-2 border-dashed p-8 text-center"
      style={{
        borderRadius: "28px",
        borderColor: "var(--border)",
        background: "var(--card)",
      }}
    >
      <div
        className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full"
        style={{ background: "var(--primary-light)", color: "var(--primary)" }}
      >
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-extrabold" style={{ color: "var(--text-main)" }}>
        找不到相關內容
      </h2>
      <p className="mt-1 text-sm" style={{ color: "var(--text-sub)" }}>
        {message}
      </p>
      <div className="mt-5 flex justify-center">
        <a
          href="#goods"
          className="inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold text-white transition"
          style={{ background: "var(--primary)" }}
        >
          返回二手好物總覽
        </a>
      </div>
    </div>
  );
}

/** 分類列表 & 賣家頁共用的三欄商品卡片 */
function GoodListCard({
  good,
  catSvg,
}: {
  good: GoodItem;
  catSvg: string;
}) {
  const isSold = good.status === "已售出" || good.qty <= 0;

  return (
    <a
      href={`#good-${good.id}`}
      className="group flex flex-col overflow-hidden border p-2.5 transition duration-200 hover:-translate-y-[3px] sm:p-3"
      style={{
        borderRadius: "28px",
        background: "var(--card)",
        borderColor: "var(--border)",
        boxShadow:
          "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
      }}
    >
      {/* 商品插圖或實拍照片區 */}
      <div
        className="relative aspect-square w-full overflow-hidden rounded-[20px] flex items-center justify-center"
        style={{ background: good.photos[0]?.bg ?? "var(--primary-light)" }}
      >
        {good.imageUrls?.[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={good.imageUrls[0]}
            alt={good.title}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <div
            className="flex h-full w-full max-h-[130px] max-w-[130px] items-center justify-center p-4 [&_svg]:h-full [&_svg]:w-full transition-transform duration-200 group-hover:scale-105"
            dangerouslySetInnerHTML={{ __html: catSvg }}
          />
        )}
        {isSold && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px]">
            <span className="rounded-full bg-white/90 px-3.5 py-1 text-xs font-extrabold text-slate-900 shadow">
              已售出
            </span>
          </div>
        )}
      </div>

      {/* 資訊區 */}
      <div className="flex flex-1 flex-col justify-between gap-2 px-1.5 pb-1 pt-2.5">
        <div>
          <span
            className="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold"
            style={{
              background: isSold ? "#e5e7eb" : "var(--success-bg)",
              color: isSold ? "#4b5563" : "var(--success-text)",
            }}
          >
            {good.cond}
          </span>
          <h3
            className="mt-1.5 line-clamp-2 text-xs font-bold leading-snug sm:text-sm"
            style={{ color: "var(--text-main)" }}
          >
            {good.title}
          </h3>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span
            className="text-sm font-extrabold sm:text-base"
            style={{ color: "var(--primary)", fontFamily: "var(--font-display)" }}
          >
            NT$ {good.price}
          </span>
          <span className="text-[11px]" style={{ color: "var(--text-sub)" }}>
            {isSold ? "已售出" : `剩 ${good.qty} 件`}
          </span>
        </div>
      </div>
    </a>
  );
}

export default function GoodsPage() {
  const router = useRouter();
  const { openConversationWithSeller } = useChat();
  const { profile } = useRebook();
  const [route, setRoute] = useState<HashRoute>({ view: "home" });
  const [goodsList, setGoodsList] = useState<GoodItem[]>(() =>
    GOODS.map((g) => ({ ...g }))
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);

  // 上架／編輯二手好物彈窗
  const [addGoodOpen, setAddGoodOpen] = useState(false);
  const [addGoodDefaultCat, setAddGoodDefaultCat] = useState<string | null>(null);
  const [editingGood, setEditingGood] = useState<GoodItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // 互動記錄（僅存於頁面記憶體）
  const [applications, setApplications] = useState<
    Record<string, PurchaseApplication>
  >({});
  const [chatLogs, setChatLogs] = useState<Record<string, ChatLogItem[]>>({});
  const [reportLogs, setReportLogs] = useState<Record<string, ReportLogItem[]>>(
    {}
  );

  // 頁面內提示訊息（不使用 alert）
  const [notice, setNotice] = useState<{
    text: string;
    tone: "info" | "success" | "warn";
  } | null>(null);

  // 彈窗狀態
  const [contactOpen, setContactOpen] = useState(false);
  const [contactMsg, setContactMsg] = useState("");

  const [buyOpen, setBuyOpen] = useState(false);
  const [buyPlace, setBuyPlace] = useState("");
  const [buyMethod, setBuyMethod] = useState("");
  const [buyNote, setBuyNote] = useState("");

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDetail, setReportDetail] = useState("");

  const persistGoodsToLocalStorage = (list: GoodItem[]) => {
    try {
      window.localStorage.setItem(GOODS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      try {
        const slim = list.map((g, idx) => ({
          ...g,
          imageUrls: idx === 0 ? g.imageUrls?.slice(0, 1) : undefined,
        }));
        window.localStorage.setItem(GOODS_STORAGE_KEY, JSON.stringify(slim));
      } catch {
        try {
          const textOnly = list.map((g) => ({ ...g, imageUrls: undefined }));
          window.localStorage.setItem(GOODS_STORAGE_KEY, JSON.stringify(textOnly));
        } catch {
          // ignore
        }
      }
    }
  };

  // 載入已保存的自訂二手好物與收藏清單，並同步 Supabase 雲端商品
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let localList: GoodItem[] = GOODS.map((g) => ({ ...g }));
      try {
        const rawGoods = window.localStorage.getItem(GOODS_STORAGE_KEY);
        if (rawGoods) {
          const parsed = JSON.parse(rawGoods) as GoodItem[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            localList = parsed;
            setGoodsList(parsed);
          }
        }
        const rawFavs = window.localStorage.getItem(GOODS_FAVS_STORAGE_KEY);
        if (rawFavs) {
          const parsedFavs = JSON.parse(rawFavs) as string[];
          if (Array.isArray(parsedFavs)) {
            setFavoriteIds(parsedFavs);
          }
        }
      } catch {
        // ignore storage read errors
      } finally {
        setStorageReady(true);
      }

      fetch("/api/goods", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { source?: string; goods?: GoodItem[] } | null) => {
          if (data?.source !== "supabase") return;
          const remoteGoods = data.goods ?? [];
          const remoteIds = new Set(remoteGoods.map((g) => g.id));
          const localOnlyCustom = localList.filter(
            (g) => g.id.startsWith("good-custom-") && !remoteIds.has(g.id)
          );
          for (const item of localOnlyCustom) {
            void fetch("/api/goods", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(item),
            }).catch(() => {});
          }
          const seedMap = new Set(GOODS.map((g) => g.id));
          const mergedCustom = [...localOnlyCustom, ...remoteGoods];
          const mergedSeed = GOODS.filter(
            (g) => !mergedCustom.some((c) => c.id === g.id)
          ).map((g) => localList.find((l) => l.id === g.id && seedMap.has(l.id)) ?? g);
          const next = [...mergedCustom, ...mergedSeed];
          setGoodsList(next);
          persistGoodsToLocalStorage(next);
        })
        .catch(() => null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // 異動時自動存檔至 localStorage
  useEffect(() => {
    if (!storageReady) return;
    persistGoodsToLocalStorage(goodsList);
  }, [goodsList, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(
        GOODS_FAVS_STORAGE_KEY,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore
    }
  }, [favoriteIds, storageReady]);

  // 監聽 hash 路由變化
  useEffect(() => {
    const syncHash = () => {
      const next = parseHashRoute(window.location.hash);
      setRoute(next);
      setPhotoIdx(0);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  // 自動隱藏頁面內通知
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const showNotice = (text: string, tone: "info" | "success" | "warn" = "info") => {
    setNotice({ text, tone });
  };

  // 分類快速查詢表
  const categoryMap = useMemo(() => {
    const map = new Map<string, { id: string; name: string; svg: string }>();
    for (const [id, name, svg] of GOODS_CATEGORIES) {
      map.set(id, { id, name, svg });
    }
    return map;
  }, []);

  // 目前頁面資料計算
  const activeGood =
    route.view === "detail"
      ? goodsList.find((g) => g.id === route.goodId) ?? null
      : null;

  const activeCategory =
    route.view === "category"
      ? categoryMap.get(route.catId) ?? null
      : activeGood
        ? categoryMap.get(activeGood.cat) ?? null
        : null;

  const resolveSeller = (sellerId?: string, good?: GoodItem | null): SellerProfile | null => {
    if (!sellerId) return null;
    if (SELLERS[sellerId]) return SELLERS[sellerId];
    const matchedGood = good ?? goodsList.find((g) => g.sellerId === sellerId);
    const name = matchedGood?.sellerName || profile.nickname || "中原同學";
    const dept = matchedGood?.sellerDept || profile.studentLabel || "中原大學";
    return {
      name,
      dept,
      rat: profile.rating || 5.0,
      n: profile.completedTrades || 0,
      done: profile.completedTrades || 0,
      rv: [],
      tx: [],
    };
  };

  const activeSeller =
    route.view === "seller"
      ? resolveSeller(route.sellerId)
      : activeGood
        ? resolveSeller(activeGood.sellerId, activeGood)
        : null;

  const handleSubmitGood = async (good: GoodItem, isEdit: boolean) => {
    setGoodsList((prev) => {
      const next = isEdit
        ? prev.map((item) => (item.id === good.id ? good : item))
        : [good, ...prev];
      persistGoodsToLocalStorage(next);
      return next;
    });
    window.location.hash = `#good-${good.id}`;

    try {
      const res = await fetch("/api/goods", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(good),
      });
      const data = (await res.json().catch(() => null)) as {
        persisted?: boolean;
        error?: string;
      } | null;
      if (data?.persisted) {
        showNotice(
          isEdit
            ? `已更新「${good.title}」並同步至雲端！`
            : `「${good.title}」已上架並同步存檔至雲端！`,
          "success"
        );
        return;
      }
    } catch {
      // fall through to local save notice
    }

    showNotice(
      isEdit
        ? `已更新「${good.title}」（已保存於本機裝置）`
        : `「${good.title}」已上架並保存於本機裝置！`,
      "success"
    );
  };

  const handleDeleteGood = (good: GoodItem) => {
    setGoodsList((prev) => {
      const next = prev.filter((item) => item.id !== good.id);
      persistGoodsToLocalStorage(next);
      return next;
    });
    void fetch(`/api/goods?id=${encodeURIComponent(good.id)}`, {
      method: "DELETE",
    }).catch(() => {});
    setConfirmDeleteId(null);
    showNotice(`已下架並移除「${good.title}」`, "info");
    window.location.hash = `#goods-${good.cat}`;
  };

  /* ── 互動 1：收藏切換（不跳回頁首） ── */
  const handleToggleFavorite = (goodId: string) => {
    const exists = favoriteIds.includes(goodId);
    setFavoriteIds((prev) =>
      exists ? prev.filter((id) => id !== goodId) : [...prev, goodId]
    );
    showNotice(
      exists ? "已取消收藏此商品（僅存於頁面記憶體）" : "♥ 已收藏此商品（僅存於頁面記憶體）",
      exists ? "info" : "success"
    );
  };

  /* ── 互動 2：分享網址 ── */
  const handleShare = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(window.location.href);
      showNotice("已複製目前商品連結到剪貼簿", "success");
    } catch {
      showNotice("無法自動複製，請從網址列手動複製", "warn");
    }
  };

  /* ── 互動 3：檢舉 ── */
  const handleSubmitReport = (e: React.FormEvent, goodId: string) => {
    e.preventDefault();
    if (!reportReason) {
      showNotice("請先選擇檢舉原因再送出", "warn");
      return;
    }
    const detailSafe = escapeHtml(reportDetail.trim());
    const entry: ReportLogItem = {
      id: `rep-${Date.now()}`,
      reason: reportReason,
      detailSafe,
      time: formatGoodsTime(new Date().toISOString()),
    };
    setReportLogs((prev) => ({
      ...prev,
      [goodId]: [entry, ...(prev[goodId] ?? [])],
    }));
    setReportOpen(false);
    setReportReason("");
    setReportDetail("");
    showNotice("已記錄檢舉內容於頁面記憶體（示範：尚未送到管理端）", "info");
  };

  /* ── 互動 4：聯絡賣家 ── */
  const handleSendContact = (e: React.FormEvent, goodId: string) => {
    e.preventDefault();
    const trimmed = contactMsg.trim();
    if (!trimmed) {
      showNotice("訊息不可為空白，請輸入想詢問的內容", "warn");
      return;
    }
    const entry: ChatLogItem = {
      id: `msg-${Date.now()}`,
      messageSafe: escapeHtml(trimmed),
      time: formatGoodsTime(new Date().toISOString()),
    };
    setChatLogs((prev) => ({
      ...prev,
      [goodId]: [...(prev[goodId] ?? []), entry],
    }));
    setContactMsg("");
    setContactOpen(false);
    showNotice("已將訊息記錄於頁面記憶體（示範：尚未串接即時聊天）", "info");
  };

  /* ── 互動 5：開啟與送出購買申請 ── */
  const handleOpenBuyModal = (good: GoodItem) => {
    if (good.status === "已售出" || good.qty <= 0) {
      showNotice("此商品已售出，無法購買", "warn");
      return;
    }
    setBuyPlace(good.place[0] ?? "");
    setBuyMethod(good.methods[0] ?? "");
    setBuyNote("");
    setBuyOpen(true);
  };

  const handleSubmitBuy = (e: React.FormEvent, good: GoodItem) => {
    e.preventDefault();
    if (good.status === "已售出" || good.qty <= 0) {
      showNotice("此商品已售出，無法購買", "warn");
      setBuyOpen(false);
      return;
    }
    const app: PurchaseApplication = {
      place: buyPlace || good.place[0] || "校園面交",
      method: buyMethod || good.methods[0] || "校園面交",
      noteSafe: escapeHtml(buyNote.trim()),
      submittedAt: formatGoodsTime(new Date().toISOString()),
    };
    setApplications((prev) => ({ ...prev, [good.id]: app }));
    setBuyOpen(false);
    showNotice("已送出購買申請（示範：尚未串接付款與資料庫）", "success");
  };

  /* ── 互動 6：模擬賣家確認成交 ── */
  const handleSimulateDeal = (goodId: string) => {
    let becameSoldOut = false;
    setGoodsList((prev) =>
      prev.map((item) => {
        if (item.id !== goodId) return item;
        if (item.status === "已售出" || item.qty <= 0) return item;
        const nextQty = Math.max(0, item.qty - 1);
        const nextStatus = nextQty === 0 ? "已售出" : item.status;
        if (nextQty === 0) becameSoldOut = true;
        return { ...item, qty: nextQty, status: nextStatus };
      })
    );

    if (becameSoldOut) {
      showNotice("商品已售出，不再接受購買申請", "warn");
    } else {
      setApplications((prev) => {
        const next = { ...prev };
        delete next[goodId];
        return next;
      });
      showNotice("已模擬賣家確認成交，商品數量已扣減 1 件", "success");
    }
  };

  return (
    <div
      className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 sm:py-8"
      style={{ color: "var(--text-main)" }}
    >
      {/* 頁面內即時提示條 */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-full border px-4 py-2.5 text-xs font-bold shadow-lg sm:bottom-6 sm:text-sm"
          style={
            notice.tone === "success"
              ? { background: "var(--success-bg)", color: "var(--success-text)", borderColor: "#b8d4b0" }
              : notice.tone === "warn"
                ? { background: "var(--tip-bg)", color: "var(--tip-text)", borderColor: "#e1cbb2" }
                : { background: "var(--primary-light)", color: "var(--primary)", borderColor: "#c5d8f6" }
          }
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="關閉提示"
            className="rounded-full p-0.5 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════
          視圖 1：分類總覽頁 (#goods)
      ══════════════════════════════════════════ */}
      {route.view === "home" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CapsuleBackButton href="/" label="回首頁" />
            <button
              type="button"
              onClick={() => {
                setEditingGood(null);
                setAddGoodDefaultCat(null);
                setAddGoodOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1e5bb8] sm:text-sm"
            >
              <PackagePlus className="h-4 w-4" />
              上架二手好物
            </button>
          </div>

          <div className="space-y-1.5">
            <h1
              className="text-2xl font-extrabold sm:text-3xl"
              style={{ fontFamily: "var(--font-display)", color: "var(--text-main)" }}
            >
              二手好物
            </h1>
            <p className="text-sm" style={{ color: "var(--text-sub)" }}>
              文具、計算機、宿舍用品與更多校園生活好物，點擊分類查看現貨或右上角直接上架。
            </p>
          </div>

          {/* 三欄網格（手機也維持三欄，縮小圓角、文字與間距） */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-5">
            {GOODS_CATEGORIES.map(([id, name, svg]) => {
              const catCount = goodsList.filter((g) => g.cat === id).length;
              return (
                <a
                  key={id}
                  href={`#goods-${id}`}
                  className="group block transition duration-200 hover:-translate-y-[3px]"
                >
                  <div
                    className="relative aspect-square w-full overflow-hidden border p-[14%] flex items-center justify-center rounded-[18px] sm:rounded-[28px] bg-white"
                    style={{
                      borderColor: "var(--border)",
                      boxShadow:
                        "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                    }}
                  >
                    <div
                      className="flex h-full w-full items-center justify-center [&_svg]:h-full [&_svg]:w-full transition-transform duration-200 group-hover:scale-105"
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                    {catCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-[#E8F5F8] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2B7FA3] sm:right-2.5 sm:top-2.5 sm:px-2">
                        {catCount} 件
                      </span>
                    )}
                  </div>
                  <p
                    className="mt-1.5 text-center text-xs font-bold sm:mt-2.5 sm:text-base"
                    style={{ color: "var(--text-main)" }}
                  >
                    {name}
                  </p>
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          視圖 2：分類商品列表頁 (#goods-分類代號)
      ══════════════════════════════════════════ */}
      {route.view === "category" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CapsuleBackButton href="#goods" label="返回二手好物" />
            <button
              type="button"
              onClick={() => {
                setEditingGood(null);
                setAddGoodDefaultCat(activeCategory?.id ?? null);
                setAddGoodOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1e5bb8] sm:text-sm"
            >
              <PackagePlus className="h-4 w-4" />
              上架{activeCategory ? activeCategory.name : "二手好物"}
            </button>
          </div>

          {!activeCategory ? (
            <NotFoundCard message={`找不到分類「${route.catId}」，請從分類總覽重新選擇。`} />
          ) : (
            (() => {
              const catGoods = goodsList.filter((g) => g.cat === activeCategory.id);
              return (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <h1
                      className="text-2xl font-extrabold sm:text-3xl"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {activeCategory.name}
                    </h1>
                    <span className="text-sm font-bold" style={{ color: "var(--text-sub)" }}>
                      共 {catGoods.length} 件商品
                    </span>
                  </div>

                  {catGoods.length === 0 ? (
                    <div
                      className="mx-auto max-w-lg border-2 border-dashed p-8 text-center"
                      style={{
                        borderRadius: "28px",
                        borderColor: "var(--border)",
                        background: "var(--card)",
                      }}
                    >
                      <div
                        className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full p-3 [&_svg]:h-full [&_svg]:w-full"
                        style={{ background: "var(--primary-light)" }}
                        dangerouslySetInnerHTML={{ __html: activeCategory.svg }}
                      />
                      <h2 className="text-lg font-extrabold" style={{ color: "var(--text-main)" }}>
                        目前尚無商品
                      </h2>
                      <p className="mt-1 text-sm" style={{ color: "var(--text-sub)" }}>
                        「{activeCategory.name}」目前還沒有同學上架二手商品，歡迎稍後再來逛逛。
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGood(null);
                            setAddGoodDefaultCat(activeCategory.id);
                            setAddGoodOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold text-white"
                          style={{ background: "var(--primary)" }}
                        >
                          <PackagePlus className="h-4 w-4" />
                          成為第一位上架者
                        </button>
                        <a
                          href="#goods"
                          className="inline-flex items-center justify-center rounded-xl border px-5 py-2.5 text-sm font-bold"
                          style={{ borderColor: "var(--border)", color: "var(--text-main)" }}
                        >
                          瀏覽其他分類
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5">
                      {catGoods.map((good) => (
                        <GoodListCard
                          key={good.id}
                          good={good}
                          catSvg={activeCategory.svg}
                        />
                      ))}
                    </div>
                  )}
                </>
              );
            })()
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          視圖 3：商品詳細頁 (#good-商品編號)
      ══════════════════════════════════════════ */}
      {route.view === "detail" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CapsuleBackButton
              href={activeGood ? `#goods-${activeGood.cat}` : "#goods"}
              label={
                activeCategory ? `返回${activeCategory.name}` : "返回二手好物"
              }
            />
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              示範原型：所有互動僅存於頁面記憶體，重整後還原
            </span>
          </div>

          {!activeGood || !activeCategory ? (
            <NotFoundCard message={`找不到編號為「${route.goodId}」的商品。`} />
          ) : (
            (() => {
              const isSold = activeGood.status === "已售出" || activeGood.qty <= 0;
              const isFav = favoriteIds.includes(activeGood.id);
              const currentApp = applications[activeGood.id];
              const goodChats = chatLogs[activeGood.id] ?? [];
              const goodReports = reportLogs[activeGood.id] ?? [];
              const safePhotoIdx =
                activeGood.photos.length > 0
                  ? photoIdx % activeGood.photos.length
                  : 0;
              const currentPhoto = activeGood.photos[safePhotoIdx] ?? {
                bg: "var(--primary-light)",
                sc: 1,
                rot: 0,
              };
              const seller = activeSeller;
              const sellerHue = seller ? getSellerHue(seller.name) : 210;

              return (
                <>
                  {/* 上半部：左照片、右資訊 */}
                  <div className="grid gap-6 md:grid-cols-2 md:items-start">
                    {/* 照片區 */}
                    <div className="space-y-3">
                      <div
                        className={`relative aspect-square w-full overflow-hidden border flex items-center justify-center ${
                          activeGood.imageUrls?.[safePhotoIdx] ? "" : "p-8"
                        }`}
                        style={{
                          borderRadius: "28px",
                          borderColor: "var(--border)",
                          background: currentPhoto.bg,
                          boxShadow:
                            "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                        }}
                      >
                        {activeGood.imageUrls?.[safePhotoIdx] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={activeGood.imageUrls[safePhotoIdx]}
                            alt={`${activeGood.title} 照片 ${safePhotoIdx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-4/5 w-4/5 items-center justify-center [&_svg]:h-full [&_svg]:w-full transition-transform duration-200"
                            style={{
                              transform: `scale(${currentPhoto.sc}) rotate(${currentPhoto.rot}deg)`,
                            }}
                            dangerouslySetInnerHTML={{ __html: activeCategory.svg }}
                          />
                        )}

                        {/* 已售出半透明遮罩 */}
                        {isSold && (
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px]">
                            <span className="rounded-full bg-white/95 px-6 py-2 text-lg font-extrabold text-slate-900 shadow-lg">
                              已售出
                            </span>
                          </div>
                        )}

                        {/* 左右切換箭頭（循環） */}
                        {activeGood.photos.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoIdx(
                                  (safePhotoIdx - 1 + activeGood.photos.length) %
                                    activeGood.photos.length
                                )
                              }
                              aria-label="上一張示範圖"
                              className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow transition hover:bg-white"
                            >
                              <ChevronLeft className="h-5 w-5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoIdx(
                                  (safePhotoIdx + 1) % activeGood.photos.length
                                )
                              }
                              aria-label="下一張示範圖"
                              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow transition hover:bg-white"
                            >
                              <ChevronRight className="h-5 w-5" />
                            </button>
                          </>
                        )}

                        {/* 右下角標示 */}
                        <span className="absolute bottom-3 right-3 rounded-full bg-slate-900/65 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                          第 {safePhotoIdx + 1} 張／共 {activeGood.photos.length} 張・
                          {activeGood.imageUrls?.[safePhotoIdx] ? "實拍照片" : "分類插圖"}
                        </span>
                      </div>

                      {/* 縮圖列 */}
                      {activeGood.photos.length > 1 && (
                        <div className="flex flex-wrap gap-2.5">
                          {activeGood.photos.map((ph, idx) => {
                            const selected = idx === safePhotoIdx;
                            const realImg = activeGood.imageUrls?.[idx];
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setPhotoIdx(idx)}
                                aria-label={`切換至第 ${idx + 1} 張圖片`}
                                className={`h-16 w-16 overflow-hidden rounded-2xl border transition ${
                                  realImg ? "" : "p-2"
                                } ${
                                  selected
                                    ? "ring-2 ring-[#1e5bb8] border-[#1e5bb8]"
                                    : "opacity-75 hover:opacity-100"
                                }`}
                                style={{
                                  background: ph.bg,
                                  borderColor: selected ? "var(--primary)" : "var(--border)",
                                }}
                              >
                                {realImg ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={realImg}
                                    alt={`縮圖 ${idx + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className="flex h-full w-full items-center justify-center [&_svg]:h-full [&_svg]:w-full"
                                    style={{
                                      transform: `scale(${ph.sc}) rotate(${ph.rot}deg)`,
                                    }}
                                    dangerouslySetInnerHTML={{ __html: activeCategory.svg }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 右側基本資訊與操作 */}
                    <div
                      className="space-y-5 border p-5 sm:p-6"
                      style={{
                        borderRadius: "28px",
                        background: "var(--card)",
                        borderColor: "var(--border)",
                        boxShadow:
                          "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                      }}
                    >
                      {/* 標籤列 */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-full px-3 py-1 text-xs font-bold"
                          style={{ background: "var(--primary-light)", color: "var(--primary)" }}
                        >
                          {activeCategory.name}
                        </span>
                        <span
                          className="rounded-full px-3 py-1 text-xs font-bold"
                          style={{
                            background: isSold ? "#e5e7eb" : "var(--success-bg)",
                            color: isSold ? "#4b5563" : "var(--success-text)",
                          }}
                        >
                          {isSold ? "已售出" : "販售中"}
                        </span>
                        <span
                          className="rounded-full border px-3 py-1 text-xs font-bold"
                          style={{ borderColor: "var(--border)", color: "var(--text-sub)" }}
                        >
                          {activeGood.cond}
                        </span>
                      </div>

                      {/* 名稱與價格 */}
                      <div className="space-y-2">
                        <h1 className="text-xl font-extrabold leading-snug sm:text-2xl">
                          {activeGood.title}
                        </h1>
                        <p
                          className="text-3xl font-extrabold sm:text-4xl"
                          style={{ color: "var(--primary)", fontFamily: "var(--font-display)" }}
                        >
                          NT$ {activeGood.price}
                        </p>
                      </div>

                      {/* 資訊列表 */}
                      <dl
                        className="grid grid-cols-2 gap-3 rounded-2xl p-4 text-xs sm:text-sm"
                        style={{ background: "var(--bg)" }}
                      >
                        <div>
                          <dt style={{ color: "var(--text-sub)" }}>商品成色</dt>
                          <dd className="font-bold mt-0.5">{activeGood.cond}</dd>
                        </div>
                        <div>
                          <dt style={{ color: "var(--text-sub)" }}>商品數量</dt>
                          <dd className="font-bold mt-0.5">{activeGood.qty} 件</dd>
                        </div>
                        <div>
                          <dt style={{ color: "var(--text-sub)" }}>商品分類</dt>
                          <dd className="font-bold mt-0.5">{activeCategory.name}</dd>
                        </div>
                        <div>
                          <dt style={{ color: "var(--text-sub)" }}>上架時間</dt>
                          <dd className="font-bold mt-0.5">
                            {formatGoodsTime(activeGood.created)}
                          </dd>
                        </div>
                      </dl>

                      {/* 主要操作按鈕 */}
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={async () => {
                            const sellerName = seller?.name ?? "中原賣家";
                            const conv = await openConversationWithSeller({
                              seller: {
                                id: activeGood.sellerId,
                                name: sellerName,
                                avatar: sellerName.charAt(0),
                              },
                              product: {
                                id: activeGood.id,
                                title: activeGood.title,
                                price: activeGood.price,
                                url: `/goods#good-${activeGood.id}`,
                              },
                            });
                            if (conv) {
                              router.push(`/chat?roomId=${encodeURIComponent(conv.id)}`);
                            } else {
                              setContactOpen(true);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] px-4 py-3 text-sm font-bold transition hover:opacity-90"
                          style={{
                            background: "#fff",
                            borderColor: "var(--primary)",
                            color: "var(--primary)",
                          }}
                        >
                          <MessageCircle className="h-4 w-4" />
                          聊聊
                        </button>

                        <button
                          type="button"
                          disabled={isSold || Boolean(currentApp)}
                          onClick={() => handleOpenBuyModal(activeGood)}
                          className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-55"
                          style={{ background: "var(--primary)" }}
                        >
                          <ShoppingBag className="h-4 w-4" />
                          {isSold
                            ? "已售出"
                            : currentApp
                              ? "已送出申請"
                              : "我要購買"}
                        </button>
                      </div>

                      {/* 已送出購買申請的摘要與模擬成交 */}
                      {currentApp && (
                        <div
                          className="space-y-2.5 rounded-2xl border p-4 text-xs sm:text-sm"
                          style={{
                            background: "var(--primary-light)",
                            borderColor: "#c5d8f6",
                          }}
                        >
                          <div className="flex items-center justify-between font-bold" style={{ color: "var(--primary)" }}>
                            <span>購買申請內容（頁面記憶體）</span>
                            <span>{currentApp.submittedAt}</span>
                          </div>
                          <p>地點：{currentApp.place}</p>
                          <p>方式：{currentApp.method}</p>
                          {currentApp.noteSafe && (
                            <p>
                              給賣家的話：
                              <span
                                dangerouslySetInnerHTML={{ __html: currentApp.noteSafe }}
                              />
                            </p>
                          )}
                          {!isSold && (
                            <button
                              type="button"
                              onClick={() => handleSimulateDeal(activeGood.id)}
                              className="w-full rounded-xl px-4 py-2 text-xs font-extrabold transition"
                              style={{
                                background: "var(--amber)",
                                color: "var(--amber-text)",
                              }}
                            >
                              模擬：賣家確認成交
                            </button>
                          )}
                        </div>
                      )}

                      {/* 膠囊功能列：收藏、分享、檢舉 */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(activeGood.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
                          style={
                            isFav
                              ? {
                                  background: "#fdeef2",
                                  borderColor: "#f3c1cd",
                                  color: "var(--coral)",
                                }
                              : {
                                  background: "var(--card)",
                                  borderColor: "var(--border)",
                                  color: "var(--text-sub)",
                                }
                          }
                        >
                          <Heart
                            className="h-3.5 w-3.5"
                            style={isFav ? { fill: "var(--coral)" } : {}}
                          />
                          {isFav ? "♥ 已收藏" : "收藏"}
                        </button>

                        <button
                          type="button"
                          onClick={handleShare}
                          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
                          style={{
                            background: "var(--card)",
                            borderColor: "var(--border)",
                            color: "var(--text-sub)",
                          }}
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          分享
                        </button>

                        <button
                          type="button"
                          onClick={() => setReportOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
                          style={{
                            background: "var(--card)",
                            borderColor: "var(--border)",
                            color: "var(--error)",
                          }}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          檢舉
                        </button>

                        {activeGood.id.startsWith("good-custom-") && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGood(activeGood);
                                setAddGoodDefaultCat(activeGood.cat);
                                setAddGoodOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                              style={{
                                background: "var(--card)",
                                borderColor: "var(--border)",
                                color: "var(--text-main)",
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              編輯商品
                            </button>

                            {confirmDeleteId === activeGood.id ? (
                              <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs">
                                <span className="font-bold text-rose-800">確定刪除？</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGood(activeGood)}
                                  className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
                                >
                                  確認
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(activeGood.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                刪除商品
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {/* 已記錄的聯絡訊息或檢舉提示（記憶體回饋） */}
                      {(goodChats.length > 0 || goodReports.length > 0) && (
                        <div
                          className="space-y-2 rounded-2xl border p-3.5 text-xs"
                          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                        >
                          {goodChats.map((c) => (
                            <p key={c.id}>
                              <span className="font-bold" style={{ color: "var(--primary)" }}>
                                [已記錄給賣家 {c.time}]
                              </span>{" "}
                              <span dangerouslySetInnerHTML={{ __html: c.messageSafe }} />
                            </p>
                          ))}
                          {goodReports.map((r) => (
                            <p key={r.id} style={{ color: "var(--error)" }}>
                              <span className="font-bold">[已記錄檢舉 {r.time}]</span>{" "}
                              原因：{r.reason}
                              {r.detailSafe && (
                                <>
                                  {" — "}
                                  <span dangerouslySetInnerHTML={{ __html: r.detailSafe }} />
                                </>
                              )}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 下方分區卡片 */}
                  <div className="grid gap-5 md:grid-cols-3">
                    {/* 商品描述 */}
                    <section
                      className="space-y-3 border p-5 md:col-span-2"
                      style={{
                        borderRadius: "28px",
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <h2 className="text-base font-extrabold">商品描述</h2>
                      <div className="space-y-2.5 text-sm">
                        <div>
                          <span className="font-bold" style={{ color: "var(--text-sub)" }}>
                            使用時間：
                          </span>
                          <span>{activeGood.u}</span>
                        </div>
                        <div>
                          <span className="font-bold" style={{ color: "var(--text-sub)" }}>
                            功能及使用情況：
                          </span>
                          <span>{activeGood.f}</span>
                        </div>
                        <div>
                          <span className="font-bold" style={{ color: "var(--text-sub)" }}>
                            外觀狀況：
                          </span>
                          <span>{activeGood.a}</span>
                        </div>
                        <div
                          className="rounded-2xl p-3 text-xs sm:text-sm"
                          style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
                        >
                          <span className="font-bold">提醒買家：</span>
                          {activeGood.n}
                        </div>
                      </div>
                    </section>

                    {/* 交易資訊 + 賣家資訊 */}
                    <div className="space-y-5">
                      <section
                        className="space-y-3 border p-5"
                        style={{
                          borderRadius: "28px",
                          background: "var(--card)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <h2 className="text-base font-extrabold">交易資訊</h2>
                        <div className="space-y-2 text-xs sm:text-sm">
                          <div className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
                            <div>
                              <p className="font-bold">交易地點</p>
                              <p style={{ color: "var(--text-sub)" }}>
                                {activeGood.place.join("、")}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2">
                            <Truck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
                            <div>
                              <p className="font-bold">交易方式</p>
                              <p style={{ color: "var(--text-sub)" }}>
                                {activeGood.methods.join("、")}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2">
                            <Package className="mt-0.5 h-4 w-4 shrink-0" style={{ color: isSold ? "var(--error)" : "var(--success)" }} />
                            <div>
                              <p className="font-bold">購買狀態</p>
                              <p
                                className="font-bold"
                                style={{ color: isSold ? "var(--error)" : "var(--success)" }}
                              >
                                {isSold ? "已售出，無法購買" : "可以購買"}
                              </p>
                            </div>
                          </div>
                        </div>
                      </section>

                      {/* 賣家資訊（整張卡是連結） */}
                      {seller && (
                        <a
                          href={`#seller-${activeGood.sellerId}`}
                          className="block border p-5 transition duration-200 hover:-translate-y-[3px]"
                          style={{
                            borderRadius: "28px",
                            background: "var(--card)",
                            borderColor: "var(--border)",
                            boxShadow:
                              "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                          }}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <h2 className="text-base font-extrabold">賣家資訊</h2>
                            <span
                              className="text-[11px] font-semibold"
                              style={{ color: "var(--text-sub)" }}
                            >
                              查看賣家頁 →
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-white"
                              style={{ background: `hsl(${sellerHue} 52% 45%)` }}
                            >
                              {seller.name.charAt(0)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-extrabold">{seller.name}</p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--text-sub)" }}>
                                <span className="inline-flex items-center gap-0.5 font-bold" style={{ color: "#d97706" }}>
                                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                  {seller.rat.toFixed(1)}
                                </span>
                                <span>({seller.n} 則評價)</span>
                                <span>・已完成 {seller.done} 筆</span>
                              </div>
                            </div>
                          </div>
                          <p className="mt-2.5 text-[11px]" style={{ color: "var(--text-sub)" }}>
                            賣家資料為示範資料
                          </p>
                        </a>
                      )}
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          視圖 4：賣家個人頁 (#seller-賣家編號)
      ══════════════════════════════════════════ */}
      {route.view === "seller" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CapsuleBackButton
              label="返回上一頁"
              onClick={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  window.location.hash = "#goods";
                }
              }}
            />
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              賣家資料與評價為示範資料
            </span>
          </div>

          {!activeSeller ? (
            <NotFoundCard message={`找不到賣家「${route.sellerId}」。`} />
          ) : (
            (() => {
              const sellerHue = getSellerHue(activeSeller.name);
              const sellerGoods = goodsList.filter(
                (g) => g.sellerId === route.sellerId
              );

              return (
                <>
                  {/* 頂部賣家卡片 */}
                  <section
                    className="flex flex-col gap-4 border p-6 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                      borderRadius: "30px",
                      background: "var(--card)",
                      borderColor: "var(--border)",
                      boxShadow:
                        "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                    }}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-2xl font-extrabold text-white shadow-sm"
                        style={{ background: `hsl(${sellerHue} 52% 45%)` }}
                      >
                        {activeSeller.name.charAt(0)}
                      </div>
                      <div>
                        <h1
                          className="text-xl font-extrabold sm:text-2xl"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          {activeSeller.name}
                        </h1>
                        <p className="text-sm" style={{ color: "var(--text-sub)" }}>
                          {activeSeller.dept}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <div
                        className="rounded-2xl px-4 py-2.5 text-center"
                        style={{ background: "var(--primary-light)" }}
                      >
                        <p className="text-[11px] font-semibold" style={{ color: "var(--text-sub)" }}>
                          平均星數
                        </p>
                        <p
                          className="inline-flex items-center gap-1 text-lg font-extrabold"
                          style={{ color: "var(--primary)", fontFamily: "var(--font-display)" }}
                        >
                          <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                          {activeSeller.rat.toFixed(1)}
                          <span className="text-xs font-medium" style={{ color: "var(--text-sub)" }}>
                            ({activeSeller.n})
                          </span>
                        </p>
                      </div>
                      <div
                        className="rounded-2xl px-4 py-2.5 text-center"
                        style={{ background: "var(--success-bg)" }}
                      >
                        <p className="text-[11px] font-semibold" style={{ color: "var(--success-text)" }}>
                          完成交易
                        </p>
                        <p
                          className="text-lg font-extrabold"
                          style={{ color: "var(--success-text)", fontFamily: "var(--font-display)" }}
                        >
                          {activeSeller.done} 筆
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 近期評價 & 交易紀錄 */}
                  <div className="grid gap-5 md:grid-cols-2">
                    <section
                      className="space-y-3 border p-5"
                      style={{
                        borderRadius: "28px",
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <h2 className="text-base font-extrabold">近期評價</h2>
                      <div className="space-y-3">
                        {activeSeller.rv.map(([reviewer, stars, comment, date], idx) => (
                          <div
                            key={idx}
                            className="rounded-2xl p-3.5 text-sm"
                            style={{ background: "var(--bg)" }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{reviewer}</span>
                              <span className="text-xs" style={{ color: "var(--text-sub)" }}>
                                {date}
                              </span>
                            </div>
                            <div className="my-1 flex items-center gap-0.5">
                              {Array.from({ length: 5 }).map((_, sIdx) => (
                                <Star
                                  key={sIdx}
                                  className={`h-3.5 w-3.5 ${
                                    sIdx < stars
                                      ? "fill-amber-400 text-amber-400"
                                      : "text-slate-300"
                                  }`}
                                />
                              ))}
                            </div>
                            <p className="text-xs sm:text-sm" style={{ color: "var(--text-sub)" }}>
                              {comment}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section
                      className="space-y-3 border p-5"
                      style={{
                        borderRadius: "28px",
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <h2 className="text-base font-extrabold">交易紀錄</h2>
                      <div className="space-y-2.5">
                        {activeSeller.tx.map(([title, price, date], idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 rounded-2xl p-3.5 text-sm"
                            style={{ background: "var(--bg)" }}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold">{title}</p>
                              <p className="text-xs" style={{ color: "var(--text-sub)" }}>
                                {date}
                              </p>
                            </div>
                            <span
                              className="shrink-0 font-extrabold"
                              style={{ color: "var(--primary)", fontFamily: "var(--font-display)" }}
                            >
                              NT$ {price}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  {/* 在售／上架商品 */}
                  <section className="space-y-4">
                    <h2
                      className="text-xl font-extrabold"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      該賣家的商品
                    </h2>
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5">
                      {sellerGoods.map((good) => {
                        const cat = categoryMap.get(good.cat);
                        return (
                          <GoodListCard
                            key={good.id}
                            good={good}
                            catSvg={cat?.svg ?? ""}
                          />
                        );
                      })}
                    </div>
                  </section>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* 找不到視圖 */}
      {route.view === "not_found" && (
        <div className="space-y-6">
          <CapsuleBackButton href="#goods" label="返回二手好物" />
          <NotFoundCard message={route.reason} />
        </div>
      )}

      {/* ══════════════════════════════════════════
          視窗 A：聯絡賣家 Modal
      ══════════════════════════════════════════ */}
      {contactOpen && activeGood && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => handleSendContact(e, activeGood.id)}
            className="w-full max-w-md space-y-4 border p-6 shadow-xl"
            style={{
              borderRadius: "28px",
              background: "var(--card)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">聯絡賣家</h3>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="rounded-full p-1 hover:bg-black/5"
                aria-label="關閉聯絡賣家視窗"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p
              className="rounded-2xl p-3 text-xs font-bold"
              style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
            >
              示範：尚未串接即時聊天，賣家不會真的收到，訊息僅記錄於頁面記憶體。
            </p>
            <textarea
              rows={4}
              value={contactMsg}
              onChange={(e) => setContactMsg(e.target.value)}
              placeholder="輸入你想詢問商品狀況、面交時間的訊息..."
              className="w-full rounded-2xl border p-3.5 text-sm outline-none focus:ring-2 focus:ring-[#1e5bb8]"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="rounded-xl px-4 py-2 text-sm font-bold"
                style={{ background: "var(--primary-light)", color: "var(--primary)" }}
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl px-5 py-2 text-sm font-bold text-white"
                style={{ background: "var(--primary)" }}
              >
                送出訊息
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ══════════════════════════════════════════
          視窗 B：我要購買 Modal
      ══════════════════════════════════════════ */}
      {buyOpen && activeGood && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => handleSubmitBuy(e, activeGood)}
            className="w-full max-w-md space-y-4 border p-6 shadow-xl"
            style={{
              borderRadius: "28px",
              background: "var(--card)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">我要購買</h3>
              <button
                type="button"
                onClick={() => setBuyOpen(false)}
                className="rounded-full p-1 hover:bg-black/5"
                aria-label="關閉購買申請視窗"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p
              className="rounded-2xl p-3 text-xs font-bold"
              style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
            >
              示範：尚未串接付款與資料庫，申請僅記錄於頁面記憶體。
            </p>

            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span className="font-bold">選擇交易地點</span>
                <select
                  value={buyPlace}
                  onChange={(e) => setBuyPlace(e.target.value)}
                  className="h-[48px] w-full rounded-full border px-4 outline-none"
                  style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                >
                  {activeGood.place.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">選擇交易方式</span>
                <select
                  value={buyMethod}
                  onChange={(e) => setBuyMethod(e.target.value)}
                  className="h-[48px] w-full rounded-full border px-4 outline-none"
                  style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                >
                  {activeGood.methods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">給賣家的話（選填）</span>
                <textarea
                  rows={2}
                  value={buyNote}
                  onChange={(e) => setBuyNote(e.target.value)}
                  placeholder="例如：明天中午 12:10 全人村方便面交嗎？"
                  className="w-full rounded-2xl border p-3 text-sm outline-none"
                  style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuyOpen(false)}
                className="rounded-xl px-4 py-2 text-sm font-bold"
                style={{ background: "var(--primary-light)", color: "var(--primary)" }}
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl px-5 py-2 text-sm font-bold text-white"
                style={{ background: "var(--primary)" }}
              >
                送出購買申請
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ══════════════════════════════════════════
          視窗 C：檢舉 Modal
      ══════════════════════════════════════════ */}
      {reportOpen && activeGood && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => handleSubmitReport(e, activeGood.id)}
            className="w-full max-w-md space-y-4 border p-6 shadow-xl"
            style={{
              borderRadius: "28px",
              background: "var(--card)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">檢舉商品</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-full p-1 hover:bg-black/5"
                aria-label="關閉檢舉視窗"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p
              className="rounded-2xl p-3 text-xs font-bold"
              style={{ background: "var(--tip-bg)", color: "var(--tip-text)" }}
            >
              示範：尚未送到管理端，檢舉內容僅記錄於頁面記憶體。
            </p>

            <div className="space-y-2 text-sm">
              <p className="font-bold">請選擇檢舉原因（必選）：</p>
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5"
                  style={{
                    borderColor:
                      reportReason === reason ? "var(--primary)" : "var(--border)",
                    background:
                      reportReason === reason ? "var(--primary-light)" : "var(--bg)",
                  }}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={reason}
                    checked={reportReason === reason}
                    onChange={() => setReportReason(reason)}
                  />
                  <span className="font-medium">{reason}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              value={reportDetail}
              onChange={(e) => setReportDetail(e.target.value)}
              placeholder="補充說明（選填）"
              className="w-full rounded-2xl border p-3 text-sm outline-none"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl px-4 py-2 text-sm font-bold"
                style={{ background: "var(--primary-light)", color: "var(--primary)" }}
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl px-5 py-2 text-sm font-bold text-white"
                style={{ background: "var(--error)" }}
              >
                送出檢舉
              </button>
            </div>
          </form>
        </div>
      )}
      <AddGoodModal
        open={addGoodOpen}
        onClose={() => {
          setAddGoodOpen(false);
          setEditingGood(null);
        }}
        defaultCategoryId={addGoodDefaultCat}
        editingGood={editingGood}
        sellerId={profile.id}
        sellerName={profile.nickname}
        sellerDept={profile.studentLabel}
        onSubmitGood={handleSubmitGood}
        onNotify={showNotice}
      />
    </div>
  );
}
