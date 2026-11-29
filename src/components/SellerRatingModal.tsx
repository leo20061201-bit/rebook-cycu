"use client";

import { useMemo } from "react";
import { Award, CheckCircle2, Star, X } from "lucide-react";
import { useRebook } from "@/context/RebookContext";

export interface SellerSummary {
  sellerId: string;
  sellerName: string;
  sellerDepartment: string;
  sellerAvatarColor: string;
  sellerRating: number;
  sellerCompletedCount: number;
}

interface SellerRatingModalProps {
  seller: SellerSummary | null;
  onClose: () => void;
}

interface DemoReviewRecord {
  id: string;
  buyerName: string;
  bookTitle: string;
  rating: number;
  comment: string;
  date: string;
  meetupSpot: string;
}

const DEMO_REVIEW_TEMPLATES: Record<string, DemoReviewRecord[]> = {
  "seller-01": [
    {
      id: "dr-01-1",
      buyerName: "資管大二小傑",
      bookTitle: "管理資訊系統：數位轉型與企業應用",
      rating: 5,
      comment: "書況保存得超好，重點整理很有幫助，全人村面交很準時！",
      date: "2026-11-18",
      meetupSpot: "全人村",
    },
    {
      id: "dr-01-2",
      buyerName: "企管大一阿宇",
      bookTitle: "企業概論與管理實務",
      rating: 5,
      comment: "學姐人很親切，還分享期末考題型方向，推推！",
      date: "2026-10-29",
      meetupSpot: "教學大樓",
    },
    {
      id: "dr-01-3",
      buyerName: "資管大三小琪",
      bookTitle: "系統分析與設計",
      rating: 4,
      comment: "書頁有一點筆記但都很整齊，價格也很甜。",
      date: "2026-09-16",
      meetupSpot: "全人村",
    },
  ],
  "seller-02": [
    {
      id: "dr-02-1",
      buyerName: "資管大二小庭",
      bookTitle: "管理資訊系統：數位轉型與企業應用",
      rating: 5,
      comment: "附贈的手寫筆記超詳細，面交溝通快速！",
      date: "2026-11-10",
      meetupSpot: "活動中心",
    },
    {
      id: "dr-02-2",
      buyerName: "財金大一小涵",
      bookTitle: "統計學導論",
      rating: 5,
      comment: "準時出現在正門口，交易過程非常愉快。",
      date: "2026-09-24",
      meetupSpot: "正門口",
    },
  ],
  "seller-03": [
    {
      id: "dr-03-1",
      buyerName: "資管大二阿凱",
      bookTitle: "資料庫系統理論與實務",
      rating: 5,
      comment: "免費送學弟妹還附範例檔，真的太感謝學長！",
      date: "2026-11-12",
      meetupSpot: "教學大樓",
    },
  ],
};

function buildFallbackReviews(seller: SellerSummary): DemoReviewRecord[] {
  const baseRating = seller.sellerRating >= 4.7 ? 5 : 4;
  return [
    {
      id: `${seller.sellerId}-fb-1`,
      buyerName: "中原同學（買家）",
      bookTitle: "課程指定用書交易",
      rating: baseRating,
      comment: "面交準時，書況與描述相符，回覆訊息很快！",
      date: "2026-11-05",
      meetupSpot: "教學大樓",
    },
    {
      id: `${seller.sellerId}-fb-2`,
      buyerName: "中原學弟妹",
      bookTitle: "系上專業教科書",
      rating: 5,
      comment: "價格實惠又乾淨，很棒的校園二手書交易體驗。",
      date: "2026-10-14",
      meetupSpot: "全人村",
    },
  ];
}

