"use client";

import { useEffect, useState } from "react";
import { ImagePlus, PackagePlus, Trash2, X } from "lucide-react";
import {
  GOODS_CATEGORIES,
  GoodItem,
  GoodsCondition,
} from "@/data/mockGoods";
import { compressCoverFileToDataUrl } from "@/lib/imageUtils";

const GOODS_DRAFT_STORAGE_KEY = "rebook-goods-draft-v1";

const CONDITIONS: GoodsCondition[] = ["全新", "近全新", "良好", "普通"];

const MEETUP_PLACE_OPTIONS = [
  "全人村廣場",
  "教學大樓",
  "真知教學大樓",
  "張靜愚紀念圖書館",
  "學生活動中心",
  "力行／恩慈宿舍區",
  "中原大學正門",
] as const;

const METHOD_OPTIONS = ["校園面交", "校內寄放", "其他：私訊協調"] as const;

interface AddGoodModalProps {
  open: boolean;
  onClose: () => void;
  defaultCategoryId?: string | null;
  editingGood?: GoodItem | null;
  sellerId: string;
  sellerName: string;
  sellerDept: string;
  onSubmitGood: (good: GoodItem, isEdit: boolean) => void;
  onNotify: (text: string, tone?: "info" | "success" | "warn") => void;
}

