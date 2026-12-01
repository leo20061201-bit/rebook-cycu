export interface EmissionBreakdown {
  paperAndPulpKg: number;
  printingAndBindingKg: number;
  packagingAndLogisticsKg: number;
  totalKgPerBook: number;
}

export interface TextbookCarbonProfile {
  id: "light" | "standard" | "hardcover";
  label: string;
  description: string;
  avgWeightKg: number;
  equivalentA4Sheets: number;
  breakdown: EmissionBreakdown;
}

export interface SustainabilityReference {
  id: string;
  title: string;
  organization: string;
  url: string;
  roleInEstimation: string;
}

/**
 * 依據台灣環境部產品碳足跡資訊網（CFP_P_02 / 紙製印刷品 CFP-PCR）、
 * 文化部文化產業減碳淨零主題網與溫室氣體盤查邊界所建立之教科書循環減碳係數模型。
 *
 * 計算說明：
 * - 紙漿與造紙階段：參考一般文化用紙／影印紙（每包 500 張 A4 約 3.8 kg CO2e，約 0.0076 kg CO2e/張）
 *   與紙類原物料每公斤約 1.6~1.8 kg CO2e 之生命週期係數推估。
 * - 印刷油墨與裝訂製程：依據環境部《紙製印刷品產品類別規則 CFP-PCR》製程電力與耗材邊界估算。
 * - 包裝與通路配送：校內面交可免除網購寄送之紙箱包材與貨運配送里程碳排。
 */
export const TEXTBOOK_CARBON_PROFILES: TextbookCarbonProfile[] = [
  {
    id: "light",
    label: "一般平裝／薄本講義",
    description: "約 200~280 頁、書重約 0.55 kg（通識、國文、基礎教材）",
    avgWeightKg: 0.55,
    equivalentA4Sheets: 260,
    breakdown: {
      paperAndPulpKg: 1.0,
      printingAndBindingKg: 0.52,
      packagingAndLogisticsKg: 0.28,
      totalKgPerBook: 1.8,
    },
  },
  {
    id: "standard",
    label: "標準大專教科書（預設基準）",
    description: "約 350~420 頁、書重約 0.75 kg（中文專業教材、外語課本）",
    avgWeightKg: 0.75,
    equivalentA4Sheets: 375,
    breakdown: {
      paperAndPulpKg: 1.35,
      printingAndBindingKg: 0.65,
      packagingAndLogisticsKg: 0.3,
      totalKgPerBook: 2.3,
    },
  },
  {
    id: "hardcover",
    label: "原文厚冊／理工精裝教材",
    description: "約 600~900 頁、書重約 1.15 kg（微積分、工程數學、原文大部頭）",
    avgWeightKg: 1.15,
    equivalentA4Sheets: 560,
    breakdown: {
      paperAndPulpKg: 1.9,
      printingAndBindingKg: 0.85,
      packagingAndLogisticsKg: 0.35,
      totalKgPerBook: 3.1,
    },
  },
];

export const TREE_ANNUAL_ABSORPTION_KG = 12; // 單株林木年均固碳量保守參考值（約 12 kg CO2e / 年）
export const SHEETS_PER_TREE = 8333; // 約 1 棵樹可製成約 8,333 張 A4 紙張（業界常見換算基準）

export const SUSTAINABILITY_REFERENCES: SustainabilityReference[] = [
  {
    id: "moenv-cfp",
    title: "產品碳足跡資訊網",
    organization: "環境部",
    url: "https://www.moenv.gov.tw/information-service/thematic-website/2943.html",
    roleInEstimation:
      "查詢國內依 ISO 14067 查證之產品碳足跡標籤及《紙製印刷品產品類別規則（CFP-PCR）》邊界定義。",
  },
  {
    id: "moenv-cfp-p02",
    title: "環境資料開放平台｜碳足跡排放係數資料集（CFP_P_02）",
    organization: "環境部",
    url: "https://data.moenv.gov.tw/dataset/detail/CFP_P_02",
    roleInEstimation:
      "作為紙漿、紙張原料與運輸服務二級排放係數及宣告單位（kg、張、件）之查核依據。",
  },
  {
    id: "carbon0",
    title: "淨零研究所｜產品碳足跡係數資料庫",
    organization: "淨零研究所",
    url: "https://carbon0.com.tw/factors/products",
    roleInEstimation:
      "比對不同紙製品與印刷品之生命週期排放係數及宣告單位差異，避免跨單位混用。",
  },
  {
    id: "moc-cicrnz",
    title: "文化產業減碳淨零主題網｜碳排放計算器",
    organization: "文化部",
    url: "https://cicrnz.moc.gov.tw/toolBox/carbonCalculation",
    roleInEstimation:
      "參考出版、書籍印刷與文化事業營運活動之碳排放盤查與計算工具架構。",
  },
  {
    id: "moenv-ghg",
    title: "事業溫室氣體排放量資訊平台",
    organization: "環境部氣候變遷署",
    url: "https://ghgregistry.moenv.gov.tw/epa_ghg/",
    roleInEstimation:
      "對齊範疇三採購紙製品盤查口徑與國內電力排碳係數基準。",
  },
];

export function calculateCarbonImpact(
  bookCount: number,
  profile: TextbookCarbonProfile
) {
  const safeCount = Math.max(0, bookCount);
  const totalCarbonKg = Number(
    (safeCount * profile.breakdown.totalKgPerBook).toFixed(1)
  );
  const paperAndPulpKg = Number(
    (safeCount * profile.breakdown.paperAndPulpKg).toFixed(1)
  );
  const printingAndBindingKg = Number(
    (safeCount * profile.breakdown.printingAndBindingKg).toFixed(1)
  );
  const packagingAndLogisticsKg = Number(
    (safeCount * profile.breakdown.packagingAndLogisticsKg).toFixed(1)
  );
  const paperSheetsSaved = Math.round(safeCount * profile.equivalentA4Sheets);
  const paperWeightKg = Number((safeCount * profile.avgWeightKg).toFixed(1));
  const treesEquivalentByPaper = Number(
    (paperSheetsSaved / SHEETS_PER_TREE).toFixed(1)
  );
  const treesAnnualOffset = Number(
    (totalCarbonKg / TREE_ANNUAL_ABSORPTION_KG).toFixed(1)
  );

  return {
    totalCarbonKg,
    paperAndPulpKg,
    printingAndBindingKg,
    packagingAndLogisticsKg,
    paperSheetsSaved,
    paperWeightKg,
    treesEquivalentByPaper,
    treesAnnualOffset,
  };
}
