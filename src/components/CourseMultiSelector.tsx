"use client";

import { useMemo, useState } from "react";
import { Check, GraduationCap, Plus, Search, Sparkles, X } from "lucide-react";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { GENERAL_COURSE_OPTION } from "@/lib/isbn";
import { CourseOption } from "@/types/rebook";

interface CourseMultiSelectorProps {
  allCourses: CourseOption[];
  recommendedCourses: Array<
    CourseOption & { usageCount?: number; matchReason?: "catalog_history" | "keyword_match" }
  >;
  selectedCourseIds: string[];
  onChangeSelectedCourseIds: (ids: string[]) => void;
  activeDepartmentId: string;
  onChangeDepartmentId: (deptId: string) => void;
  customCourseName: string;
  onChangeCustomCourseName: (name: string) => void;
  instructor: string;
  onChangeInstructor: (prof: string) => void;
}

export function CourseMultiSelector({
  allCourses,
  recommendedCourses,
  selectedCourseIds,
  onChangeSelectedCourseIds,
  activeDepartmentId,
  onChangeDepartmentId,
  customCourseName,
  onChangeCustomCourseName,
  instructor,
  onChangeInstructor,
}: CourseMultiSelectorProps) {
  const [collegeFilter, setCollegeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const visibleDepartments = useMemo(() => {
    if (collegeFilter === "all") return CYCU_DEPARTMENTS;
    return CYCU_DEPARTMENTS.filter((d) => d.collegeId === collegeFilter);
  }, [collegeFilter]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCourses.filter((c) => {
      if (c.isGeneral) return true;
      if (collegeFilter !== "all" && c.collegeId !== collegeFilter) return false;
      if (
        activeDepartmentId !== "all" &&
        activeDepartmentId !== "ge" &&
        !q &&
        c.departmentId !== activeDepartmentId
      ) {
        return false;
      }
      if (q) {
        const hay = `${c.courseName} ${c.courseCode ?? ""} ${c.professor ?? ""} ${c.departmentName} ${c.departmentShort}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCourses, collegeFilter, activeDepartmentId, searchQuery]);

  const selectedCourses = useMemo(
    () => allCourses.filter((c) => selectedCourseIds.includes(c.id)),
    [allCourses, selectedCourseIds]
  );

  const toggleCourse = (course: CourseOption) => {
    const exists = selectedCourseIds.includes(course.id);
    if (exists) {
      onChangeSelectedCourseIds(selectedCourseIds.filter((id) => id !== course.id));
      return;
    }
    const next = [...selectedCourseIds, course.id];
    onChangeSelectedCourseIds(next);
    if (!course.isGeneral && course.departmentId) {
      onChangeDepartmentId(course.departmentId);
    }
    if (!customCourseName.trim()) {
      onChangeCustomCourseName(course.courseName);
    }
    if (course.professor && !instructor.trim()) {
      onChangeInstructor(course.professor);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#DCECEF] bg-[#F7FBFC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-[#2B7FA3]" />
          <h3 className="text-sm font-extrabold text-slate-900">
            中原大學「系所 / 課程」智慧歸類（可多選）
          </h3>
        </div>
        <span className="text-[11px] font-semibold text-slate-500">
          已選擇 {selectedCourseIds.length} 門課程
        </span>
      </div>

      {/* 1. 自動匹配 / 推薦課程晶片 */}
      {recommendedCourses.length > 0 && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-teal-900">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            {recommendedCourses.some((r) => r.matchReason === "catalog_history")
              ? "系統已自動匹配常用課程（來自圖鑑紀錄）"
              : "依書名關鍵字推薦對應課程（點擊快速綁定）"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recommendedCourses.map((course) => {
              const selected = selectedCourseIds.includes(course.id);
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => toggleCourse(course)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
                    selected
                      ? "bg-teal-700 text-white shadow-xs"
                      : "border border-teal-300 bg-white text-teal-900 hover:bg-teal-100"
                  }`}
                >
                  {selected ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  <span>
                    {course.departmentShort} · {course.courseName}
                  </span>
                  {course.usageCount && course.usageCount > 0 ? (
                    <span className="opacity-80">({course.usageCount})</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. 已選課程標籤列 */}
      {selectedCourses.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedCourses.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-full bg-[#2B7FA3] px-3 py-1 text-xs font-bold text-white"
            >
              {c.departmentShort} · {c.courseName}
              <button
                type="button"
                onClick={() => toggleCourse(c)}
                className="rounded-full p-0.5 hover:bg-white/20"
                aria-label={`移除 ${c.courseName}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 3. 連動篩選：學院 -> 系所 -> 關鍵字搜尋 */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <select
          value={collegeFilter}
          onChange={(e) => {
            const next = e.target.value;
            setCollegeFilter(next);
            if (next !== "all") {
              const firstDept = CYCU_DEPARTMENTS.find((d) => d.collegeId === next);
              if (firstDept) onChangeDepartmentId(firstDept.id);
            }
          }}
          className="h-10 rounded-xl border border-[#DCECEF] bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
          aria-label="選擇學院"
        >
          <option value="all">全部學院</option>
          {CYCU_COLLEGES.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name}
            </option>
          ))}
        </select>

        <select
          value={activeDepartmentId}
          onChange={(e) => onChangeDepartmentId(e.target.value)}
          className="h-10 rounded-xl border border-[#DCECEF] bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#2B7FA3]"
          aria-label="選擇系所"
        >
          <option value="all">全部系所（依搜尋顯示）</option>
          <option value="ge">通識教育／共同必修／其他</option>
          {visibleDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 rounded-xl border border-[#DCECEF] bg-white px-3">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋課名、課號或老師"
            className="h-10 w-full bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4. 課程勾選清單（Mobile-friendly 觸控按鈕） */}
      <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-[#DCECEF] bg-white p-2">
        {filteredCourses.length > 0 ? (
          filteredCourses.slice(0, 40).map((course) => {
            const checked = selectedCourseIds.includes(course.id);
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => toggleCourse(course)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                  checked
                    ? "bg-[#E8F5F8] font-bold text-[#1e5bb8]"
                    : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {course.courseName}
                    {course.courseCode ? (
                      <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                        {course.courseCode}
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {course.departmentName}
                    {!course.isGeneral ? ` · ${course.grade}` : ""}
                    {course.professor ? ` · ${course.professor}` : ""}
                  </p>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    checked
                      ? "border-[#2B7FA3] bg-[#2B7FA3] text-white"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })
        ) : (
          <div className="p-4 text-center text-xs text-slate-500">
            此系所尚未匯入對應課程，您可直接點選下方「其他 / 通用教材」或手動輸入課程名稱。
            <div className="mt-2">
              <button
                type="button"
                onClick={() => toggleCourse(GENERAL_COURSE_OPTION)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-200"
              >
                + 選擇「其他 / 通用教材」
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. 補充課程名稱與授課老師（可手動微調） */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            主要課程名稱（若清單無對應可手動輸入）
          </label>
          <input
            type="text"
            value={customCourseName}
            onChange={(e) => onChangeCustomCourseName(e.target.value)}
            placeholder="例如：微積分（上）、通識選修"
            className="w-full rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            授課教師（選填）
          </label>
          <input
            type="text"
            value={instructor}
            onChange={(e) => onChangeInstructor(e.target.value)}
            placeholder="例如：林志明 教授"
            className="w-full rounded-xl border border-[#DCECEF] bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2B7FA3]"
          />
        </div>
      </div>
    </div>
  );
}
