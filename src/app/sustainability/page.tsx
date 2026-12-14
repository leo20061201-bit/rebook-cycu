"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookCopy,
  BookOpenCheck,
  Calculator,
  CloudSun,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  Handshake,
  Info,
  Leaf,
  RefreshCw,
  Scale,
  TreePine,
} from "lucide-react";
import { CYCU_COLLEGES, SUSTAINABILITY_DEMO_BASELINE } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";
import {
  calculateCarbonImpact,
  SUSTAINABILITY_REFERENCES,
  TEXTBOOK_CARBON_PROFILES,
  TextbookCarbonProfile,
} from "@/lib/sustainabilityModel";

type DataScope = "live_only" | "with_demo_baseline";

export default function SustainabilityPage() {
  const { books, listings, transactions } = useRebook();

  const [dataScope, setDataScope] = useState<DataScope>("with_demo_baseline");
  const [profileId, setProfileId] =
    useState<TextbookCarbonProfile["id"]>("standard");
  const [simulatorCount, setSimulatorCount] = useState<number>(10);

  const activeProfile = useMemo(
    () =>
      TEXTBOOK_CARBON_PROFILES.find((p) => p.id === profileId) ??
      TEXTBOOK_CARBON_PROFILES[1],
    [profileId]
  );

  // ── 真實平台即時紀錄（來自 RebookContext） ──
  const liveCompletedCount = transactions.filter(
    (t) => t.status === "交易完成"
  ).length;
  const liveActiveListingsCount = listings.filter((l) => l.isAvailable).length;
  const liveDonatedCount = listings.filter((l) => l.mode === "免費捐贈").length;
  const liveMatchedCount = transactions.length;
  // 真實平台中已完成交易或已刊登捐贈/流通之實際書冊基數
  const liveEffectiveReused =
    liveCompletedCount + liveDonatedCount + Math.min(liveMatchedCount, liveActiveListingsCount);

  const isLiveOnly = dataScope === "live_only";

  const totalTraded = isLiveOnly
    ? liveCompletedCount
    : SUSTAINABILITY_DEMO_BASELINE.totalTradedBooks + liveCompletedCount;

  const totalMatched = isLiveOnly
    ? liveMatchedCount
    : SUSTAINABILITY_DEMO_BASELINE.totalMatchedPairs + liveMatchedCount;

  const totalDonated = isLiveOnly
    ? liveDonatedCount
    : SUSTAINABILITY_DEMO_BASELINE.totalDonatedBooks + liveDonatedCount;

  const totalReused = isLiveOnly
    ? liveEffectiveReused
    : SUSTAINABILITY_DEMO_BASELINE.totalReusedCycles +
      liveCompletedCount +
      liveDonatedCount;

  const impact = useMemo(
    () => calculateCarbonImpact(totalReused, activeProfile),
    [totalReused, activeProfile]
  );

  const simulatorImpact = useMemo(
    () => calculateCarbonImpact(simulatorCount, activeProfile),
    [simulatorCount, activeProfile]
  );

  // ── 每月循環書籍數 ──
  const monthlyCirculations = SUSTAINABILITY_DEMO_BASELINE.monthlyTrend.map(
    (m) => ({
      month: m.month,
      total: m.traded + m.donated,
    })
  );
  const maxMonthly = Math.max(...monthlyCirculations.map((m) => m.total), 1);

  // ── 流通方式占比（依切換模式計算真實或示範比例） ──
  const modeBreakdown = useMemo(() => {
    if (!isLiveOnly) return SUSTAINABILITY_DEMO_BASELINE.modeBreakdown;
    const sellCount = listings.filter((l) => l.mode === "出售").length;
    const exchangeCount = listings.filter((l) => l.mode === "開放交換").length;
    const donateCount = listings.filter((l) => l.mode === "免費捐贈").length;
    return [
      { name: "出售", books: sellCount, color: "#4EA8C9" },
      { name: "交換", books: exchangeCount, color: "#F2C96B" },
      { name: "捐贈", books: donateCount, color: "#E8928C" },
    ];
  }, [isLiveOnly, listings]);

  const modeTotal = modeBreakdown.reduce((acc, cur) => acc + cur.books, 0);

  const donutSegments = modeBreakdown.reduce<
    Array<{
      name: string;
      books: number;
      color: string;
      dashArray: string;
      dashOffset: number;
      pct: number;
    }>
  >((acc, item) => {
    const safeTotal = modeTotal > 0 ? modeTotal : 1;
    const pct = item.books / safeTotal;
    const circumference = 2 * Math.PI * 52;
    const strokeLen = pct * circumference;
    const prevOffset =
      acc.length > 0
        ? acc[acc.length - 1].dashOffset -
          (acc[acc.length - 1].books / safeTotal) * circumference
        : 0;

    acc.push({
      ...item,
      pct: modeTotal > 0 ? Math.round(pct * 100) : 0,
      dashArray: `${strokeLen} ${circumference - strokeLen}`,
      dashOffset: prevOffset,
    });
    return acc;
  }, []);

  // ── 各學院書籍分布 ──
  const collegeBreakdown = useMemo(() => {
    if (!isLiveOnly) return SUSTAINABILITY_DEMO_BASELINE.collegeBreakdown;
    const counts = new Map<string, number>();
    for (const listing of listings) {
      const book = books.find((b) => b.id === listing.bookId);
      if (!book) continue;
      counts.set(book.collegeId, (counts.get(book.collegeId) ?? 0) + 1);
    }
    return CYCU_COLLEGES.map((col, idx) => ({
      name: col.name,
      books: counts.get(col.id) ?? 0,
      color:
        SUSTAINABILITY_DEMO_BASELINE.collegeBreakdown[idx]?.color ?? "#4EA8C9",
    })).sort((a, b) => b.books - a.books);
  }, [isLiveOnly, books, listings]);

  const maxCollegeBooks = Math.max(
    ...collegeBreakdown.map((c) => c.books),
    1
  );

  const metricCards = [
    {
      label: "完成交易書籍數量",
      value: `${totalTraded.toLocaleString()} 本`,
      sub: isLiveOnly
        ? `真實系統已完成交易（目前架上尚有 ${liveActiveListingsCount} 筆）`
        : "歷屆推估基準 + 本機實際交易",
      badge: isLiveOnly ? "即時系統數據" : "基準 + 即時",
      icon: BookCopy,
      tone: "bg-[#E8F5F8] text-[#2B7FA3]",
    },
    {
      label: "累積媒合／預約對數",
      value: `${totalMatched.toLocaleString()} 對`,
      sub: isLiveOnly
        ? `真實預約紀錄共 ${liveMatchedCount} 筆`
        : "含系統即時新增預約媒合",
      badge: isLiveOnly ? "即時系統數據" : "基準 + 即時",
      icon: Handshake,
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: "免費捐贈傳承書數",
      value: `${totalDonated.toLocaleString()} 本`,
      sub: isLiveOnly
        ? `目前平台共有 ${liveDonatedCount} 筆免費贈書刊登`
        : "學長姐免費傳承下一屆",
      badge: isLiveOnly ? "即時系統數據" : "基準 + 即時",
      icon: Gift,
      tone: "bg-teal-50 text-teal-700",
    },
    {
      label: "納入減碳計算書冊總數",
      value: `${totalReused.toLocaleString()} 本次`,
      sub: `計入紙重約 ${impact.paperWeightKg.toLocaleString()} kg（每本 ${activeProfile.avgWeightKg} kg）`,
      badge: "計算母數",
      icon: RefreshCw,
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "預估減少紙張消耗",
      value: `${impact.paperSheetsSaved.toLocaleString()} 張`,
      sub: `依每本等效 ${activeProfile.equivalentA4Sheets} 張 A4 估算（約 ${impact.treesEquivalentByPaper} 棵樹紙漿量）`,
      badge: "依換算公式",
      icon: FileSpreadsheet,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "預估避免碳排放量",
      value: `${impact.totalCarbonKg.toLocaleString()} kg CO₂e`,
      sub: `係數 ${activeProfile.breakdown.totalKgPerBook} kg/本（約 ${impact.treesAnnualOffset} 棵樹年吸碳量）`,
      badge: "ISO 14067 / PCR 邊界",
      icon: CloudSun,
      tone: "bg-amber-50 text-amber-800",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Banner */}
      <section className="rounded-3xl border border-teal-200 bg-gradient-to-br from-[#25759B] via-[#3AA0B8] to-[#5CC0B5] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur-xs">
              <Leaf className="h-3.5 w-3.5 text-emerald-200" />
              RE:BOOK 永續減碳估算儀表板
            </span>
            <span className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-bold">
              依據環境部 CFP_P_02／CFP-PCR 與文化部碳排框架建立
            </span>
          </div>

          {/* 數據口徑切換 */}
          <div className="inline-flex rounded-2xl bg-slate-900/20 p-1 text-xs font-bold backdrop-blur-xs">
            <button
              type="button"
              onClick={() => setDataScope("with_demo_baseline")}
              className={`rounded-xl px-3 py-1.5 transition ${
                !isLiveOnly
                  ? "bg-white text-[#25759B] shadow-xs"
                  : "text-white/90 hover:text-white"
              }`}
            >
              含校園規模推估基準
            </button>
            <button
              type="button"
              onClick={() => setDataScope("live_only")}
              className={`rounded-xl px-3 py-1.5 transition ${
                isLiveOnly
                  ? "bg-white text-[#25759B] shadow-xs"
                  : "text-white/90 hover:text-white"
              }`}
            >
              僅看目前平台真實資料
            </button>
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
          每一次校園二手書交接，都有可追溯的減碳依據
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-sky-50">
          本頁將「目前平台真實流通紀錄（架上 {liveActiveListingsCount} 筆刊登、{liveMatchedCount} 筆媒合、{books.length} 筆書目）」與「生命週期減碳係數模型」透明拆解，避免無依據的虛構數字；可隨時切換僅查看真實資料或調整教科書規格係數。
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link
            href="/donate"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#25759B] shadow-xs transition hover:bg-sky-50"
          >
            <Gift className="h-4 w-4" />
            前往愛心捐書區（目前 {liveDonatedCount} 本免費贈書）
          </Link>
          <Link
            href="/sell?mode=donate"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/35 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            我要免費捐出課本 →
          </Link>
        </div>
      </section>

      {/* 排放係數情境與生命週期階段拆解 */}
      <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
              <Scale className="h-5 w-5 text-[#2B7FA3]" />
              單本教科書生命週期減碳係數設定（單位：kg CO₂e / 本）
            </h2>
            <p className="mt-0.5 text-xs text-[#5F7785]">
              參照環境部《紙製印刷品產品類別規則 CFP-PCR》與台灣開放資料係數（CFP_P_02），拆解「造紙原料＋印刷製程＋物流包材」三階段隱含碳排。
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-extrabold text-[#2B7FA3]">
            目前採用：{activeProfile.breakdown.totalKgPerBook} kg CO₂e / 本
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {TEXTBOOK_CARBON_PROFILES.map((prof) => {
            const selected = prof.id === activeProfile.id;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => setProfileId(prof.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  selected
                    ? "border-[#2B7FA3] bg-[#F2FAFC] ring-1 ring-[#2B7FA3]"
                    : "border-[#DCECEF] bg-white hover:border-[#47A1BE]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#243B4A]">
                    {prof.label}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                      selected
                        ? "bg-[#2B7FA3] text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {prof.breakdown.totalKgPerBook} kg
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#5F7785]">{prof.description}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
                  <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                    造紙 {prof.breakdown.paperAndPulpKg} kg
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                    印刷裝訂 {prof.breakdown.printingAndBindingKg} kg
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                    包材物流 {prof.breakdown.packagingAndLogisticsKg} kg
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 三階段累計減碳貢獻條 */}
        <div className="mt-4 rounded-2xl bg-[#F7FBFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#243B4A]">
              依目前「{totalReused.toLocaleString()} 本次」計算之三階段減碳貢獻拆解：
            </span>
            <span className="font-mono font-bold text-[#2B7FA3]">
              {impact.paperAndPulpKg} + {impact.printingAndBindingKg} +{" "}
              {impact.packagingAndLogisticsKg} = {impact.totalCarbonKg} kg CO₂e
            </span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-white px-3 py-2">
              <p className="text-[11px] font-semibold text-slate-500">
                1. 紙漿與造紙原料避免碳排
              </p>
              <p className="mt-0.5 font-extrabold text-emerald-700">
                {impact.paperAndPulpKg.toLocaleString()} kg CO₂e
              </p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-white px-3 py-2">
              <p className="text-[11px] font-semibold text-slate-500">
                2. 印刷油墨、裝訂與製程電力
              </p>
              <p className="mt-0.5 font-extrabold text-[#2B7FA3]">
                {impact.printingAndBindingKg.toLocaleString()} kg CO₂e
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white px-3 py-2">
              <p className="text-[11px] font-semibold text-slate-500">
                3. 校內面交省去包材與貨運
              </p>
              <p className="mt-0.5 font-extrabold text-amber-700">
                {impact.packagingAndLogisticsKg.toLocaleString()} kg CO₂e
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6 KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-[#5F7785]">
                    {card.label}
                  </span>
                  <span className="inline-flex w-fit rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {card.badge}
                  </span>
                </div>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-black text-[#243B4A]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#5F7785]">{card.sub}</p>
            </div>
          );
        })}
      </section>

      {/* 互動式減碳試算器 + 各學院分布 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
            <Calculator className="h-5 w-5 text-[#2B7FA3]" />
            系學會／班級二手書流通減碳試算器
          </h2>
          <p className="mt-1 text-xs text-[#5F7785]">
            輸入預計循環的教科書本數，依上方選定的教材係數（{activeProfile.label}）即時計算預期減碳效益。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-[#F7FBFC] p-4">
            <label className="text-xs font-bold text-[#243B4A]">
              預計循環書冊數量（本）：
            </label>
            <input
              type="number"
              min={1}
              max={5000}
              value={simulatorCount}
              onChange={(e) =>
                setSimulatorCount(Math.max(1, Number(e.target.value) || 1))
              }
              className="w-28 rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-sm font-black text-[#243B4A] outline-none focus:border-[#2B7FA3]"
            />
            <div className="flex flex-wrap gap-1.5">
              {[5, 20, 50, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSimulatorCount(preset)}
                  className="rounded-lg border border-[#DCECEF] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#2B7FA3] hover:text-[#2B7FA3]"
                >
                  {preset} 本
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-2xl border border-[#DCECEF] p-3">
              <p className="text-[11px] text-[#5F7785]">總減碳量</p>
              <p className="mt-1 text-base font-black text-emerald-700">
                {simulatorImpact.totalCarbonKg} kg
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCECEF] p-3">
              <p className="text-[11px] text-[#5F7785]">節省紙重</p>
              <p className="mt-1 text-base font-black text-[#2B7FA3]">
                {simulatorImpact.paperWeightKg} kg
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCECEF] p-3">
              <p className="text-[11px] text-[#5F7785]">等效 A4 紙</p>
              <p className="mt-1 text-base font-black text-[#243B4A]">
                {simulatorImpact.paperSheetsSaved.toLocaleString()} 張
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCECEF] p-3">
              <p className="text-[11px] text-[#5F7785]">林木年固碳</p>
              <p className="mt-1 text-base font-black text-teal-700">
                {simulatorImpact.treesAnnualOffset} 棵
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              計算公式：`減碳量 = 循環本數 × (造紙 {activeProfile.breakdown.paperAndPulpKg} + 印刷裝訂 {activeProfile.breakdown.printingAndBindingKg} + 包材物流 {activeProfile.breakdown.packagingAndLogisticsKg}) kg CO₂e`。
            </span>
          </div>
        </section>

        {/* 各學院書籍循環分布 */}
        <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
                <Database className="h-5 w-5 text-[#2B7FA3]" />
                各學院教科書流通分布
              </h2>
              <p className="text-xs text-[#5F7785]">
                {isLiveOnly
                  ? "即時統計目前平台架上刊登與書目所屬學院"
                  : "中原大學九大學院推估流通結構（示範基準）"}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {collegeBreakdown.slice(0, 6).map((col) => {
              const widthPct = Math.max(
                4,
                Math.round((col.books / maxCollegeBooks) * 100)
              );
              return (
                <div key={col.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#243B4A]">{col.name}</span>
                    <span className="font-bold text-[#2B7FA3]">
                      {col.books.toLocaleString()} 本
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: col.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* 每月循環書籍數 */}
        <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
                <BarChart3 className="h-5 w-5 text-[#2B7FA3]" />
                每月循環書籍數（開學季推估曲線）
              </h2>
              <p className="text-xs text-[#5F7785]">
                反映大專校院 9 月開學季之二手教科書流通高峰情境（示範基準）
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5F8] px-2.5 py-1 text-[11px] font-bold text-[#2B7FA3]">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#3CAEA3]" />
              循環書籍數
            </span>
          </div>

          <div className="mt-6 grid h-56 grid-cols-6 items-end gap-3 border-b border-[#DCECEF] pb-2">
            {monthlyCirculations.map((m) => {
              const barH = Math.max(
                14,
                Math.round((m.total / maxMonthly) * 170)
              );
              return (
                <div
                  key={m.month}
                  className="flex flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[11px] font-bold text-[#243B4A]">
                    {m.total}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-[#2B7FA3] to-[#5CC0B5] transition-all"
                    style={{ height: `${barH}px` }}
                    title={`${m.month}：共 ${m.total} 本`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-6 gap-3 text-center text-[11px] font-semibold text-[#5F7785]">
            {monthlyCirculations.map((m) => (
              <span key={m.month}>{m.month}</span>
            ))}
          </div>
        </section>

        {/* 流通方式占比 */}
        <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
          <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
            <TreePine className="h-5 w-5 text-[#3CAEA3]" />
            流通方式占比（{isLiveOnly ? "即時平台統計" : "示範基準"}）
          </h2>
          <p className="text-xs text-[#5F7785]">
            統計書籍於出售、交換與免費捐贈之分布比例
          </p>

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative h-40 w-40 shrink-0">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.name}
                    cx="70"
                    cy="70"
                    r="52"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="22"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-bold text-[#5F7785]">
                  {isLiveOnly ? "目前架上" : "基準總計"}
                </span>
                <span className="text-lg font-black text-[#243B4A]">
                  {modeTotal} 本
                </span>
              </div>
            </div>

            <div className="w-full space-y-3">
              {donutSegments.map((seg) => (
                <div
                  key={seg.name}
                  className="flex items-center justify-between rounded-xl bg-[#F7FBFC] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-bold text-[#243B4A]">
                      {seg.name}
                    </span>
                  </div>
                  <span className="font-bold text-[#2B7FA3]">
                    {seg.books} 本（{seg.pct}%）
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* 官方參考文獻與資料依據 */}
      <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
              <BookOpenCheck className="h-5 w-5 text-[#2B7FA3]" />
              減碳量估算方法學與官方參考文獻
            </h2>
            <p className="mt-0.5 text-xs text-[#5F7785]">
              本儀表板之係數拆解、宣告單位與溫室氣體盤查邊界，參考下列臺灣官方環境部與文化部公開平台資料：
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {SUSTAINABILITY_REFERENCES.map((ref, idx) => (
            <a
              key={ref.id}
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col justify-between rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4 transition hover:border-[#2B7FA3] hover:bg-white"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#243B4A] group-hover:text-[#2B7FA3]">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2B7FA3] text-[10px] font-black text-white">
                      {idx + 1}
                    </span>
                    {ref.organization}｜{ref.title}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:text-[#2B7FA3]" />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#5F7785]">
                  {ref.roleInEstimation}
                </p>
              </div>
              <p className="mt-2 truncate font-mono text-[10px] text-[#2B7FA3]/80">
                {ref.url}
              </p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
