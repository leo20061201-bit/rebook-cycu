"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  INITIAL_BOOKS,
  INITIAL_COLLECTION_IDS,
  INITIAL_LISTINGS,
  INITIAL_TRANSACTIONS,
  INITIAL_USER_PROFILE,
  INITIAL_WISHLIST,
} from "@/data/mockCatalog";
import { normalizeIsbn } from "@/lib/isbn";
import {
  BookCard,
  BookCondition,
  BookListing,
  BookTransaction,
  GradeLevel,
  ListingMode,
  MeetupLocation,
  NotesLevel,
  TransactionStatus,
  UserProfile,
  WishlistItem,
} from "@/types/rebook";

interface CreateBookingInput {
  listing: BookListing;
  book: BookCard;
  selectedLocation: MeetupLocation;
  selectedDate: string;
  selectedTimeSlot: string;
  buyerMessage?: string;
}

interface CreateListingInput {
  existingBookId?: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  edition: string;
  publishYear: number;
  collegeId: string;
  departmentId: string;
  grade: GradeLevel;
  courseName: string;
  courseIds?: string[];
  instructor: string;
  newBookPrice: number;
  coverUrl?: string;
  images?: string[];
  mode: ListingMode;
  price: number;
  condition: BookCondition;
  notesLevel: NotesLevel;
  bonusMaterials?: string;
  meetupLocations: MeetupLocation[];
  meetupDateRange: string;
  meetupTimeSlots: string[];
  note?: string;
  isDemoAiRecognized?: boolean;
}

interface CreateWishlistInput {
  title: string;
  courseName: string;
  departmentId: string;
  grade: GradeLevel;
  isbn?: string;
  maxPrice?: number;
  note?: string;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: "success" | "info" | "warning";
}

interface RebookState {
  books: BookCard[];
  listings: BookListing[];
  collectionIds: string[];
  transactions: BookTransaction[];
  wishlist: WishlistItem[];
  profile: UserProfile;
}

export interface AddCatalogBookInput {
  title: string;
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
  courseIds?: string[];
  coverUrl?: string;
  newBookPrice: number;
}

interface RebookContextValue extends RebookState {
  hydrated: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (text: string, tone?: ToastMessage["tone"]) => void;
  toggleCollect: (bookId: string) => void;
  createBooking: (input: CreateBookingInput) => BookTransaction;
  advanceTransactionStatus: (txId: string, nextStatus: TransactionStatus) => void;
  submitReview: (
    txId: string,
    fromRole: "buyer" | "seller",
    rating: number,
    comment: string
  ) => void;
  createListingWithBook: (input: CreateListingInput) => {
    book: BookCard;
    listing: BookListing;
    matchedWishCount: number;
  };
  addCatalogBook: (input: AddCatalogBookInput) => BookCard;
  updateCatalogBook: (
    bookId: string,
    updates: Partial<AddCatalogBookInput>
  ) => BookCard | null;
  deleteCatalogBook: (bookId: string) => boolean;
  removeListing: (listingId: string) => void;
  addWishlistItem: (input: CreateWishlistInput) => WishlistItem;
  removeWishlistItem: (id: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = "rebook-cycu-prototype-v1";

const DEFAULT_STATE: RebookState = {
  books: INITIAL_BOOKS,
  listings: INITIAL_LISTINGS,
  collectionIds: INITIAL_COLLECTION_IDS,
  transactions: INITIAL_TRANSACTIONS,
  wishlist: INITIAL_WISHLIST,
  profile: INITIAL_USER_PROFILE,
};

const RebookContext = createContext<RebookContextValue | null>(null);

let storeSnapshot: RebookState = DEFAULT_STATE;
let storeHydrated = false;
const storeListeners = new Set<() => void>();

function emitStoreChange() {
  storeListeners.forEach((listener) => listener());
}

function persistStoreToLocalStorage(snapshot: RebookState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    // 若因上傳圖片過大觸發 5MB 配額上限，優先清除舊刊登附圖並保留最新新增的書籍與封面
    try {
      const compactListings = snapshot.listings.map((l, idx) =>
        idx === 0
          ? { ...l, images: (l.images ?? []).slice(0, 1) }
          : { ...l, images: [] }
      );
      const compactSnapshot: RebookState = {
        ...snapshot,
        listings: compactListings,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compactSnapshot));
      return true;
    } catch {
      try {
        const minimalSnapshot: RebookState = {
          ...snapshot,
          listings: snapshot.listings.map((l) => ({ ...l, images: [] })),
          books: snapshot.books.map((b, idx) =>
            idx === 0 || !b.coverUrl?.startsWith("data:image")
              ? b
              : { ...b, coverUrl: undefined }
          ),
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(minimalSnapshot));
        return true;
      } catch {
        return false;
      }
    }
  }
}

