export interface NormalizedIsbn {
  valid: boolean;
  raw: string;
  isbn13: string | null;
  isbn10: string | null;
}

/**
 * 計算 ISBN-13 檢查碼（前 12 碼數字）
 */
function computeIsbn13CheckDigit(twelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

function deriveIsbn10From13(isbn13: string): string | null {
  if (!isbn13.startsWith("978") || isbn13.length !== 13) return null;
  const body9 = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(body9[i]) * (10 - i);
  }
  const rem = 11 - (sum % 11);
  const check = rem === 10 ? "X" : rem === 11 ? "0" : String(rem);
  return `${body9}${check}`;
}

/**
 * 將 ISBN-10 轉換為 ISBN-13
 */
export function isbn10To13(isbn10: string): string | null {
  const clean = isbn10.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (clean.length !== 10) return null;
  const base12 = `978${clean.slice(0, 9)}`;
  if (!/^\d{12}$/.test(base12)) return null;
  return `${base12}${computeIsbn13CheckDigit(base12)}`;
}

/**
 * 嚴格驗證 ISBN-10 / ISBN-13 格式與標準校驗碼
 * （支援去除空白與連字號 '-'，無效校驗碼回傳 valid: false）
 */
export function validateISBN(rawIsbn: string): {
  valid: boolean;
  cleaned: string;
  format: "ISBN-13" | "ISBN-10" | null;
  isbn13: string | null;
  isbn10: string | null;
} {
  const cleaned = rawIsbn.replace(/[\s-]+/g, "").toUpperCase();
  if (cleaned.length === 13 && /^\d{13}$/.test(cleaned)) {
    const expected = computeIsbn13CheckDigit(cleaned.slice(0, 12));
    if (cleaned[12] !== expected) {
      return { valid: false, cleaned, format: null, isbn13: null, isbn10: null };
    }
    const isbn10 = cleaned.startsWith("978") ? deriveIsbn10From13(cleaned) : null;
    return { valid: true, cleaned, format: "ISBN-13", isbn13: cleaned, isbn10 };
  }

  if (cleaned.length === 10 && /^\d{9}[\dX]$/.test(cleaned)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const val = cleaned[i] === "X" ? 10 : Number(cleaned[i]);
      sum += val * (10 - i);
    }
    if (sum % 11 !== 0) {
      return { valid: false, cleaned, format: null, isbn13: null, isbn10: null };
    }
    return {
      valid: true,
      cleaned,
      format: "ISBN-10",
      isbn13: isbn10To13(cleaned),
      isbn10: cleaned,
    };
  }

  return { valid: false, cleaned, format: null, isbn13: null, isbn10: null };
}

/**
 * 正規化 ISBN（移除連字號與空白，支援 10 碼與 13 碼，並驗證校驗碼）
 */
export function normalizeIsbn(rawInput: string): NormalizedIsbn {
  const check = validateISBN(rawInput);
  return {
    valid: check.valid,
    raw: check.cleaned,
    isbn13: check.isbn13,
    isbn10: check.isbn10,
  };
}
