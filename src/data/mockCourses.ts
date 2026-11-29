import { GradeLevel } from "@/types/rebook";

export interface CourseItem {
  id: string;
  collegeId: string;
  departmentId: string;
  departmentName: string;
  departmentShort: string;
  grade: GradeLevel;
  courseName: string;
  category: "選修分類" | "待確認";
  source: string;
  status: "正常" | "待確認";
  note: string;
}

interface RawCourseSeed {
  collegeId: string;
  departmentId: string;
  departmentName: string;
  departmentShort: string;
  code: string;
  sourceLabel: string;
  grades: [string, string, string, string];
}

const XS = "系選（選修分類）";

const RAW_COURSE_SEEDS: RawCourseSeed[] = [
  {
    collegeId: "eecs",
    departmentId: "ie-mgmt",
    departmentName: "工業工程學系管理組",
    departmentShort: "工工管理組",
    code: "IE-A",
    sourceLabel: "工管系",
    grades: [
      "自然科學與人工智慧導論、經濟學、微積分（上）、計算機概論（一）、工業會計、英語聽講（一）、文學經典閱讀（一）",
      "工程經濟、機率與統計（一）、線性代數、人因工程、電子電路概論",
      `作業研究（上）、設施規劃、設施規劃實驗、${XS}、行銷學、統計程式R入門、電腦輔助設計與製造、醫療品質管理、循環經濟導論、工業工程專題（一）、科技管理、多準則決策分析`,
      "工業工程實務（一）、工業工程總結實踐",
    ],
  },
  {
    collegeId: "eecs",
    departmentId: "ie-eng",
    departmentName: "工業工程學系工程組",
    departmentShort: "工工工程組",
    code: "IE-B",
    sourceLabel: "工工系",
    grades: [
      "自然科學與人工智慧導論、微積分(上)、普通物理(一)、計算機概論(一)、工作研究、工作研究實驗、英語聽講（一）、文學經典閱讀",
      "電路實驗、機率與統計（一）、工程圖學、電路學、電路實驗",
      `作業研究（上）、生產計劃與管制、生產計劃與管制實驗、品質管制、品質管制實驗、${XS}、組織行為、製造程序、工業工程專題（一）、供應鏈管理`,
      "工業工程實務（一）、工業工程總結實踐",
    ],
  },
  {
    collegeId: "eecs",
    departmentId: "elec",
    departmentName: "電機工程學系",
    departmentShort: "電機",
    code: "EE",
    sourceLabel: "電機工程學系",
    grades: [
      "微積分（上）、普通物理（一）、普通物理實驗（一）、計算機概論（一）、線性代數、邏輯設計與實驗、微積分（下）、普通物理（二）、普通物理實驗（二）、計算機概論（二）、電路學（一）、電路實驗、工程數學（一）",
      "工程數學（二）、電路學（二）、電子學（一）、電子實驗、機率與統計、訊號與系統、電子學（二）、電力系統、類比電路實驗",
      "微處理機實驗、控制工程、通信原理、電磁學、專題研究（一）",
      "專題研究（二）",
    ],
  },
  {
    collegeId: "quantum",
    departmentId: "aibda",
    departmentName: "智慧運算與大數據學士班",
    departmentShort: "智慧大數據",
    code: "SC",
    sourceLabel: "智慧運算與大數據",
    grades: [
      "微積分（上）、微積分（下）、普通物理、普通物理實驗、計算機概論（一）、計算機概論（二）、線性代數、近代物理",
      "電路學、電路實驗、資料結構學、工程數學（一）、機率與統計、訊號與系統、演算法、人工智慧概論、資料探勘",
      "機器學習、深度學習、應用統計、社群網路分析、量子計算與通訊導論、量子計算平台實作、數據與運算講座（一）、專題實作（一）",
      "數據與運算講座（二）、專題實作（二）",
    ],
  },
  {
    collegeId: "eecs",
    departmentId: "uwm",
    departmentName:
      "中原大學美國威大密爾瓦基分校電機與資訊工程雙學士學位學程",
    departmentShort: "威大雙學位",
    code: "WM",
    sourceLabel: "雙學士學位學程",
    grades: [
      "微積分（一）、計算機概論（一）、電機導論、普通化學、普通化學實驗、技術寫作、電資導論、計算機概論（二）、微積分（二）、普通物理（一）、普通物理實驗（一）、電路學（一）、環境藝術、文明與環境的建設",
      "西洋弦樂器演奏賞析、工程數學（一）、微積分（三）、普通物理（二）、普通物理實驗（二）、電子學（一）、科技運作原理、全球化大議題、電路學（二）、訊號與系統機率與統計、工程倫理、創新與創業思維導論",
      "",
      "",
    ],
  },
  {
    collegeId: "eecs",
    departmentId: "ee",
    departmentName: "電子工程學系",
    departmentShort: "電子工程",
    code: "EL",
    sourceLabel: "電子工程學系",
    grades: [
      "普通物理（一）、微積分（上）、計算機概論（一）、計算機概論實驗（一）、數位邏輯電路設計、普通物理（二）、微積分（下）、計算機概論（二）、計算機概論實驗（二）、線性代數",
      "電路實驗、工程數學（一）、機率與統計、電子學（一）、電路學（一）、電子實驗、工程數學（二）、電子學（二）、電路學（二）",
      "電磁學(一)、電子系統實驗、專題實作(一)",
      "專題實作(二)",
    ],
  },
];

const GRADE_LABELS: GradeLevel[] = ["大一", "大二", "大三", "大四"];

function buildCourses(): CourseItem[] {
  const list: CourseItem[] = [];

  for (const seed of RAW_COURSE_SEEDS) {
    seed.grades.forEach((rawLine, gradeIdx) => {
      if (!rawLine.trim()) return;
      const seen = new Map<string, { item: CourseItem; dup: number }>();
      let seq = 0;

      for (const name of rawLine.split("、").filter(Boolean)) {
        const existing = seen.get(name);
        if (existing) {
          existing.dup += 1;
          existing.item.note = `原始清單重複出現 ${existing.dup} 次，已保留 1 筆`;
          continue;
        }

        seq += 1;
        const item: CourseItem = {
          id: `${seed.code}-g${gradeIdx + 1}-${String(seq).padStart(2, "0")}`,
          collegeId: seed.collegeId,
          departmentId: seed.departmentId,
          departmentName: seed.departmentName,
          departmentShort: seed.departmentShort,
          grade: GRADE_LABELS[gradeIdx],
          courseName: name,
          category: name === XS ? "選修分類" : "待確認",
          source: `${seed.sourceLabel}原始資料`,
          status: name === "訊號與系統機率與統計" ? "待確認" : "正常",
          note:
            name === "訊號與系統機率與統計"
              ? "原始名稱無分隔符號，可能為兩門課，待確認"
              : name === XS
                ? "選修分類，非一般課程"
                : "",
        };

        seen.set(name, { item, dup: 1 });
        list.push(item);
      }
    });
  }

  return list;
}

export const INITIAL_COURSES: CourseItem[] = buildCourses();
