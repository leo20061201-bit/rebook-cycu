import { RecognitionCandidate } from "@/types/rebook";

/**
 * 未來可替換為真實雲端 AI / 書籍資料服務的抽象介面設計：
 * 1. Google Cloud Vision API（封面文字 OCR 辨識）
 * 2. Google Books API（依書名/ISBN 補齊作者、出版社、封面與年份）
 * 3. ISBN 資料查詢（國家圖書館／OpenLibrary 版本比對）
 */
export interface VisionOcrProvider {
  readonly providerName: string;
  readonly isLive: boolean;
  extractTextFromCover(imageFile: File): Promise<{
    rawLines: string[];
    confidence: number;
  }>;
}

export interface GoogleBooksProvider {
  readonly providerName: string;
  readonly isLive: boolean;
  searchByIsbnOrQuery(query: string): Promise<RecognitionCandidate | null>;
}

export interface IsbnLookupProvider {
  readonly providerName: string;
  readonly isLive: boolean;
  verifyEditionByIsbn(isbn: string): Promise<RecognitionCandidate | null>;
}

export const MOCK_RECOGNITION_PRESETS: Record<string, RecognitionCandidate> = {
  "9789882431423": {
    title: "Listen Up: Improving your Listening Skills 3",
    author: "Pearson ELT",
    publisher: "Pearson Education Asia",
    edition: "3rd Edition",
    publishYear: 2019,
    isbn: "9789882431423",
    suggestedCollegeId: "humanities",
    suggestedDepartmentId: "applied_linguistics",
    suggestedGrade: "大一",
    suggestedCourseName: "實用英文",
    suggestedInstructor: "通識外語教師",
    newBookPrice: 520,
    confidence: 0.96,
    ocrExtractedLines: [
      "Listen Up: Improving your Listening Skills 3",
      "Pearson Education Asia",
      "ISBN 978-988-243-142-3",
    ],
    sourceLabel: "大專英語教材書目庫",
  },
  "9789863479123": {
    title: "資料庫系統理論與實務：SQL 與 NoSQL 應用",
    author: "陳會安",
    publisher: "碁峰資訊",
    edition: "第 5 版",
    publishYear: 2024,
    isbn: "9789863479123",
    suggestedCollegeId: "business",
    suggestedDepartmentId: "im",
    suggestedGrade: "大二",
    suggestedCourseName: "資料庫管理系統",
    suggestedInstructor: "林志明 教授",
    newBookPrice: 680,
    confidence: 0.94,
    ocrExtractedLines: [
      "DATABASE SYSTEMS",
      "資料庫系統理論與實務",
      "SQL 與 NoSQL 應用（第五版）",
      "陳會安 著｜碁峰資訊 GOTOP",
      "ISBN 978-986-347-912-3",
    ],
    sourceLabel: "模擬 OCR + 示範書目庫比對",
  },
  "9780134685991": {
    title: "Effective Java",
    author: "Joshua Bloch",
    publisher: "Addison-Wesley",
    edition: "3rd Edition",
    publishYear: 2018,
    isbn: "9780134685991",
    suggestedCollegeId: "eecs",
    suggestedDepartmentId: "csie",
    suggestedGrade: "大二",
    suggestedCourseName: "物件導向程式設計",
    suggestedInstructor: "吳建宏 教授",
    newBookPrice: 1280,
    confidence: 0.96,
    ocrExtractedLines: [
      "THIRD EDITION",
      "EFFECTIVE JAVA",
      "JOSHUA BLOCH",
      "Addison-Wesley Professional",
      "ISBN-13: 978-0-13-468599-1",
    ],
    sourceLabel: "模擬 ISBN 條碼掃描 + 示範書目庫比對",
  },
  "9789869876542": {
    title: "作業研究：管理科學導論",
    author: "Frederick S. Hillier / Gerald J. Lieberman",
    publisher: "滄海書局",
    edition: "第 11 版（中文譯本）",
    publishYear: 2023,
    isbn: "9789869876542",
    suggestedCollegeId: "eecs",
    suggestedDepartmentId: "ie-mgmt",
    suggestedGrade: "大三",
    suggestedCourseName: "作業研究（一）",
    suggestedInstructor: "張凱翔 教授",
    newBookPrice: 890,
    confidence: 0.91,
    ocrExtractedLines: [
      "Introduction to Operations Research",
      "作業研究：管理科學導論",
      "Hillier & Lieberman｜滄海圖書",
      "11th Edition",
    ],
    sourceLabel: "模擬 OCR + 示範書目庫比對",
  },
  "9789865522100": {
    title: "設計心理學：日常的設計（修訂新版）",
    author: "Don Norman",
    publisher: "遠流出版",
    edition: "修訂新版",
    publishYear: 2022,
    isbn: "9789865522100",
    suggestedCollegeId: "design",
    suggestedDepartmentId: "cd-pd",
    suggestedGrade: "大一",
    suggestedCourseName: "設計思考與使用者體驗",
    suggestedInstructor: "黃怡文 教授",
    newBookPrice: 480,
    confidence: 0.93,
    ocrExtractedLines: [
      "The Design of Everyday Things",
      "設計心理學",
      "Don Norman 著",
      "遠流出版｜YLib",
    ],
    sourceLabel: "模擬 OCR + 示範書目庫比對",
  },
  "9781035123629": {
    title: "Skillful 3 Reading and Writing (Third Edition)",
    author: "David Bohlke / Amanda Jeffries / Robyn Brinks Lockwood",
    publisher: "Macmillan Education",
    edition: "Third Edition",
    publishYear: 2024,
    isbn: "9781035123629",
    suggestedCollegeId: "humanities",
    suggestedDepartmentId: "el",
    suggestedGrade: "大一",
    suggestedCourseName: "英語聽講（一）",
    suggestedInstructor: "外語教學中心",
    newBookPrice: 720,
    confidence: 0.96,
    ocrExtractedLines: [
      "Skillful",
      "Reading and Writing",
      "Third Edition",
      "Macmillan Education",
      "ISBN 978-1-035-12362-9",
    ],
    sourceLabel: "書目主檔正規化比對",
  },
};

