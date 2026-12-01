export interface VisionSignals {
  series?: string | null;
  title?: string | null;
  levelOrVolume?: string | null;
  skillFocus?: string | null;
  edition?: string | null;
  publisher?: string | null;
  authors?: string[];
  isbn?: string | null;
}

export interface BookVerificationCandidate {
  title: string;
  author?: string;
  publisher?: string;
  edition?: string;
  isbn13?: string;
  series?: string;
  levelOrVolume?: string;
  skillFocus?: string;
}

export interface ConsistencyResult {
  hasConflict: boolean;
  confidence: "high" | "medium" | "low";
  conflictReasons: string[];
}

const KNOWN_TEXTBOOK_SERIES: Array<{ name: string; aliases: string[] }> = [
  { name: "Skillful", aliases: ["skillful"] },
  { name: "Q: Skills for Success", aliases: ["q: skills for success", "skills for success", "q skills"] },
  { name: "NorthStar", aliases: ["northstar", "north star"] },
  { name: "Pathways", aliases: ["pathways"] },
  { name: "Unlock", aliases: ["unlock"] },
  { name: "Prism", aliases: ["prism"] },
  { name: "Top Notch", aliases: ["top notch"] },
  { name: "Interchange", aliases: ["interchange"] },
  { name: "American English File", aliases: ["american english file"] },
];

const PUBLISHER_FAMILIES: Array<{ name: string; aliases: string[] }> = [
  { name: "Macmillan", aliases: ["macmillan"] },
  { name: "Oxford", aliases: ["oxford", "oup"] },
  { name: "Cambridge", aliases: ["cambridge", "cup"] },
  { name: "Pearson", aliases: ["pearson", "longman"] },
  { name: "National Geographic / Cengage", aliases: ["national geographic", "cengage", "heinle"] },
  { name: "McGraw-Hill", aliases: ["mcgraw"] },
];

function detectSeries(text: string): string | null {
  const lower = text.toLowerCase();
  for (const s of KNOWN_TEXTBOOK_SERIES) {
    if (s.aliases.some((a) => lower.includes(a))) {
      return s.name;
    }
  }
  return null;
}

function detectPublisherFamily(text?: string | null): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const p of PUBLISHER_FAMILIES) {
    if (p.aliases.some((a) => lower.includes(a))) {
      return p.name;
    }
  }
  return null;
}

function extractLevel(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/(?:level|book|vol(?:ume)?|冊|級)?\s*\b([1-6]|I{1,3}|IV|V)\b/i);
  if (m) return m[1].toUpperCase();
  const num = text.match(/\b([1-6])\b/);
  return num ? num[1] : null;
}

function detectSkillFocus(text?: string | null): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/reading\s*(?:and|&)\s*writing/.test(lower)) return "Reading & Writing";
  if (/listening\s*(?:and|&)\s*speaking/.test(lower)) return "Listening & Speaking";
  return null;
}

function extractEditionOrdinal(text?: string | null): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/1st|first|第\s*[1一]\s*版/.test(lower)) return "1";
  if (/2nd|second|第\s*[2二]\s*版/.test(lower)) return "2";
  if (/3rd|third|第\s*[3三]\s*版/.test(lower)) return "3";
  if (/4th|fourth|第\s*[4四]\s*版/.test(lower)) return "4";
  if (/5th|fifth|第\s*[5五]\s*版/.test(lower)) return "5";
  return null;
}

/**
 * 一致性交叉比對層：比對視覺辨識訊號與候選書目的系列名、冊次、技能方向、版次與出版社
 */
export function verifyBookConsistency(
  visionSignals: VisionSignals,
  bookCandidate: BookVerificationCandidate
): ConsistencyResult {
  const conflictReasons: string[] = [];

  const vFullText = [
    visionSignals.series,
    visionSignals.title,
    visionSignals.levelOrVolume,
    visionSignals.skillFocus,
  ]
    .filter(Boolean)
    .join(" ");
  const cFullText = [
    bookCandidate.series,
    bookCandidate.title,
    bookCandidate.levelOrVolume,
    bookCandidate.skillFocus,
  ]
    .filter(Boolean)
    .join(" ");

  // 1. 系列名稱比對
  const vSeries =
    (visionSignals.series ? detectSeries(visionSignals.series) : null) ??
    detectSeries(vFullText);
  const cSeries =
    (bookCandidate.series ? detectSeries(bookCandidate.series) : null) ??
    detectSeries(cFullText);

  if (vSeries && cSeries && vSeries !== cSeries) {
    conflictReasons.push(
      `系列名稱衝突：封面辨識為「${vSeries}」，但查詢到的書目為「${cSeries}」`
    );
  }

  // 2. 冊次 / 級數比對
  const vLevel =
    extractLevel(visionSignals.levelOrVolume) ?? extractLevel(visionSignals.title);
  const cLevel =
    extractLevel(bookCandidate.levelOrVolume) ?? extractLevel(bookCandidate.title);
  if (vLevel && cLevel && vLevel !== cLevel) {
    conflictReasons.push(
      `冊次／級數不一致：封面為 Level ${vLevel}，但候選書目為 Level ${cLevel}`
    );
  }

  // 3. 技能方向比對（Reading & Writing vs Listening & Speaking）
  const vSkill =
    detectSkillFocus(visionSignals.skillFocus) ?? detectSkillFocus(visionSignals.title);
  const cSkill =
    detectSkillFocus(bookCandidate.skillFocus) ?? detectSkillFocus(bookCandidate.title);
  if (vSkill && cSkill && vSkill !== cSkill) {
    conflictReasons.push(
      `技能方向不同：封面為「${vSkill}」，但候選書目為「${cSkill}」`
    );
  }

  // 4. 出版社比對
  const vPub = detectPublisherFamily(visionSignals.publisher);
  const cPub = detectPublisherFamily(bookCandidate.publisher);
  if (vPub && cPub && vPub !== cPub) {
    conflictReasons.push(
      `出版社衝突：封面為「${vPub}」，但候選書目為「${cPub}」`
    );
  }

  // 5. 版次比對
  const vEd =
    extractEditionOrdinal(visionSignals.edition) ??
    extractEditionOrdinal(visionSignals.title);
  const cEd =
    extractEditionOrdinal(bookCandidate.edition) ??
    extractEditionOrdinal(bookCandidate.title);
  if (vEd && cEd && vEd !== cEd) {
    conflictReasons.push(
      `版次不一致：封面為第 ${vEd} 版，但候選書目為第 ${cEd} 版`
    );
  }

  // 6. 一般書名 token 重疊度檢查（當未命中知名系列時仍能抓出完全不同的書）
  if (!vSeries && !cSeries && visionSignals.title && bookCandidate.title) {
    const tokA = new Set(
      visionSignals.title
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    );
    const tokB = new Set(
      bookCandidate.title
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    );
    if (tokA.size >= 2 && tokB.size >= 2) {
      let overlap = 0;
      tokA.forEach((t) => {
        if (tokB.has(t)) overlap += 1;
      });
      if (overlap / Math.min(tokA.size, tokB.size) < 0.35) {
        conflictReasons.push(
          `書名差異過大：封面為「${visionSignals.title}」，但候選書目為「${bookCandidate.title}」`
        );
      }
    }
  }

  const hasConflict = conflictReasons.length > 0;
  const confidence: ConsistencyResult["confidence"] = hasConflict
    ? "low"
    : vSeries || (vPub && cPub) || (vLevel && cLevel)
      ? "high"
      : "medium";

  return {
    hasConflict,
    confidence,
    conflictReasons,
  };
}