export function SellerRatingModal({ seller, onClose }: SellerRatingModalProps) {
  const { transactions } = useRebook();

  const historyReviews = useMemo(() => {
    if (!seller) return [];
    const liveReviews: DemoReviewRecord[] = transactions
      .filter((tx) => tx.sellerId === seller.sellerId && tx.buyerReview)
      .map((tx) => ({
        id: tx.id,
        buyerName: tx.buyerName,
        bookTitle: tx.bookTitle,
        rating: tx.buyerReview!.rating,
        comment: tx.buyerReview!.comment,
        date: tx.buyerReview!.createdAt,
        meetupSpot: tx.selectedLocation,
      }));

    const demoList =
      DEMO_REVIEW_TEMPLATES[seller.sellerId] ?? buildFallbackReviews(seller);

    return [...liveReviews, ...demoList];
  }, [seller, transactions]);

  if (!seller) return null;

  const fiveStarPct = seller.sellerRating >= 4.8 ? 92 : seller.sellerRating >= 4.5 ? 82 : 70;
  const fourStarPct = 100 - fiveStarPct;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#DCECEF] bg-[#F7FBFC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#DCECEF] bg-white px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-black text-white shadow-sm"
              style={{ backgroundColor: seller.sellerAvatarColor }}
            >
              {seller.sellerName.slice(0, 1)}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#243B4A]">
                {seller.sellerName}
              </h3>
              <p className="text-xs text-[#5F7785]">{seller.sellerDepartment}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#F7FBFC] p-1.5 text-[#5F7785] hover:bg-[#E8F5F8] hover:text-[#2B7FA3]"
            aria-label="關閉賣家歷史評分"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[#DCECEF] bg-white p-3 text-center">
              <p className="text-[11px] font-semibold text-[#5F7785]">綜合評分</p>
              <p className="mt-1 inline-flex items-center gap-1 text-xl font-black text-[#2B7FA3]">
                <Star className="h-4 w-4 fill-[#F4D56C] text-[#F4D56C]" />
                {seller.sellerRating.toFixed(1)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCECEF] bg-white p-3 text-center">
              <p className="text-[11px] font-semibold text-[#5F7785]">歷史成交</p>
              <p className="mt-1 text-xl font-black text-[#3CAEA3]">
                {seller.sellerCompletedCount} 次
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCECEF] bg-white p-3 text-center">
              <p className="text-[11px] font-semibold text-[#5F7785]">面交準時率</p>
              <p className="mt-1 inline-flex items-center gap-1 text-xl font-black text-[#243B4A]">
                <CheckCircle2 className="h-4 w-4 text-[#3CAEA3]" />
                100%
              </p>
            </div>
          </div>

          {/* Star Distribution */}
          <div className="rounded-2xl border border-[#DCECEF] bg-white p-3.5 text-xs">
            <div className="mb-2 flex items-center justify-between font-bold text-[#243B4A]">
              <span className="inline-flex items-center gap-1.5">
                <Award className="h-4 w-4 text-[#2B7FA3]" />
                賣家歷史評分分佈
              </span>
              <span className="rounded-full bg-[#E8F5F8] px-2 py-0.5 text-[10px] font-bold text-[#2B7FA3]">
                示範模擬紀錄
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-8 text-[#5F7785]">5 ★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E8F5F8]">
                  <div
                    className="h-full rounded-full bg-[#3CAEA3]"
                    style={{ width: `${fiveStarPct}%` }}
                  />
                </div>
                <span className="w-9 text-right font-semibold text-[#243B4A]">
                  {fiveStarPct}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-8 text-[#5F7785]">4 ★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E8F5F8]">
                  <div
                    className="h-full rounded-full bg-[#F4D56C]"
                    style={{ width: `${fourStarPct}%` }}
                  />
                </div>
                <span className="w-9 text-right font-semibold text-[#243B4A]">
                  {fourStarPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Review List */}
          <div>
            <p className="mb-2 text-xs font-bold text-[#5F7785]">
              買家歷史評價紀錄（共 {historyReviews.length} 筆）
            </p>
            <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {historyReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-[#DCECEF] bg-white p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#243B4A]">
                      {rev.buyerName}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-bold text-[#b45309]">
                      <Star className="h-3.5 w-3.5 fill-[#F4D56C] text-[#F4D56C]" />
                      {rev.rating}.0
                    </span>
                  </div>
                  <p className="mt-1 text-[#243B4A]">「{rev.comment}」</p>
                  <p className="mt-1.5 text-[11px] text-[#5F7785]">
                    {rev.bookTitle} · 中原{rev.meetupSpot} · {rev.date}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