class MockVisionOcrProvider implements VisionOcrProvider {
  readonly providerName = "Google Cloud Vision API（模擬示範模式）";
  readonly isLive = false;

  async extractTextFromCover(imageFile: File) {
    const lowerName = imageFile.name.toLowerCase();
    const matched =
      lowerName.includes("java")
        ? MOCK_RECOGNITION_PRESETS["9780134685991"]
        : lowerName.includes("design") || lowerName.includes("設計")
          ? MOCK_RECOGNITION_PRESETS["9789865522100"]
          : lowerName.includes("ie") || lowerName.includes("作業")
            ? MOCK_RECOGNITION_PRESETS["9789869876542"]
            : MOCK_RECOGNITION_PRESETS["9789863479123"];

    return {
      rawLines: matched.ocrExtractedLines,
      confidence: matched.confidence,
    };
  }
}

class MockGoogleBooksProvider implements GoogleBooksProvider {
  readonly providerName = "Google Books API（模擬示範模式）";
  readonly isLive = false;

  async searchByIsbnOrQuery(query: string): Promise<RecognitionCandidate | null> {
    const clean = query.replace(/[^0-9a-zA-Z\u4e00-\u9fff]/g, "").toLowerCase();
    for (const item of Object.values(MOCK_RECOGNITION_PRESETS)) {
      if (
        item.isbn.includes(clean) ||
        item.title.toLowerCase().includes(clean) ||
        item.author.toLowerCase().includes(clean)
      ) {
        return item;
      }
    }
    return null;
  }
}

class MockIsbnLookupProvider implements IsbnLookupProvider {
  readonly providerName = "ISBN 版本比對服務（模擬示範模式）";
  readonly isLive = false;

  async verifyEditionByIsbn(isbn: string): Promise<RecognitionCandidate | null> {
    const digits = isbn.replace(/[^0-9Xx]/g, "");
    if (MOCK_RECOGNITION_PRESETS[digits]) {
      return MOCK_RECOGNITION_PRESETS[digits];
    }
    if (digits.length === 10 || digits.length === 13) {
      return {
        title: `示範辨識教材（ISBN ${digits}）`,
        author: "待確認作者（模擬帶入）",
        publisher: "示範出版社",
        edition: "第 1 版",
        publishYear: 2024,
        isbn: digits,
        suggestedCollegeId: "eecs",
        suggestedDepartmentId: "ee",
        suggestedGrade: "大二",
        suggestedCourseName: "電路學（示範帶入）",
        suggestedInstructor: "請確認授課教師",
        newBookPrice: 750,
        confidence: 0.78,
        ocrExtractedLines: [`ISBN BARCODE: ${digits}`, "尚未串接即時書籍資料庫，已產生可編輯示範模板"],
        sourceLabel: "模擬 ISBN 格式驗證（尚未連線外部 API）",
      };
    }
    return null;
  }
}

export class BookRecognitionService {
  constructor(
    public readonly visionProvider: VisionOcrProvider = new MockVisionOcrProvider(),
    public readonly googleBooksProvider: GoogleBooksProvider = new MockGoogleBooksProvider(),
    public readonly isbnProvider: IsbnLookupProvider = new MockIsbnLookupProvider()
  ) {}

  async recognizeFromImage(
    file: File,
    presetIsbn?: string
  ): Promise<RecognitionCandidate> {
    if (presetIsbn && MOCK_RECOGNITION_PRESETS[presetIsbn]) {
      return MOCK_RECOGNITION_PRESETS[presetIsbn];
    }
    const ocr = await this.visionProvider.extractTextFromCover(file);
    const joined = ocr.rawLines.join(" ");
    const candidate = await this.googleBooksProvider.searchByIsbnOrQuery(joined);
    return candidate ?? MOCK_RECOGNITION_PRESETS["9789863479123"];
  }

  async recognizeFromIsbn(isbn: string): Promise<RecognitionCandidate | null> {
    return this.isbnProvider.verifyEditionByIsbn(isbn);
  }
}

export const bookRecognitionService = new BookRecognitionService();
