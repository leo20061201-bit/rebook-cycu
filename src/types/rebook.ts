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
  isbn10?: string;
  publisher: string;
  edition: string;
  publishYear: number;
  collegeId: string;
  departmentId: string;
  grade: GradeLevel;
  courseName: string;
  courseIds?: string[];
  instructor: string;
  coverUrl?: string;
  isVerified?: boolean;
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
  courseId?: string;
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
  images?: string[];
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

export type DbListingCondition = "brand_new" | "like_new" | "good" | "acceptable";
export type DbNotesLevel = "none" | "light" | "moderate" | "heavy";

export const CONDITION_TO_DB: Record<BookCondition, DbListingCondition> = {
  全新: "brand_new",
  近全新: "like_new",
  良好: "good",
  普通: "acceptable",
};

export const NOTES_TO_DB: Record<NotesLevel, DbNotesLevel> = {
  無筆記無畫線: "none",
  少量重點畫線: "light",
  完整課堂筆記: "moderate",
  "含考古題／補充講義": "heavy",
};

export interface CourseOption {
  id: string;
  collegeId: string;
  departmentId: string;
  departmentName: string;
  departmentShort: string;
  courseCode?: string;
  courseName: string;
  professor?: string;
  grade: GradeLevel;
  isGeneral?: boolean;
}

export interface BookCourseLink {
  bookId: string;
  courseId: string;
  departmentId: string;
  courseName: string;
  professor?: string;
  usageCount: number;
}

export interface BookLookupResponse {
  found: boolean;
  source:
    | "catalog_db"
    | "google_books"
    | "open_library"
    | "tw_bookstore"
    | "google_search"
    | "not_found";
  normalizedIsbn13: string | null;
  normalizedIsbn10: string | null;
  existingBookId?: string;
  book?: {
    title: string;
    author: string;
    publisher: string;
    edition: string;
    publishYear: number;
    isbn13: string;
    isbn10?: string;
    coverUrl?: string;
    isVerified?: boolean;
  };
  matchedCourses: Array<CourseOption & { usageCount: number; matchReason: "catalog_history" | "keyword_match" }>;
  message?: string;
}

export interface ChatProductInfo {
  id: string;
  title: string;
  price: number;
  imageUrl?: string;
  url: string;
}

export type ChatMessageType = "text" | "image" | "product_card";

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  messageType: ChatMessageType;
  content: string;
  imageUrl?: string;
  productSnapshot?: ChatProductInfo;
  isRead: boolean;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  participantA: string;
  participantB: string;
  participantAName: string;
  participantAAvatar: string;
  participantBName: string;
  participantBAvatar: string;
  activeProduct?: ChatProductInfo;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadForA: number;
  unreadForB: number;
}

export interface ChatBlockEntry {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface ChatReportEntry {
  id: string;
  conversationId?: string;
  reporterId: string;
  reportedId: string;
  reason: string;
  detail?: string;
  createdAt: string;
}
