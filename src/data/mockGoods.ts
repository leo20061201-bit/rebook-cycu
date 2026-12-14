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
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><rect x="22" y="20" width="46" height="70" rx="5" fill="#2f6fbd"/><rect x="28" y="20" width="4" height="70" fill="#1e4f8f"/><rect x="38" y="34" width="22" height="3" rx="1.5" fill="#fff" opacity=".8"/><rect x="38" y="42" width="16" height="3" rx="1.5" fill="#fff" opacity=".6"/><g transform="rotate(25 85 60)"><rect x="80" y="24" width="12" height="62" fill="#f2c14e"/><polygon points="80,86 92,86 86,100" fill="#f3d9b1"/><polygon points="83,93 89,93 86,100" fill="#3b3b3b"/><rect x="80" y="18" width="12" height="8" fill="#e8806a"/></g></svg>`,
  ],
  [
    "calc",
    "計算機",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><rect x="30" y="14" width="60" height="92" rx="8" fill="#3d4a5c"/><rect x="38" y="22" width="44" height="18" rx="3" fill="#bfe3d0"/><circle cx="42" cy="54" r="4.5" fill="#aab4c3"/><circle cx="54" cy="54" r="4.5" fill="#aab4c3"/><circle cx="66" cy="54" r="4.5" fill="#aab4c3"/><circle cx="78" cy="54" r="4.5" fill="#f2a65a"/><circle cx="42" cy="67" r="4.5" fill="#aab4c3"/><circle cx="54" cy="67" r="4.5" fill="#aab4c3"/><circle cx="66" cy="67" r="4.5" fill="#aab4c3"/><circle cx="78" cy="67" r="4.5" fill="#f2a65a"/><circle cx="42" cy="80" r="4.5" fill="#aab4c3"/><circle cx="54" cy="80" r="4.5" fill="#aab4c3"/><circle cx="66" cy="80" r="4.5" fill="#aab4c3"/><circle cx="78" cy="80" r="4.5" fill="#f2a65a"/><circle cx="42" cy="93" r="4.5" fill="#aab4c3"/><circle cx="54" cy="93" r="4.5" fill="#aab4c3"/><circle cx="66" cy="93" r="4.5" fill="#aab4c3"/><circle cx="78" cy="93" r="4.5" fill="#f2a65a"/></svg>`,
  ],
  [
    "dorm",
    "宿舍用品",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="100" rx="24" ry="5" fill="#b9a98f"/><rect x="56" y="62" width="8" height="38" fill="#8c7a5e"/><polygon points="36,62 84,62 74,30 46,30" fill="#f2c14e"/><ellipse cx="60" cy="30" rx="14" ry="3" fill="#f7da8a"/><circle cx="60" cy="66" r="5" fill="#fff6c9"/></svg>`,
  ],
  [
    "tech",
    "3C 電子",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><rect x="62" y="30" width="38" height="70" rx="7" fill="#2b3340"/><rect x="66" y="38" width="30" height="50" rx="3" fill="#7fb6e8"/><path d="M14 70a22 22 0 0 1 44 0" fill="none" stroke="#e8806a" stroke-width="6"/><rect x="10" y="66" width="10" height="22" rx="5" fill="#e8806a"/><rect x="52" y="66" width="10" height="22" rx="5" fill="#e8806a"/></svg>`,
  ],
  [
    "art",
    "美術用品",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 28c-26 0-44 16-44 36s16 30 34 30c10 0 8-10 14-12s20 4 24-10c6-22-6-44-28-44z" fill="#f0dfc0"/><circle cx="40" cy="56" r="6" fill="#e8806a"/><circle cx="56" cy="44" r="6" fill="#f2c14e"/><circle cx="74" cy="48" r="6" fill="#4fa985"/><circle cx="82" cy="66" r="6" fill="#2f6fbd"/><g transform="rotate(-35 90 90)"><rect x="86" y="62" width="6" height="40" rx="3" fill="#8c5a3c"/><rect x="86" y="58" width="6" height="8" fill="#c9ced6"/><path d="M86 58q3-14 6 0z" fill="#d4583c"/></g></svg>`,
  ],
  [
    "eng",
    "工程用品",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><polygon points="18,102 18,22 92,102" fill="#9ccbe8" stroke="#2f6fbd" stroke-width="3" stroke-linejoin="round"/><polygon points="30,90 30,50 66,90" fill="#fbfaf6" stroke="#2f6fbd" stroke-width="2"/><path d="M18 34h8M18 46h6M18 58h8M18 70h6M18 82h8" stroke="#2f6fbd" stroke-width="2"/><path d="M98 30L84 96M98 30l10 64" stroke="#555" stroke-width="4" stroke-linecap="round"/><circle cx="98" cy="28" r="6" fill="#e8806a"/></svg>`,
  ],
  [
    "life",
    "生活用品",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><rect x="26" y="46" width="48" height="52" rx="8" fill="#6bb39a"/><path d="M74 58h8a10 10 0 0 1 0 24h-8" fill="none" stroke="#6bb39a" stroke-width="7"/><rect x="26" y="46" width="48" height="10" fill="#4f9a82"/><path d="M40 36c-6-8 6-10 0-18M56 36c-6-8 6-10 0-18" stroke="#b8c2cc" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  ],
  [
    "bag",
    "包包／配件",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><path d="M44 30a16 14 0 0 1 32 0" fill="none" stroke="#7a5a3c" stroke-width="5"/><rect x="26" y="30" width="68" height="72" rx="20" fill="#d4856a"/><rect x="38" y="68" width="44" height="26" rx="8" fill="#b96a50"/><rect x="50" y="78" width="20" height="4" rx="2" fill="#f2c14e"/><path d="M26 50h68" stroke="#b96a50" stroke-width="3"/></svg>`,
  ],
  [
    "other",
    "其他",
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" aria-hidden="true"><polygon points="60,24 100,42 60,60 20,42" fill="#e3c48f"/><polygon points="20,42 60,60 60,102 20,84" fill="#c9a56a"/><polygon points="100,42 60,60 60,102 100,84" fill="#b58f52"/><polygon points="60,60 60,102 72,96 72,54" fill="#e8dcc0"/></svg>`,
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
  sellerName?: string;
  sellerDept?: string;
  created: string; // ISO 時間字串
  photos: GoodsPhoto[];
  imageUrls?: string[];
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
