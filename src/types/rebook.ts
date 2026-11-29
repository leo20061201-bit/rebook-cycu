export type GradeLevel = "大一" | "大二" | "大三" | "大四";

export type BookCondition = "全新" | "近全新" | "良好" | "普通";

export type NotesLevel = "無筆記無畫線" | "少量重點畫線" | "完整課堂筆記" | "含考古題／補充講義";

export type ListingMode = "出售" | "免費捐贈" | "開放交換";

export type MeetupLocation = "全人村" | "教學大樓" | "活動中心" | "正門口";

export type TransactionStatus =
  | "等待賣家確認"
  | "已確認預約"
  | "等待面交"
  | "交易完成"
  | "已取消";

export interface College {
  id: string;
  name: string;
  shortName: string;
  accentColor: string;
}

export interface Department {
  id: string;
  collegeId: string;
  name: string;
  shortName: string;
}

export interface LibraryHolding {
  branch: string;
  callNumber: string;
  totalCopies: number;
  availableCopies: number;
  statusText: string;
  locationNote: string;
}

export interface BookCard {
  id: string;
  catalogCode: string; // e.g. CYCU-IM-101
  title: string;
  subtitle?: string;
  author: string;
  isbn: string;
  publisher: string;
  edition: string;
  publishYear: number;
  collegeId: string;
  departmentId: string;
  grade: GradeLevel;
  courseName: string;
  instructor: string;
  coverUrl?: string;
  coverPalette: {
    bgFrom: string;
    bgTo: string;
    badge: string;
  };
  newBookPrice: number;
  libraryHolding: LibraryHolding;
  tags: string[];
}

export interface BookListing {
  id: string;
  bookId: string;
  sellerId: string;
  sellerName: string;
  sellerDepartment: string;
  sellerAvatarColor: string;
  sellerRating: number;
  sellerCompletedCount: number;
  mode: ListingMode;
  price: number; // 0 when mode === "免費捐贈"
  condition: BookCondition;
  notesLevel: NotesLevel;
  bonusMaterials?: string;
  meetupLocations: MeetupLocation[];
  meetupDateRange: string;
  meetupTimeSlots: string[];
  note?: string;
  createdAt: string;
  isAvailable: boolean;
  isDemoAiRecognized?: boolean;
}

export interface TransactionReview {
  fromRole: "buyer" | "seller";
  rating: number;
  comment: string;
  createdAt: string;
}

export interface BookTransaction {
  id: string;
  listingId: string;
  bookId: string;
  bookTitle: string;
  catalogCode: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  mode: ListingMode;
  price: number;
  condition: BookCondition;
  selectedLocation: MeetupLocation;
  selectedDate: string;
  selectedTimeSlot: string;
  buyerMessage?: string;
  status: TransactionStatus;
  createdAt: string;
  updatedAt: string;
  buyerReview?: TransactionReview;
  sellerReview?: TransactionReview;
}

export interface WishlistItem {
  id: string;
  title: string;
  courseName: string;
  departmentId: string;
  grade: GradeLevel;
  isbn?: string;
  maxPrice?: number;
  note?: string;
  createdAt: string;
  matchedListingId?: string;
}

export interface UserProfile {
  id: string;
  nickname: string;
  studentLabel: string;
  departmentId: string;
  grade: GradeLevel;
  avatarEmoji: string;
  rating: number;
  completedTrades: number;
  cancelledTrades: number;
  noShowCount: number;
  bio: string;
}

export interface RecognitionCandidate {
  title: string;
  author: string;
  publisher: string;
  edition: string;
  publishYear: number;
  isbn: string;
  suggestedCollegeId: string;
  suggestedDepartmentId: string;
  suggestedGrade: GradeLevel;
  suggestedCourseName: string;
  suggestedInstructor: string;
  newBookPrice: number;
  confidence: number;
  ocrExtractedLines: string[];
  sourceLabel: string;
}
