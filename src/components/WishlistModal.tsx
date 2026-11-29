"use client";

import { useState } from "react";
import { BellPlus, X } from "lucide-react";
import { BookCard, GradeLevel } from "@/types/rebook";
import { CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { useRebook } from "@/context/RebookContext";

interface WishlistModalProps {
  open: boolean;
  prefillBook?: BookCard | null;
  onClose: () => void;
}

const GRADES: GradeLevel[] = ["大一", "大二", "大三", "大四"];

export function WishlistModal({ open, prefillBook, onClose }: WishlistModalProps) {
  const { addWishlistItem } = useRebook();
  const [title, setTitle] = useState(prefillBook?.title ?? "");
  const [courseName, setCourseName] = useState(prefillBook?.courseName ?? "");
  const [departmentId, setDepartmentId] = useState(
    prefillBook?.departmentId ?? "im"
  );
  const [grade, setGrade] = useState<GradeLevel>(prefillBook?.grade ?? "大二");
  const [isbn, setIsbn] = useState(prefillBook?.isbn ?? "");
  const [maxPrice, setMaxPrice] = useState(
    prefillBook ? String(Math.round(prefillBook.newBookPrice * 0.6)) : "400"
  );
  const [note, setNote] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addWishlistItem({
      title: title.trim(),
      courseName: courseName.trim() || "未指定課程",
      departmentId,
      grade,
      isbn: isbn.trim() || undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200">
              <BellPlus className="h-3.5 w-3.5" />
              書籍許願清單
            </span>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">
              登記找不到的課程用書
            </h3>
            <p className="text-xs text-slate-500">
              未來若有學長姐上架相同 ISBN 或書名，系統會在原型內立即顯示媒合提醒。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="關閉許願視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              書名 *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：線性代數導論"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                系所
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              >
                {CYCU_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                年級
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value as GradeLevel)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                對應課程
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="例如：線性代數"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                期望最高預算（NT$）
              </label>
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              ISBN（選填，可提高自動媒合準確度）
            </label>
            <input
              type="text"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              placeholder="例如：9789865028817"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-[#2B7FA3]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              備註（書況或面交地點偏好）
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：全人村面交方便"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2B7FA3]"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#2B7FA3] py-2.5 text-sm font-bold text-white transition hover:bg-[#47A1BE]"
            >
              新增至許願清單
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
