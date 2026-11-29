"use client";

import {
  BarChart3,
  BookCopy,
  CloudSun,
  FileSpreadsheet,
  Gift,
  Handshake,
  Leaf,
  RefreshCw,
  TreePine,
} from "lucide-react";
import { SUSTAINABILITY_DEMO_BASELINE } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";

export default function SustainabilityPage() {
  const { listings, transactions } = useRebook();

  // Combine demo baseline with live prototype interactions
  const sessionCompleted = transactions.filter(
    (t) => t.status === "交易完成"
  ).length;
  const sessionDonations = listings.filter(
    (l) => l.mode === "免費捐贈" && l.sellerId === "current-user"
  ).length;

  const totalTraded =
    SUSTAINABILITY_DEMO_BASELINE.totalTradedBooks + sessionCompleted;
  const totalMatched =
    SUSTAINABILITY_DEMO_BASELINE.totalMatchedPairs + transactions.length;
  const totalDonated =
    SUSTAINABILITY_DEMO_BASELINE.totalDonatedBooks + sessionDonations;
  const totalReused =
    SUSTAINABILITY_DEMO_BASELINE.totalReusedCycles +
    sessionCompleted +
    sessionDonations;
  const paperSheetsSaved =
    SUSTAINABILITY_DEMO_BASELINE.estimatedPaperSheetsSaved +
    (sessionCompleted + sessionDonations) * 375;
  const carbonSavedKg = Number(
    (
      SUSTAINABILITY_DEMO_BASELINE.estimatedCarbonSavedKg +
      (sessionCompleted + sessionDonations) * 2.3
    ).toFixed(1)
  );

  const monthlyCirculations = SUSTAINABILITY_DEMO_BASELINE.monthlyTrend.map(
    (m) => ({
      month: m.month,
      total: m.traded + m.donated,
    })
  );

  const maxMonthly = Math.max(...monthlyCirculations.map((m) => m.total));

  const modeTotal = SUSTAINABILITY_DEMO_BASELINE.modeBreakdown.reduce(
    (acc, cur) => acc + cur.books,
    0
  );

  // Build SVG donut chart segments for 流通方式占比
  const donutSegments = SUSTAINABILITY_DEMO_BASELINE.modeBreakdown.reduce<
    Array<{
      name: string;
      books: number;
      color: string;
      dashArray: string;
      dashOffset: number;
      pct: number;
    }>
  >((acc, item) => {
    const pct = item.books / modeTotal;
    const circumference = 2 * Math.PI * 52;
    const strokeLen = pct * circumference;
    const prevOffset =
      acc.length > 0
        ? acc[acc.length - 1].dashOffset -
          (acc[acc.length - 1].books / modeTotal) * circumference
        : 0;

    acc.push({
      ...item,
      pct: Math.round(pct * 100),
      dashArray: `${strokeLen} ${circumference - strokeLen}`,
      dashOffset: prevOffset,
    });
    return acc;
  }, []);

  const metricCards = [
    {
      label: "全校累積交易書籍數量",
      value: `${totalTraded.toLocaleString()} 本`,
      sub: "含歷屆流通書目（示範統計）",
      icon: BookCopy,
      tone: "bg-[#E8F5F8] text-[#2B7FA3]",
    },
    {
      label: "累積成功媒合數量",
      value: `${totalMatched.toLocaleString()} 對`,
      sub: "含本機原型新增預約",
      icon: Handshake,
      tone: "bg-sky-50 text-sky-700",
    },
    {
      label: "累積捐贈書籍數量",
      value: `${totalDonated.toLocaleString()} 本`,
      sub: "學長姐免費傳承下一屆",
      icon: Gift,
      tone: "bg-teal-50 text-teal-700",
    },
    {
      label: "書籍重複利用次數",
      value: `${totalReused.toLocaleString()} 次`,
      sub: "平均每本教科書循環 1.3 次",
      icon: RefreshCw,
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "預估節省紙張數量",
      value: `${paperSheetsSaved.toLocaleString()} 張`,
      sub: `約少砍 ${(paperSheetsSaved / 8333).toFixed(1)} 棵大樹`,
      icon: FileSpreadsheet,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "預估減少碳排放量",
      value: `${carbonSavedKg.toLocaleString()} kg CO₂e`,
      sub: "依每本 2.3 kg 示範係數估算",
      icon: CloudSun,
      tone: "bg-amber-50 text-amber-800",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Banner */}
      <section className="rounded-3xl border border-teal-200 bg-gradient-to-br from-[#25759B] via-[#3AA0B8] to-[#5CC0B5] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur-xs">
            <Leaf className="h-3.5 w-3.5 text-emerald-200" />
            RE:BOOK 永續循環儀表板
          </span>
          <span className="rounded-full border border-amber-200/60 bg-amber-200/20 px-3 py-1 text-xs font-bold text-amber-100">
            以下數據為示範模擬資料（非正式校方統計）
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
          每一次校園二手書交接，都讓資源少一點浪費
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-sky-100">
          呈現中原大學教科書於各月份循環書籍數與流通方式占比的示範成果。當你在原型中完成交易或上架捐贈書籍時，上方指標也會同步示範累計。
        </p>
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#5F7785]">
                  {card.label}
                </span>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-[#243B4A]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#5F7785]">{card.sub}</p>
            </div>
          );
        })}
      </section>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* 每月循環書籍數 */}
        <section className="rounded-3xl border border-[#DCECEF] bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#243B4A]">
                <BarChart3 className="h-5 w-5 text-[#2B7FA3]" />
                每月循環書籍數（示範數據）
              </h2>
              <p className="text-xs text-[#5F7785]">
                統計各月份校內書籍流通總量，9 月開學季為循環高峰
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
            流通方式占比（示範數據）
          </h2>
          <p className="text-xs text-[#5F7785]">
            統計平台書籍於出售、交換與免費捐贈之分布比例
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
                  示範總計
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
    </div>
  );
}