export function AddGoodModal({
  open,
  onClose,
  defaultCategoryId,
  editingGood,
  sellerId,
  sellerName,
  sellerDept,
  onSubmitGood,
  onNotify,
}: AddGoodModalProps) {
  const [cat, setCat] = useState<string>("stationery");
  const [title, setTitle] = useState("");
  const [priceInput, setPriceInput] = useState("250");
  const [qtyInput, setQtyInput] = useState("1");
  const [cond, setCond] = useState<GoodsCondition>("近全新");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>(["全人村廣場", "教學大樓"]);
  const [methods, setMethods] = useState<string[]>(["校園面交"]);
  const [usageTime, setUsageTime] = useState("");
  const [funcDesc, setFuncDesc] = useState("");
  const [appearanceDesc, setAppearanceDesc] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (editingGood) {
        setCat(editingGood.cat);
        setTitle(editingGood.title);
        setPriceInput(String(editingGood.price));
        setQtyInput(String(editingGood.qty));
        setCond(editingGood.cond);
        setImageUrls(editingGood.imageUrls ?? []);
        setPlaces(editingGood.place.length > 0 ? editingGood.place : ["全人村廣場"]);
        setMethods(editingGood.methods.length > 0 ? editingGood.methods : ["校園面交"]);
        setUsageTime(editingGood.u);
        setFuncDesc(editingGood.f);
        setAppearanceDesc(editingGood.a);
        setBuyerNote(editingGood.n);
        return;
      }

      // 新增模式開啟時先重設所有欄位，避免殘留上一筆商品
      const initialCat =
        defaultCategoryId &&
        GOODS_CATEGORIES.some(([id]) => id === defaultCategoryId)
          ? defaultCategoryId
          : "stationery";
      setCat(initialCat);
      setTitle("");
      setPriceInput("250");
      setQtyInput("1");
      setCond("近全新");
      setImageUrls([]);
      setPlaces(["全人村廣場", "教學大樓"]);
      setMethods(["校園面交"]);
      setUsageTime("");
      setFuncDesc("");
      setAppearanceDesc("");
      setBuyerNote("");

      try {
        const raw = window.localStorage.getItem(GOODS_DRAFT_STORAGE_KEY);
        if (!raw) return;
        const draft = JSON.parse(raw) as Partial<{
          cat: string;
          title: string;
          priceInput: string;
          qtyInput: string;
          cond: GoodsCondition;
          imageUrls: string[];
          places: string[];
          methods: string[];
          usageTime: string;
          funcDesc: string;
          appearanceDesc: string;
          buyerNote: string;
        }>;
        if (!defaultCategoryId && draft.cat) setCat(draft.cat);
        if (draft.title) setTitle(draft.title);
        if (draft.priceInput !== undefined) setPriceInput(draft.priceInput);
        if (draft.qtyInput) setQtyInput(draft.qtyInput);
        if (draft.cond) setCond(draft.cond);
        if (Array.isArray(draft.imageUrls)) setImageUrls(draft.imageUrls);
        if (Array.isArray(draft.places) && draft.places.length > 0) {
          setPlaces(draft.places);
        }
        if (Array.isArray(draft.methods) && draft.methods.length > 0) {
          setMethods(draft.methods);
        }
        if (draft.usageTime) setUsageTime(draft.usageTime);
        if (draft.funcDesc) setFuncDesc(draft.funcDesc);
        if (draft.appearanceDesc) setAppearanceDesc(draft.appearanceDesc);
        if (draft.buyerNote) setBuyerNote(draft.buyerNote);
      } catch {
        // ignore draft read errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, editingGood, defaultCategoryId]);

  useEffect(() => {
    if (!open || editingGood) return;
    if (!title && imageUrls.length === 0 && !usageTime && !funcDesc) return;
    try {
      window.localStorage.setItem(
        GOODS_DRAFT_STORAGE_KEY,
        JSON.stringify({
          cat,
          title,
          priceInput,
          qtyInput,
          cond,
          imageUrls: imageUrls.slice(0, 2),
          places,
          methods,
          usageTime,
          funcDesc,
          appearanceDesc,
          buyerNote,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    open,
    editingGood,
    cat,
    title,
    priceInput,
    qtyInput,
    cond,
    imageUrls,
    places,
    methods,
    usageTime,
    funcDesc,
    appearanceDesc,
    buyerNote,
  ]);

  if (!open) return null;

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 4 - imageUrls.length;
    if (remaining <= 0) {
      onNotify("最多可上傳 4 張實拍照片", "warn");
      return;
    }
    setUploadingPhoto(true);
    try {
      const selected = Array.from(files).slice(0, remaining);
      const compressed = await Promise.all(
        selected.map((f) => compressCoverFileToDataUrl(f, 640, 0.72))
      );
      setImageUrls((prev) => [...prev, ...compressed].slice(0, 4));
    } catch {
      onNotify("部分圖片無法讀取，請改用 JPG / PNG 圖片", "warn");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const togglePlace = (p: string) => {
    setPlaces((prev) =>
      prev.includes(p)
        ? prev.length > 1
          ? prev.filter((item) => item !== p)
          : prev
        : [...prev, p]
    );
  };

  const toggleMethod = (m: string) => {
    setMethods((prev) =>
      prev.includes(m)
        ? prev.length > 1
          ? prev.filter((item) => item !== m)
          : prev
        : [...prev, m]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify("請輸入商品名稱", "warn");
      return;
    }

    const parsedPrice = priceInput.trim() === "" ? 0 : Math.max(0, Number(priceInput) || 0);
    const parsedQty = Math.max(1, Number(qtyInput) || 1);

    const nextGood: GoodItem = editingGood
      ? {
          ...editingGood,
          cat,
          title: title.trim(),
          price: parsedPrice,
          qty: parsedQty,
          status: parsedQty > 0 ? "販售中" : "已售出",
          cond,
          imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
          photos:
            imageUrls.length > 0
              ? imageUrls.map(() => ({ bg: "#e8f3f8", sc: 1, rot: 0 }))
              : [{ bg: "#e8f3f8", sc: 1, rot: 0 }],
          place: places,
          methods,
          u: usageTime.trim() || "約使用一學期，保存良好",
          f: funcDesc.trim() || "功能皆正常，可現場面交測試",
          a: appearanceDesc.trim() || "無明顯破損，詳見實拍照片與現場確認",
          n: buyerNote.trim() || "歡迎中原校內面交，聊聊約時間",
        }
      : {
          id: `good-custom-${Date.now().toString().slice(-6)}`,
          cat,
          title: title.trim(),
          price: parsedPrice,
          cond,
          qty: parsedQty,
          status: "販售中",
          sellerId,
          sellerName,
          sellerDept,
          created: new Date().toISOString(),
          imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
          photos:
            imageUrls.length > 0
              ? imageUrls.map(() => ({ bg: "#e8f3f8", sc: 1, rot: 0 }))
              : [{ bg: "#e8f3f8", sc: 1, rot: 0 }],
          place: places,
          methods,
          u: usageTime.trim() || "約使用一學期，保存良好",
          f: funcDesc.trim() || "功能皆正常，可現場面交測試",
          a: appearanceDesc.trim() || "無明顯破損，詳見實拍照片與現場確認",
          n: buyerNote.trim() || "歡迎中原校內面交，聊聊約時間",
        };

    if (!editingGood) {
      try {
        window.localStorage.removeItem(GOODS_DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }

    onSubmitGood(nextGood, Boolean(editingGood));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[#DCECEF] bg-white p-4 pb-8 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-[#DCECEF] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F5F8] text-[#2B7FA3]">
              <PackagePlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#243B4A]">
                {editingGood ? "編輯二手好物" : "上架二手好物"}
              </h2>
              <p className="text-xs text-[#5F7785]">
                刊登後將即時顯示於對應分類，並自動保存於裝置中。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                商品名稱 *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：CASIO fx-991ES PLUS 計算機、IKEA 護眼檯燈"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                商品分類 *
              </label>
              <select
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              >
                {GOODS_CATEGORIES.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                商品狀況 *
              </label>
              <select
                value={cond}
                onChange={(e) => setCond(e.target.value as GoodsCondition)}
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              >
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                售價（NT$，填 0 為免費贈送）*
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={priceInput}
                onChange={(e) => {
                  const digits = e.target.value
                    .replace(/[^0-9]/g, "")
                    .replace(/^0+(?=\d)/, "");
                  setPriceInput(digits.slice(0, 6));
                }}
                placeholder="例如：250"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                可售數量 *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={qtyInput}
                onChange={(e) => {
                  const digits = e.target.value
                    .replace(/[^0-9]/g, "")
                    .replace(/^0+(?=\d)/, "");
                  setQtyInput(digits.slice(0, 3));
                }}
                placeholder="1"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>

          {/* 實拍照片上傳 */}
          <div className="space-y-2 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#243B4A]">
                商品實拍照片（選填，最多 4 張）
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#2B7FA3] bg-white px-3 py-1.5 text-xs font-bold text-[#2B7FA3] hover:bg-[#E8F5F8]">
                <ImagePlus className="h-3.5 w-3.5" />
                {uploadingPhoto ? "壓縮處理中..." : "拍照／選擇圖片"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto || imageUrls.length >= 4}
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e.target.files)}
                />
              </label>
            </div>
            {imageUrls.length > 0 ? (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {imageUrls.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative h-20 w-20 overflow-hidden rounded-xl border border-[#DCECEF] bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`商品照片 ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setImageUrls((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`移除照片 ${idx + 1}`}
                      className="absolute right-1 top-1 rounded-full bg-slate-900/75 p-1 text-white hover:bg-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#5F7785]">
                未上傳照片時將顯示分類專屬插圖；上傳實拍照片可提高同學購買意願。
              </p>
            )}
          </div>

          {/* 面交地點與交易方式 */}
          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-xs font-bold text-slate-700">
                可面交地點（可複選）
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MEETUP_PLACE_OPTIONS.map((p) => {
                  const active = places.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlace(p)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "bg-[#2B7FA3] text-white"
                          : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-600 hover:border-[#2B7FA3]"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-slate-700">
                交易方式（可複選）
              </span>
              <div className="flex flex-wrap gap-1.5">
                {METHOD_OPTIONS.map((m) => {
                  const active = methods.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleMethod(m)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "bg-[#2B7FA3] text-white"
                          : "border border-[#DCECEF] bg-[#F7FBFC] text-slate-600 hover:border-[#2B7FA3]"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 商品詳情描述 */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                使用時間（選填）
              </label>
              <input
                type="text"
                value={usageTime}
                onChange={(e) => setUsageTime(e.target.value)}
                placeholder="例如：使用約一學期"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                外觀狀況（選填）
              </label>
              <input
                type="text"
                value={appearanceDesc}
                onChange={(e) => setAppearanceDesc(e.target.value)}
                placeholder="例如：無刮傷、配件齊全"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                功能及使用情況（選填）
              </label>
              <input
                type="text"
                value={funcDesc}
                onChange={(e) => setFuncDesc(e.target.value)}
                placeholder="例如：按鍵靈敏、電池有電"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                給買家的提醒（選填）
              </label>
              <input
                type="text"
                value={buyerNote}
                onChange={(e) => setBuyerNote(e.target.value)}
                placeholder="例如：全人村中午可面交測試"
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#DCECEF] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#DCECEF] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B7FA3] px-5 py-2 text-xs font-bold text-white hover:bg-[#1e5bb8]"
            >
              <PackagePlus className="h-4 w-4" />
              {editingGood ? "儲存修改" : "確認上架好物"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
