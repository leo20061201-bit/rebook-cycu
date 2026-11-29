/**
 * 二手好物單一資料來源（示範資料）
 * 注意：所有商品、賣家資料與互動紀錄僅存在瀏覽器頁面記憶體中，重新整理後將還原為初始示範資料。
 */

export type GoodsCategoryTuple = readonly [id: string, name: string, svg: string];

/**
 * 分類單一資料來源：[代號, 名稱, 內嵌 SVG]
 * 之後新增、修改、刪除分類只需調整此陣列。
 */
export const GOODS_CATEGORIES: readonly GoodsCategoryTuple[] = [
  [
    "stationery",
    "文具用品",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e7effb"/>
      <rect x="28" y="26" width="46" height="64" rx="10" fill="#ffffff" stroke="#1e5bb8" stroke-width="4"/>
      <rect x="28" y="26" width="12" height="64" rx="5" fill="#1e5bb8"/>
      <line x1="48" y1="42" x2="66" y2="42" stroke="#8fb4ea" stroke-width="4" stroke-linecap="round"/>
      <line x1="48" y1="54" x2="66" y2="54" stroke="#8fb4ea" stroke-width="4" stroke-linecap="round"/>
      <line x1="48" y1="66" x2="60" y2="66" stroke="#8fb4ea" stroke-width="4" stroke-linecap="round"/>
      <g transform="translate(68 38) rotate(24)">
        <rect x="0" y="6" width="14" height="44" rx="4" fill="#f2c14e" stroke="#232d3d" stroke-width="3"/>
        <rect x="0" y="6" width="14" height="9" rx="3" fill="#ec6a5a" stroke="#232d3d" stroke-width="3"/>
        <polygon points="0,50 14,50 7,62" fill="#efe4d6" stroke="#232d3d" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="5,58 9,58 7,62" fill="#232d3d"/>
      </g>
    </svg>`,
  ],
  [
    "calc",
    "計算機",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e7effb"/>
      <rect x="30" y="20" width="60" height="80" rx="14" fill="#1e5bb8"/>
      <rect x="38" y="29" width="44" height="20" rx="6" fill="#e1e9dd"/>
      <line x1="58" y1="39" x2="75" y2="39" stroke="#2e9d62" stroke-width="4" stroke-linecap="round"/>
      <rect x="39" y="57" width="11" height="9" rx="3" fill="#ffffff"/>
      <rect x="54.5" y="57" width="11" height="9" rx="3" fill="#ffffff"/>
      <rect x="70" y="57" width="11" height="9" rx="3" fill="#f2c14e"/>
      <rect x="39" y="70" width="11" height="9" rx="3" fill="#ffffff"/>
      <rect x="54.5" y="70" width="11" height="9" rx="3" fill="#ffffff"/>
      <rect x="70" y="70" width="11" height="9" rx="3" fill="#f2c14e"/>
      <rect x="39" y="83" width="26.5" height="9" rx="3" fill="#8fb4ea"/>
      <rect x="70" y="83" width="11" height="9" rx="3" fill="#ec6a5a"/>
    </svg>`,
  ],
  [
    "dorm",
    "宿舍用品",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#efe4d6"/>
      <path d="M36 92 C36 84 84 84 84 92 L84 96 L36 96 Z" fill="#1e5bb8"/>
      <path d="M64 86 L68 58 L54 40" stroke="#232d3d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="68" cy="58" r="4.5" fill="#f2c14e"/>
      <path d="M32 48 L50 28 L66 42 L44 58 Z" fill="#f2c14e" stroke="#232d3d" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M33 56 C38 62 46 62 50 56" stroke="#ec6a5a" stroke-width="4" stroke-linecap="round"/>
      <line x1="30" y1="64" x2="26" y2="70" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/>
      <line x1="40" y1="68" x2="39" y2="75" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/>
      <line x1="51" y1="66" x2="54" y2="72" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  ],
  [
    "tech",
    "3C 電子",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e7effb"/>
      <rect x="26" y="24" width="42" height="72" rx="10" fill="#232d3d"/>
      <rect x="31" y="32" width="32" height="52" rx="5" fill="#8fb4ea"/>
      <circle cx="47" cy="89" r="3" fill="#ffffff"/>
      <path d="M58 58 C58 40 94 40 94 58" stroke="#1e5bb8" stroke-width="5" stroke-linecap="round"/>
      <rect x="53" y="56" width="11" height="20" rx="5.5" fill="#ec6a5a"/>
      <rect x="88" y="56" width="11" height="20" rx="5.5" fill="#ec6a5a"/>
      <circle cx="47" cy="48" r="7" fill="#f2c14e"/>
    </svg>`,
  ],
  [
    "art",
    "美術用品",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#fdeef2"/>
      <path d="M58 26 C35 26 22 44 24 64 C26 84 44 92 64 90 C78 88 86 78 82 68 C78 60 68 62 66 56 C64 50 74 44 74 36 C74 28 66 26 58 26 Z" fill="#efe4d6" stroke="#232d3d" stroke-width="3.5"/>
      <circle cx="42" cy="46" r="6" fill="#ec6a5a"/>
      <circle cx="56" cy="39" r="5.5" fill="#f2c14e"/>
      <circle cx="37" cy="63" r="6" fill="#1e5bb8"/>
      <circle cx="50" cy="76" r="5.5" fill="#2e9d62"/>
      <circle cx="71" cy="74" r="5" fill="#ffffff" stroke="#232d3d" stroke-width="2.5"/>
      <g transform="translate(68 22) rotate(28)">
        <rect x="4" y="18" width="8" height="46" rx="4" fill="#1e5bb8"/>
        <path d="M4 18 C2 8 8 2 10 10 C12 14 12 18 12 18 Z" fill="#ec6a5a"/>
      </g>
    </svg>`,
  ],
  [
    "eng",
    "工程用品",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e1e9dd"/>
      <polygon points="24,88 24,30 82,88" fill="#f2c14e" stroke="#232d3d" stroke-width="3.5" stroke-linejoin="round"/>
      <polygon points="36,76 36,52 60,76" fill="#e1e9dd" stroke="#232d3d" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="78" cy="34" r="7" fill="#1e5bb8"/>
      <line x1="78" y1="22" x2="78" y2="27" stroke="#232d3d" stroke-width="4" stroke-linecap="round"/>
      <line x1="75" y1="40" x2="60" y2="88" stroke="#1e5bb8" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="81" y1="40" x2="96" y2="88" stroke="#1e5bb8" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M66 64 Q78 70 90 64" stroke="#ec6a5a" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  ],
  [
    "life",
    "生活用品",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e1f5ea"/>
      <path d="M34 48 L76 48 L73 82 C72 89 66 94 55 94 C44 94 38 89 37 82 Z" fill="#ffffff" stroke="#1e5bb8" stroke-width="4" stroke-linejoin="round"/>
      <path d="M76 54 L84 54 C90 54 93 59 93 64 C93 70 89 75 82 75 L74 75" stroke="#1e5bb8" stroke-width="4" stroke-linecap="round"/>
      <rect x="42" y="56" width="26" height="10" rx="5" fill="#ec6a5a"/>
      <path d="M44 38 C42 32 48 28 45 22" stroke="#2e9d62" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M56 36 C54 30 60 26 57 20" stroke="#2e9d62" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M68 38 C66 32 72 28 69 22" stroke="#2e9d62" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  ],
  [
    "bag",
    "包包／配件",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#e7effb"/>
      <path d="M48 30 C48 22 72 22 72 30" stroke="#232d3d" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="32" y="32" width="56" height="62" rx="20" fill="#1e5bb8"/>
      <path d="M32 52 C32 42 88 42 88 52 L88 58 L32 58 Z" fill="#8fb4ea"/>
      <rect x="41" y="64" width="38" height="22" rx="8" fill="#ffffff"/>
      <rect x="52" y="52" width="16" height="8" rx="4" fill="#f2c14e"/>
      <line x1="48" y1="71" x2="72" y2="71" stroke="#ec6a5a" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  ],
  [
    "other",
    "其他",
    `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none">
      <circle cx="60" cy="60" r="52" fill="#efe4d6"/>
      <rect x="28" y="42" width="64" height="50" rx="8" fill="#f2c14e" stroke="#232d3d" stroke-width="3.5"/>
      <polygon points="28,42 42,26 78,26 92,42" fill="#ffe08a" stroke="#232d3d" stroke-width="3.5" stroke-linejoin="round"/>
      <line x1="60" y1="26" x2="60" y2="92" stroke="#232d3d" stroke-width="3"/>
      <rect x="51" y="42" width="18" height="14" rx="2" fill="#ec6a5a"/>
      <rect x="68" y="72" width="16" height="10" rx="3" fill="#ffffff" stroke="#232d3d" stroke-width="2"/>
    </svg>`,
  ],
] as const;

export type GoodsCondition = "全新" | "近全新" | "良好" | "普通";
export type GoodsStatus = "販售中" | "已售出";

export interface GoodsPhoto {
  bg: string;
  sc: number;
  rot: number;
}

export interface GoodItem {
  id: string;
  cat: string;
  title: string;
  price: number;
  cond: GoodsCondition;
  qty: number;
  status: GoodsStatus;
  sellerId: string;
  created: string; // ISO 時間字串
  photos: GoodsPhoto[];
  place: string[];
  methods: string[];
  u: string; // 使用時間
  f: string; // 功能及使用情況
  a: string; // 外觀狀況
  n: string; // 提醒買家
}

/**
 * 商品單一資料來源（5 個示範商品，涵蓋 calc、dorm、tech[已售出]、eng[數量2、4張照]、bag）
 * 其餘分類（stationery, art, life, other）保持空陣列以驗證空狀態。
 */
export const GOODS: GoodItem[] = [
  {
    id: "g101",
    cat: "calc",
    title: "（示範）CASIO fx-991ES PLUS 工程用計算機",
    price: 380,
    cond: "近全新",
    qty: 1,
    status: "販售中",
    sellerId: "s1",
    created: "2026-11-27T18:20:00+08:00",
    photos: [
      { bg: "#e7effb", sc: 1, rot: 0 },
      { bg: "#efe4d6", sc: 1.08, rot: -5 },
      { bg: "#e1e9dd", sc: 0.94, rot: 5 },
    ],
    place: ["全人村 7-11 前", "工學館一樓中庭", "張靜愚圖書館正門"],
    methods: ["校園面交", "其他：校內宿舍區自取"],
    u: "大一微積分與工數課程使用約 1 學期",
    f: "所有按鍵回彈正常、太陽能與電池雙供電皆穩定運作，通過國家考試規格",
    a: "附原廠滑蓋保護殼，螢幕與機身無明顯刮傷，僅背面有微弱使用痕跡",
    n: "大考前夕建議提早預約面交，現場可開機測試各函數鍵功能",
  },
  {
    id: "g102",
    cat: "dorm",
    title: "（示範）Chimei 奇美護眼 LED 折疊式桌燈",
    price: 450,
    cond: "良好",
    qty: 1,
    status: "販售中",
    sellerId: "s2",
    created: "2026-11-25T14:05:00+08:00",
    photos: [
      { bg: "#efe4d6", sc: 1, rot: 0 },
      { bg: "#e7effb", sc: 1.06, rot: 4 },
    ],
    place: ["力行宿舍大廳", "恩慈宿舍門口", "活動中心廣場"],
    methods: ["校園面交", "其他：校內宅配（需自付運費）"],
    u: "大一至大二住校期間使用約 1.5 年",
    f: "四段觸控調光與色溫切換正常，無閃頻問題，USB 充電孔可正常供電",
    a: "燈臂關節穩固不垂頭，底座白色烤漆有一處約 0.5cm 輕微擦痕",
    n: "附原廠電源線但無原紙盒，面交時會用防撞袋包好",
  },
  {
    id: "g103",
    cat: "tech",
    title: "（示範）Logitech 羅技 M350 鵝卵石無線滑鼠",
    price: 320,
    cond: "近全新",
    qty: 0,
    status: "已售出",
    sellerId: "s1",
    created: "2026-11-20T09:30:00+08:00",
    photos: [
      { bg: "#e7effb", sc: 1, rot: 0 },
      { bg: "#fdeef2", sc: 1.05, rot: -4 },
    ],
    place: ["管理大樓一樓", "真知教學大樓門口"],
    methods: ["校園面交"],
    u: "實習報告期間備用約 3 個月",
    f: "支援藍牙與 USB 接收器雙模式連線，靜音微動按鍵與滾輪均正常",
    a: "霧面白色外殼乾淨無泛黃，底部鐵氟龍鼠貼幾乎無磨損",
    n: "此商品已於校內面交完成並售出，僅供紀錄瀏覽",
  },
  {
    id: "g104",
    cat: "eng",
    title: "（示範）STAEDTLER 專業製圖圓規＋30cm 三角板組",
    price: 260,
    cond: "良好",
    qty: 2,
    status: "販售中",
    sellerId: "s3",
    created: "2026-11-28T21:15:00+08:00",
    photos: [
      { bg: "#e1e9dd", sc: 1, rot: 0 },
      { bg: "#e7effb", sc: 1.08, rot: -6 },
      { bg: "#efe4d6", sc: 0.92, rot: 6 },
      { bg: "#e1f5ea", sc: 1.04, rot: -3 },
    ],
    place: ["設計學院中庭", "建築館系辦前", "中原正門警衛室旁"],
    methods: ["校園面交", "其他：系館置物櫃自取"],
    u: "大一基本設計與工程圖學課程使用 2 學期",
    f: "圓規中軸微調齒輪緊實不滑牙，附備用筆芯盒；三角板刻度清晰無斷裂",
    a: "透明壓克力尺面有正常繪圖摩擦細紋，不影響精準度與讀數",
    n: "共有 2 組相同規格現貨，可單買一組或兩組一起帶走",
  },
  {
    id: "g105",
    cat: "bag",
    title: "（示範）Doughnut Macaroon 15 吋防潑水筆電後背包",
    price: 680,
    cond: "全新",
    qty: 1,
    status: "販售中",
    sellerId: "s2",
    created: "2026-11-29T11:45:00+08:00",
    photos: [
      { bg: "#e7effb", sc: 1, rot: 0 },
      { bg: "#e1f5ea", sc: 1.05, rot: 5 },
      { bg: "#efe4d6", sc: 0.96, rot: -4 },
    ],
    place: ["學生活動中心一樓", "實踐樓穿堂", "全人村廣場"],
    methods: ["校園面交", "其他：校內宅配（需自付運費）"],
    u: "全新未背過（僅拆封檢查尺寸，吊牌仍在）",
    f: "內部有加厚筆電夾層、雙側水壺袋與多格收納層，拉鍊滑順好拉",
    a: "海軍藍拼米白配色完全無髒污、無壓痕，防潑水尼龍布面挺拔",
    n: "可裝下 15.6 吋筆電與厚重原文書，歡迎面交現場確認容量",
  },
];

export interface SellerProfile {
  name: string;
  dept: string;
  rat: number;
  n: number;
  done: number;
  rv: readonly [reviewer: string, stars: number, comment: string, date: string][];
  tx: readonly [title: string, price: number, date: string][];
}

/**
 * 賣家單一資料來源（3 位示範賣家）
 */
export const SELLERS: Record<string, SellerProfile> = {
  s1: {
    name: "電機三・阿翰",
    dept: "電機工程學系 大三",
    rat: 4.9,
    n: 18,
    done: 21,
    rv: [
      ["資工二・小柔", 5, "計算機功能完全正常，阿翰還教我怎麼切換模式，人超好！", "2026/11/21"],
      ["機械二・Kai", 5, "面交超準時，滑鼠保養得跟新的一樣。", "2026/11/20"],
      ["工工三・小晴", 4, "回覆很快，全人村面交很方便。", "2026/11/08"],
    ],
    tx: [
      ["Logitech 羅技 M350 無線滑鼠", 320, "2026/11/20"],
      ["數位邏輯設計實驗麵包板組", 180, "2026/11/08"],
      ["Type-C 多合一轉接器", 350, "2026/10/19"],
    ],
  },
  s2: {
    name: "資管四・Yuna",
    dept: "資訊管理學系 大四",
    rat: 5.0,
    n: 14,
    done: 16,
    rv: [
      ["財金一・小安", 5, "學姊包裝得很仔細，桌燈線材都整理好了！", "2026/11/16"],
      ["企管二・子軒", 5, "價格佛心，溝通非常愉快。", "2026/10/29"],
    ],
    tx: [
      ["IKEA 宿舍床邊置物掛籃", 150, "2026/11/16"],
      ["筆電鋁合金散熱支架", 290, "2026/10/29"],
    ],
  },
  s3: {
    name: "建築二・Leo",
    dept: "建築學系 大二",
    rat: 4.8,
    n: 9,
    done: 11,
    rv: [
      ["室設一・Mina", 5, "製圖工具很齊全，還多送了我幾支針筆！", "2026/11/12"],
      ["土木二・大宇", 5, "在設計學院拿貨超方便，品質很棒。", "2026/10/14"],
    ],
    tx: [
      ["A3 攜帶式製圖板（含平行尺）", 550, "2026/11/12"],
      ["模型切割墊＋筆刀組", 140, "2026/10/14"],
    ],
  },
};

/**
 * 轉義 HTML 特殊字元，防止使用者輸入造成 XSS 或格式錯亂
 */
export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * 格式化 ISO 時間字串為 2026/11/27 18:20
 */
export function formatGoodsTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