function updateStore(updater: (prev: RebookState) => RebookState) {
  storeSnapshot = updater(storeSnapshot);
  persistStoreToLocalStorage(storeSnapshot);
  emitStoreChange();
}

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function getClientSnapshot() {
  return storeSnapshot;
}

function getServerSnapshot() {
  return DEFAULT_STATE;
}

function getHydratedClient() {
  return storeHydrated;
}

function getHydratedServer() {
  return false;
}

export function RebookProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(
    subscribeStore,
    getClientSnapshot,
    getServerSnapshot
  );
  const hydrated = useSyncExternalStore(
    subscribeStore,
    getHydratedClient,
    getHydratedServer
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    if (storeHydrated) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RebookState>;
        const rawBooks = parsed.books?.length ? parsed.books : INITIAL_BOOKS;
        // 自動修復過去因外部搜尋錯配的 CYCU-IM-753 / book-custom-276414 書目資料
        const repairedBooks = rawBooks.map((b) => {
          const isTarget =
            b.id === "book-custom-276414" ||
            b.catalogCode === "CYCU-IM-753" ||
            (b.isbn.replace(/-/g, "") === "9780194156424" &&
              b.title.includes("Skills for Success") &&
              Boolean(b.coverUrl?.startsWith("data:image")));
          if (!isTarget) return b;
          return {
            ...b,
            title: "Skillful 3 Reading and Writing (Third Edition)",
            isbn: "9781035123629",
            publisher: "Macmillan Education",
            edition: "Third Edition",
            publishYear: 2024,
            author: "David Bohlke / Amanda Jeffries / Robyn Brinks Lockwood",
          };
        });
        storeSnapshot = {
          books: repairedBooks,
          listings: parsed.listings?.length ? parsed.listings : INITIAL_LISTINGS,
          collectionIds: parsed.collectionIds ?? INITIAL_COLLECTION_IDS,
          transactions: parsed.transactions ?? INITIAL_TRANSACTIONS,
          wishlist: parsed.wishlist ?? INITIAL_WISHLIST,
          profile: parsed.profile ?? INITIAL_USER_PROFILE,
        };
        if (JSON.stringify(rawBooks) !== JSON.stringify(repairedBooks)) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storeSnapshot));
        }
      }
    } catch {
      // Fallback to default seed data if storage is unavailable
    } finally {
      storeHydrated = true;
      emitStoreChange();
    }

    // 若已串接 Supabase，從 /api/catalog 即時讀取真實書籍主檔與上架清單
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            source?: string;
            books?: BookCard[];
            listings?: BookListing[];
          } | null
        ) => {
          if (data?.source === "supabase") {
            const remoteBooks = data.books ?? [];
            const remoteIds = new Set(remoteBooks.map((b) => b.id));
            const remoteIsbns = new Set(
              remoteBooks
                .map((b) => b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase())
                .filter(Boolean)
            );
            const remoteTitles = new Set(
              remoteBooks.map((b) => b.title.trim().toLowerCase()).filter(Boolean)
            );

            const isInRemote = (b: BookCard) => {
              if (remoteIds.has(b.id)) return true;
              const clean = b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase();
              if (clean && remoteIsbns.has(clean)) return true;
              return remoteTitles.has(b.title.trim().toLowerCase());
            };

            const pendingSyncBooks = storeSnapshot.books.filter(
              (b) => b.id.startsWith("book-custom-") && !isInRemote(b)
            );

            // 自動將本機新增但尚未寫入 Supabase 的書籍同步至雲端
            for (const localBook of pendingSyncBooks) {
              void fetch("/api/catalog", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(localBook),
              }).catch(() => {});
            }

            if (remoteBooks.length > 0) {
              updateStore((prev) => {
                const localOnlyBooks = prev.books.filter(
                  (b) => b.id.startsWith("book-custom-") && !isInRemote(b)
                );
                const remoteListings = data.listings ?? [];
                const remoteListingIds = new Set(remoteListings.map((l) => l.id));
                const localOnlyListings = prev.listings.filter(
                  (l) => !remoteListingIds.has(l.id)
                );
                return {
                  ...prev,
                  books: [...localOnlyBooks, ...remoteBooks],
                  listings:
                    remoteListings.length > 0
                      ? [...localOnlyListings, ...remoteListings]
                      : prev.listings,
                };
              });
            }
          }
        }
      )
      .catch(() => null);
  }, []);

  const setState = useCallback(
    (updater: (prev: RebookState) => RebookState) => {
      updateStore(updater);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  const pushToast = (text: string, tone: ToastMessage["tone"] = "success") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  };

  const toggleCollect = (bookId: string) => {
    const exists = state.collectionIds.includes(bookId);
    setState((prev) => ({
      ...prev,
      collectionIds: exists
        ? prev.collectionIds.filter((id) => id !== bookId)
        : [...prev.collectionIds, bookId],
    }));
    pushToast(exists ? "已從我的收藏圖鑑移除" : "已收藏至我的書籍圖鑑！", "info");
  };

  const createBooking = (input: CreateBookingInput): BookTransaction => {
    const today = new Date().toISOString().slice(0, 10);
    const tx: BookTransaction = {
      id: `tx-${Date.now().toString().slice(-6)}`,
      listingId: input.listing.id,
      bookId: input.book.id,
      bookTitle: input.book.title,
      catalogCode: input.book.catalogCode,
      buyerId: state.profile.id,
      buyerName: state.profile.nickname,
      sellerId: input.listing.sellerId,
      sellerName: input.listing.sellerName,
      mode: input.listing.mode,
      price: input.listing.price,
      condition: input.listing.condition,
      selectedLocation: input.selectedLocation,
      selectedDate: input.selectedDate,
      selectedTimeSlot: input.selectedTimeSlot,
      buyerMessage: input.buyerMessage,
      status: "等待賣家確認",
      createdAt: today,
      updatedAt: today,
    };

    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      collectionIds: prev.collectionIds.includes(input.book.id)
        ? prev.collectionIds
        : [...prev.collectionIds, input.book.id],
    }));

    // 同步寫入後端 Supabase transactions 與更新 listings.status = '已預約'
    void fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        listingId: input.listing.id,
        bookId: input.book.id,
        buyerId: state.profile.id,
        sellerId: input.listing.sellerId,
        selectedLocation: input.selectedLocation,
        selectedDate: input.selectedDate,
        selectedTimeSlot: input.selectedTimeSlot,
        buyerMessage: input.buyerMessage,
      }),
    }).catch(() => null);

    pushToast(`已送出「${input.book.title}」面交預約！`);
    return tx;
  };

  const advanceTransactionStatus = (txId: string, nextStatus: TransactionStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txId);
      const wasCompleted = target?.status === "交易完成";
      const wasCancelled = target?.status === "已取消";
      const nextCompletedDelta = !wasCompleted && nextStatus === "交易完成" ? 1 : 0;
      const nextCancelledDelta = !wasCancelled && nextStatus === "已取消" ? 1 : 0;

      return {
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, status: nextStatus, updatedAt: today } : tx
        ),
        listings:
          nextStatus === "交易完成" && target
            ? prev.listings.map((l) =>
                l.id === target.listingId ? { ...l, isAvailable: false } : l
              )
            : prev.listings,
        profile: {
          ...prev.profile,
          completedTrades: prev.profile.completedTrades + nextCompletedDelta,
          cancelledTrades: prev.profile.cancelledTrades + nextCancelledDelta,
        },
      };
    });
    pushToast(`交易狀態已更新為「${nextStatus}」`, "info");
  };

  const submitReview = (
    txId: string,
    fromRole: "buyer" | "seller",
    rating: number,
    comment: string
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => {
        if (tx.id !== txId) return tx;
        const review = { fromRole, rating, comment, createdAt: today };
        return fromRole === "buyer"
          ? { ...tx, buyerReview: review }
          : { ...tx, sellerReview: review };
      }),
    }));
    pushToast("已送出雙方評價，感謝維護校園交易信用！");
  };

  const createListingWithBook = (input: CreateListingInput) => {
    const today = new Date().toISOString().slice(0, 10);
    const norm = normalizeIsbn(input.isbn);
    const normalizedIsbn13 = norm.isbn13 ?? input.isbn.replace(/[^0-9Xx]/g, "");

    const matchedExisting =
      (input.existingBookId &&
        state.books.find((b) => b.id === input.existingBookId)) ||
      state.books.find((b) => {
        const bClean = b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase();
        if (normalizedIsbn13 && bClean && bClean === normalizedIsbn13) return true;
        if (norm.isbn10 && bClean && bClean === norm.isbn10) return true;
        return !normalizedIsbn13 && b.title.trim() === input.title.trim();
      });

    const mergedCourseIds = Array.from(
      new Set([
        ...(matchedExisting?.courseIds ?? []),
        ...(input.courseIds ?? []),
      ])
    );

    const uploadedCover = input.coverUrl || input.images?.[0];

    const book: BookCard = matchedExisting
      ? {
          ...matchedExisting,
          courseIds: mergedCourseIds,
          coverUrl: matchedExisting.coverUrl || uploadedCover,
        }
      : {
          id: `book-custom-${Date.now().toString().slice(-6)}`,
          catalogCode: `CYCU-${input.departmentId.toUpperCase()}-${Math.floor(
            100 + Math.random() * 899
          )}`,
          title: input.title,
          author: input.author,
          isbn: normalizedIsbn13 || input.isbn,
          isbn10: norm.isbn10 ?? undefined,
          publisher: input.publisher,
          edition: input.edition,
          publishYear: input.publishYear,
          collegeId: input.collegeId,
          departmentId: input.departmentId,
          grade: input.grade,
          courseName: input.courseName,
          courseIds: mergedCourseIds,
          instructor: input.instructor,
          coverUrl: uploadedCover,
          coverPalette: {
            bgFrom: "#2B7FA3",
            bgTo: "#0EA5E9",
            badge: input.mode === "免費捐贈" ? "循環贈書" : "新上架書籍",
          },
          newBookPrice: input.newBookPrice,
          libraryHolding: {
            branch: "中原大學 張靜愚紀念圖書館",
            callNumber: "請至中原圖書館館藏系統查詢",
            totalCopies: 0,
            availableCopies: 0,
            statusText: "請前往中原圖書館查詢實際館藏",
            locationNote: "教師指定參考書可能限館內閱覽",
          },
          tags: [input.grade, input.mode === "免費捐贈" ? "愛心捐贈" : "校友流轉"],
        };

    const listing: BookListing = {
      id: `list-${Date.now().toString().slice(-6)}`,
      bookId: book.id,
      courseId: input.courseIds?.[0],
      sellerId: state.profile.id,
      sellerName: state.profile.nickname,
      sellerDepartment: state.profile.studentLabel,
      sellerAvatarColor: "#2B7FA3",
      sellerRating: state.profile.rating,
      sellerCompletedCount: state.profile.completedTrades,
      mode: input.mode,
      price: input.mode === "免費捐贈" ? 0 : input.price,
      condition: input.condition,
      notesLevel: input.notesLevel,
      bonusMaterials: input.bonusMaterials,
      images: input.images,
      meetupLocations: input.meetupLocations,
      meetupDateRange: input.meetupDateRange,
      meetupTimeSlots: input.meetupTimeSlots,
      note: input.note,
      createdAt: today,
      isAvailable: true,
      isDemoAiRecognized: input.isDemoAiRecognized,
    };

    let matchedWishCount = 0;

    setState((prev) => {
      const updatedWishlist = prev.wishlist.map((w) => {
        const isbnMatch =
          w.isbn &&
          book.isbn &&
          w.isbn.replace(/-/g, "") === book.isbn.replace(/-/g, "");
        const titleMatch =
          book.title.includes(w.title) || w.title.includes(book.title);
        if (isbnMatch || titleMatch) {
          matchedWishCount += 1;
          return { ...w, matchedListingId: listing.id };
        }
        return w;
      });

      const nextBooks = matchedExisting
        ? prev.books.map((b) => (b.id === matchedExisting.id ? book : b))
        : [book, ...prev.books];

      return {
        ...prev,
        books: nextBooks,
        listings: [listing, ...prev.listings],
        wishlist: updatedWishlist,
      };
    });

    pushToast(
      matchedWishCount > 0
        ? `上架成功！已自動通知 ${matchedWishCount} 筆許願清單匹配`
        : `「${book.title}」已成功上架至書籍圖鑑！`
    );

    return { book, listing, matchedWishCount };
  };

  const addCatalogBook = (input: AddCatalogBookInput): BookCard => {
    const norm = normalizeIsbn(input.isbn);
    const normalizedIsbn13 = norm.isbn13 ?? input.isbn.replace(/[^0-9Xx]/g, "");

    const existing = state.books.find((b) => {
      const bClean = b.isbn.replace(/[^0-9Xx]/g, "").toUpperCase();
      if (normalizedIsbn13 && bClean && bClean === normalizedIsbn13) return true;
      if (norm.isbn10 && bClean && bClean === norm.isbn10) return true;
      return b.title.trim().toLowerCase() === input.title.trim().toLowerCase();
    });

    if (existing) {
      const incomingCourseIds = input.courseIds?.filter(Boolean) ?? [];
      const existingCourseIds = existing.courseIds ?? [];
      const missingCourseIds = incomingCourseIds.filter(
        (id) => !existingCourseIds.includes(id)
      );
      if (missingCourseIds.length > 0) {
        const updatedBook: BookCard = {
          ...existing,
          courseIds: [...existingCourseIds, ...missingCourseIds],
        };
        setState((prev) => ({
          ...prev,
          books: prev.books.map((b) => (b.id === existing.id ? updatedBook : b)),
        }));
        pushToast(`已將《${existing.title}》關聯至此課程教材！`);
        return updatedBook;
      }
      pushToast(`《${existing.title}》已收錄於圖鑑中！`, "info");
      return existing;
    }

    const book: BookCard = {
      id: `book-custom-${Date.now().toString().slice(-6)}`,
      catalogCode: `CYCU-${input.departmentId.toUpperCase()}-${Math.floor(
        100 + Math.random() * 899
      )}`,
      title: input.title.trim(),
      author: input.author.trim() || "未標註作者",
      isbn: normalizedIsbn13 || input.isbn.trim(),
      isbn10: norm.isbn10 ?? undefined,
      publisher: input.publisher.trim() || "未標註出版社",
      edition: input.edition.trim() || "第 1 版",
      publishYear: input.publishYear || new Date().getFullYear(),
      collegeId: input.collegeId,
      departmentId: input.departmentId,
      grade: input.grade,
      courseName: input.courseName.trim() || "系所課程教材",
      instructor: input.instructor.trim() || "授課教師",
      courseIds: input.courseIds?.length ? input.courseIds : undefined,
      coverUrl: input.coverUrl?.trim() || undefined,
      coverPalette: {
        bgFrom: "#2B7FA3",
        bgTo: "#0EA5E9",
        badge: "自行收錄",
      },
      newBookPrice: Math.max(100, input.newBookPrice || 600),
      libraryHolding: {
        branch: "中原大學 張靜愚紀念圖書館",
        callNumber: "請至中原圖書館館藏系統查詢",
        totalCopies: 0,
        availableCopies: 0,
        statusText: "請前往中原圖書館查詢實際館藏",
        locationNote: "教師指定參考書可能限館內閱覽",
      },
      tags: [input.grade, "同學收錄"],
    };

    setState((prev) => ({
      ...prev,
      books: [book, ...prev.books],
    }));

    void fetch("/api/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(book),
    }).catch(() => {});

    pushToast(`已將《${book.title}》新增至書籍圖鑑！`, "success");
    return book;
  };

  const updateCatalogBook = (
    bookId: string,
    updates: Partial<AddCatalogBookInput>
  ): BookCard | null => {
    const existing = state.books.find((b) => b.id === bookId);
    if (!existing) return null;

    const norm = updates.isbn !== undefined ? normalizeIsbn(updates.isbn) : null;
    const nextIsbn =
      updates.isbn !== undefined
        ? norm?.isbn13 ?? updates.isbn.replace(/[^0-9Xx]/g, "")
        : existing.isbn;

    const updated: BookCard = {
      ...existing,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      author:
        updates.author !== undefined
          ? updates.author.trim() || "未標註作者"
          : existing.author,
      isbn: nextIsbn,
      isbn10: norm?.isbn10 ?? existing.isbn10,
      publisher:
        updates.publisher !== undefined
          ? updates.publisher.trim() || "未標註出版社"
          : existing.publisher,
      edition:
        updates.edition !== undefined
          ? updates.edition.trim() || "第 1 版"
          : existing.edition,
      publishYear: updates.publishYear ?? existing.publishYear,
      collegeId: updates.collegeId ?? existing.collegeId,
      departmentId: updates.departmentId ?? existing.departmentId,
      grade: updates.grade ?? existing.grade,
      courseName:
        updates.courseName !== undefined
          ? updates.courseName.trim() || "系所課程教材"
          : existing.courseName,
      instructor:
        updates.instructor !== undefined
          ? updates.instructor.trim() || "授課教師"
          : existing.instructor,
      courseIds: updates.courseIds ?? existing.courseIds,
      coverUrl:
        updates.coverUrl !== undefined
          ? updates.coverUrl.trim() || undefined
          : existing.coverUrl,
      newBookPrice:
        updates.newBookPrice !== undefined
          ? Math.max(100, updates.newBookPrice || 600)
          : existing.newBookPrice,
    };

    setState((prev) => ({
      ...prev,
      books: prev.books.map((b) => (b.id === bookId ? updated : b)),
    }));

    void fetch("/api/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: existing.id,
        catalogCode: existing.catalogCode,
        updates: updated,
      }),
    }).catch(() => {});

    pushToast(`已更新《${updated.title}》的圖鑑書目！`, "success");
    return updated;
  };

  const deleteCatalogBook = (bookId: string): boolean => {
    const existing = state.books.find((b) => b.id === bookId);
    if (!existing) return false;

    setState((prev) => ({
      ...prev,
      books: prev.books.filter((b) => b.id !== bookId),
      listings: prev.listings.filter((l) => l.bookId !== bookId),
      collectionIds: prev.collectionIds.filter((id) => id !== bookId),
    }));

    const params = new URLSearchParams({
      id: existing.id,
      catalogCode: existing.catalogCode,
    });
    void fetch(`/api/catalog?${params.toString()}`, {
      method: "DELETE",
    }).catch(() => {});

    pushToast(`已從圖鑑移除《${existing.title}》`, "info");
    return true;
  };

  const removeListing = (listingId: string) => {
    setState((prev) => ({
      ...prev,
      listings: prev.listings.filter((l) => l.id !== listingId),
    }));
    pushToast("已下架該筆書籍刊登", "info");
  };

  const addWishlistItem = (input: CreateWishlistInput): WishlistItem => {
    const today = new Date().toISOString().slice(0, 10);
    const existingBook = state.books.find(
      (b) =>
        (input.isbn && b.isbn.replace(/-/g, "") === input.isbn.replace(/-/g, "")) ||
        b.title.includes(input.title)
    );
    const matchedListing = existingBook
      ? state.listings.find((l) => l.bookId === existingBook.id && l.isAvailable)
      : undefined;

    const item: WishlistItem = {
      id: `wish-${Date.now().toString().slice(-6)}`,
      ...input,
      createdAt: today,
      matchedListingId: matchedListing?.id,
    };
    setState((prev) => ({
      ...prev,
      wishlist: [item, ...prev.wishlist],
    }));
    pushToast(
      matchedListing
        ? "已加入許願清單，且目前已有校內賣家販售此書！"
        : "已新增至書籍許願清單，上架時將通知您"
    );
    return item;
  };

  const removeWishlistItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((w) => w.id !== id),
    }));
    pushToast("已移除許願項目", "info");
  };

  const updateProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
    pushToast("已更新個人資料");
  };

  const resetDemoData = () => {
    setState(() => DEFAULT_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    pushToast("已重設為預設中原大學示範資料", "info");
  };

  return (
    <RebookContext.Provider
      value={{
        ...state,
        hydrated,
        toasts,
        dismissToast,
        pushToast,
        toggleCollect,
        createBooking,
        advanceTransactionStatus,
        submitReview,
        createListingWithBook,
        addCatalogBook,
        updateCatalogBook,
        deleteCatalogBook,
        removeListing,
        addWishlistItem,
        removeWishlistItem,
        updateProfile,
        resetDemoData,
      }}
    >
      {children}
    </RebookContext.Provider>
  );
}

export function useRebook() {
  const ctx = useContext(RebookContext);
  if (!ctx) {
    throw new Error("useRebook must be used inside RebookProvider");
  }
  return ctx;
}
