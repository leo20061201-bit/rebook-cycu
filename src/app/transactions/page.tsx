"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  MessageSquareHeart,
  Star,
  XCircle,
} from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { BookTransaction, TransactionStatus } from "@/types/rebook";

const ALL_STATUSES: TransactionStatus[] = [
  "等待賣家確認",
  "已確認預約",
  "等待面交",
  "交易完成",
  "已取消",
];

function getStatusBadgeClass(status: TransactionStatus) {
  switch (status) {
    case "等待賣家確認":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "已確認預約":
      return "bg-sky-50 text-[#2B7FA3] border-sky-200";
    case "等待面交":
      return "bg-indigo-50 text-indigo-800 border-indigo-200";
    case "交易完成":
      return "bg-teal-50 text-teal-800 border-teal-200";
    case "已取消":
      return "bg-slate-100 text-slate-500 border-slate-200";
  }
}

export default function TransactionsPage() {
  const { transactions, profile, advanceTransactionStatus, submitReview } =
    useRebook();

  const [roleTab, setRoleTab] = useState<"all" | "buyer" | "seller">("all");
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | "all">(
    "all"
  );
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<string, { rating: number; comment: string }>
  >({});

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (roleTab === "buyer" && tx.buyerId !== profile.id) return false;
      if (roleTab === "seller" && tx.sellerId !== profile.id) return false;
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      return true;
    });
  }, [transactions, roleTab, statusFilter, profile.id]);

  const handleReviewSubmit = (
    tx: BookTransaction,
    fromRole: "buyer" | "seller"
  ) => {
    const key = `${tx.id}-${fromRole}`;
    const draft = reviewDrafts[key] ?? { rating: 5, comment: "" };
    submitReview(
      tx.id,
      fromRole,
      draft.rating,
      draft.comment.trim() || "交易過程順利，準時面交！"
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5F8] px-3 py-1 text-xs font-bold text-[#2B7FA3]">
              <ClipboardList className="h-3.5 w-3.5" />
              校園面交與交易管理
            </span>
            <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">
              交易紀錄與預約狀態
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              追蹤預約進度（等待賣家確認 → 已確認預約 → 等待面交 → 交易完成），並在完成面交後進行雙方互評。
            </p>
          </div>

          <Link
            href="/"
            className="rounded-xl bg-[#2B7FA3] px-4 py-2 text-xs font-bold text-white hover:bg-[#47A1BE]"
          >
            去圖鑑找書預約
          </Link>
        </div>

        {/* Filter Controls */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "全部紀錄" },
                { id: "buyer", label: "我預約買的書" },
                { id: "seller", label: "買家向我預約" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleTab(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  roleTab === tab.id
                    ? "bg-[#2B7FA3] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as TransactionStatus | "all")
            }
            className="rounded-xl border border-slate-200 bg-[#F7FBFC] px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#2B7FA3]"
          >
            <option value="all">全部交易狀態</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Transaction List */}
      {filteredTransactions.length > 0 ? (
        <div className="space-y-4">
          {filteredTransactions.map((tx) => {
            const isBuyer = tx.buyerId === profile.id;
            const userRole: "buyer" | "seller" = isBuyer ? "buyer" : "seller";
            const reviewKey = `${tx.id}-${userRole}`;
            const currentReview = isBuyer ? tx.buyerReview : tx.sellerReview;
            const partnerReview = isBuyer ? tx.sellerReview : tx.buyerReview;
            const draft = reviewDrafts[reviewKey] ?? { rating: 5, comment: "" };

            return (
              <div
                key={tx.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getStatusBadgeClass(
                          tx.status
                        )}`}
                      >
                        {tx.status}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {isBuyer ? "身分：買家" : "身分：賣家"}
                      </span>
                    </div>

                    <Link
                      href={`/books/${tx.bookId}`}
                      className="block text-base font-extrabold text-slate-900 hover:text-[#2B7FA3]"
                    >
                      {tx.bookTitle}
                    </Link>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span>
                        交易對象：
                        <strong>
                          {isBuyer ? tx.sellerName : tx.buyerName}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#2B7FA3]" />
                        中原 {tx.selectedLocation}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5 text-teal-700" />
                        {tx.selectedDate} · {tx.selectedTimeSlot}
                      </span>
                    </div>

                    {tx.buyerMessage && (
                      <p className="mt-1 rounded-xl bg-[#F7FBFC] px-3 py-1.5 text-xs text-slate-600">
                        預約留言：「{tx.buyerMessage}」
                      </p>
                    )}
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="block text-[11px] text-slate-400">
                      {tx.mode} · {tx.condition}
                    </span>
                    <span className="text-xl font-black text-[#2B7FA3]">
                      {tx.price === 0 ? "免費贈書" : `NT$ ${tx.price}`}
                    </span>
                  </div>
                </div>

                {/* Action Controls (Prototype Interactive Workflow) */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    建立日期 {tx.createdAt} · 最後更新 {tx.updatedAt}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tx.status === "等待賣家確認" && (
                      <button
                        type="button"
                        onClick={() =>
                          advanceTransactionStatus(tx.id, "已確認預約")
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2B7FA3] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#47A1BE]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isBuyer ? "模擬賣家確認預約" : "確認此筆預約"}
                      </button>
                    )}

                    {tx.status === "已確認預約" && (
                      <button
                        type="button"
                        onClick={() =>
                          advanceTransactionStatus(tx.id, "等待面交")
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        標記為「等待面交」
                      </button>
                    )}

                    {(tx.status === "已確認預約" || tx.status === "等待面交") && (
                      <button
                        type="button"
                        onClick={() =>
                          advanceTransactionStatus(tx.id, "交易完成")
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        確認面交完成
                      </button>
                    )}

                    {tx.status !== "交易完成" && tx.status !== "已取消" && (
                      <button
                        type="button"
                        onClick={() => advanceTransactionStatus(tx.id, "已取消")}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        取消預約
                      </button>
                    )}
                  </div>
                </div>

                {/* Mutual Review Section when Completed */}
                {tx.status === "交易完成" && (
                  <div className="mt-4 rounded-2xl border border-teal-200/80 bg-[#F7FBFC] p-4">
                    <div className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-teal-900">
                      <MessageSquareHeart className="h-4 w-4 text-teal-700" />
                      交易完成｜買賣雙方互評
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {/* Current User Review Box */}
                      <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                        <p className="text-xs font-bold text-slate-700">
                          我的評價（以{isBuyer ? "買家" : "賣家"}身分評分）
                        </p>
                        {currentReview ? (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center gap-1 text-amber-500">
                              {Array.from({ length: currentReview.rating }).map(
                                (_, idx) => (
                                  <Star
                                    key={idx}
                                    className="h-3.5 w-3.5 fill-amber-400"
                                  />
                                )
                              )}
                              <span className="ml-1 text-xs font-bold text-slate-700">
                                {currentReview.rating}.0 分
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              「{currentReview.comment}」
                            </p>
                          </div>
                        ) : (
                          <div className="mt-2 space-y-2">
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() =>
                                    setReviewDrafts((prev) => ({
                                      ...prev,
                                      [reviewKey]: { ...draft, rating: star },
                                    }))
                                  }
                                  className="p-0.5"
                                  aria-label={`給 ${star} 顆星`}
                                >
                                  <Star
                                    className={`h-4 w-4 ${
                                      star <= draft.rating
                                        ? "fill-amber-400 text-amber-400"
                                        : "text-slate-300"
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={draft.comment}
                                onChange={(e) =>
                                  setReviewDrafts((prev) => ({
                                    ...prev,
                                    [reviewKey]: {
                                      ...draft,
                                      comment: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="輸入面交評價，例：書況很棒又準時！"
                                className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#2B7FA3]"
                              />
                              <button
                                type="button"
                                onClick={() => handleReviewSubmit(tx, userRole)}
                                className="rounded-lg bg-[#2B7FA3] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#47A1BE]"
                              >
                                送出評價
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Partner Review Box */}
                      <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                        <p className="text-xs font-bold text-slate-700">
                          對方給我的評價（{isBuyer ? tx.sellerName : tx.buyerName}）
                        </p>
                        {partnerReview ? (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center gap-1 text-amber-500">
                              {Array.from({ length: partnerReview.rating }).map(
                                (_, idx) => (
                                  <Star
                                    key={idx}
                                    className="h-3.5 w-3.5 fill-amber-400"
                                  />
                                )
                              )}
                              <span className="ml-1 text-xs font-bold text-slate-700">
                                {partnerReview.rating}.0 分
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              「{partnerReview.comment}」
                            </p>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <p className="text-xs text-slate-400">
                              對方尚未留下評價（原型可點擊模擬對方回評）
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                submitReview(
                                  tx.id,
                                  isBuyer ? "seller" : "buyer",
                                  5,
                                  "中原同學很準時，溝通順暢！"
                                )
                              }
                              className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              模擬對方回評
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-extrabold text-slate-800">
            目前沒有符合此篩選的交易紀錄
          </p>
          <p className="mt-1 text-sm text-slate-500">
            試著到書籍圖鑑牆預約一本課本，或使用 AI 拍照上架！
          </p>
        </div>
      )}
    </div>
  );
}
