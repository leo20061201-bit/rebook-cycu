import {
  ChatBlockEntry,
  ChatConversation,
  ChatMessage,
  ChatMessageType,
  ChatProductInfo,
  ChatReportEntry,
} from "@/types/rebook";

interface InMemoryChatStore {
  conversations: ChatConversation[];
  messages: ChatMessage[];
  blocks: ChatBlockEntry[];
  reports: ChatReportEntry[];
}

declare global {
  var __rebookChatStore: InMemoryChatStore | undefined;
}

/** 排序雙方 ID，確保同一買賣家永遠對應同一組 (participantA, participantB) */
export function canonicalPair(
  userA: { id: string; name: string; avatar: string },
  userB: { id: string; name: string; avatar: string }
) {
  if (userA.id <= userB.id) {
    return { a: userA, b: userB };
  }
  return { a: userB, b: userA };
}

function createInitialStore(): InMemoryChatStore {
  const now = Date.now();
  const iso = (offsetMin: number) => new Date(now - offsetMin * 60_000).toISOString();

  const conv1: ChatConversation = {
    id: "conv-current-user__seller-01",
    participantA: "current-user",
    participantB: "seller-01",
    participantAName: "中原書適小夥伴",
    participantAAvatar: "📘",
    participantBName: "資管大三小安",
    participantBAvatar: "安",
    activeProduct: {
      id: "book-im-101",
      title: "管理資訊系統：數位轉型與企業應用",
      price: 380,
      url: "/books/book-im-101",
    },
    lastMessagePreview: "這本還有喔！全人村或教學大樓都可以面交～",
    lastMessageAt: iso(12),
    unreadForA: 1,
    unreadForB: 0,
  };

  const conv2: ChatConversation = {
    id: "conv-current-user__seller-03",
    participantA: "current-user",
    participantB: "seller-03",
    participantAName: "中原書適小夥伴",
    participantAAvatar: "📘",
    participantBName: "SQL小精靈",
    participantBAvatar: "S",
    activeProduct: {
      id: "book-im-202",
      title: "資料庫系統理論與實務：SQL 與 NoSQL 應用",
      price: 320,
      url: "/books/book-im-202",
    },
    lastMessagePreview: "裡面有附期中考重點筆記整理！",
    lastMessageAt: iso(85),
    unreadForA: 1,
    unreadForB: 0,
  };

  const messages: ChatMessage[] = [
    {
      id: "msg-seed-1",
      conversationId: conv1.id,
      senderId: "current-user",
      senderName: "中原書適小夥伴",
      senderAvatar: "📘",
      messageType: "text",
      content: "請問這本管理資訊系統還有嗎？書況大概幾成新？",
      isRead: true,
      createdAt: iso(18),
    },
    {
      id: "msg-seed-2",
      conversationId: conv1.id,
      senderId: "seller-01",
      senderName: "資管大三小安",
      senderAvatar: "安",
      messageType: "text",
      content: "這本還有喔！全人村或教學大樓都可以面交～",
      isRead: false,
      createdAt: iso(12),
    },
    {
      id: "msg-seed-3",
      conversationId: conv2.id,
      senderId: "seller-03",
      senderName: "SQL小精靈",
      senderAvatar: "S",
      messageType: "text",
      content: "裡面有附期中考重點筆記整理！",
      isRead: false,
      createdAt: iso(85),
    },
  ];

  return {
    conversations: [conv1, conv2],
    messages,
    blocks: [],
    reports: [],
  };
}

export function getInMemoryChatStore(): InMemoryChatStore {
  if (!globalThis.__rebookChatStore) {
    globalThis.__rebookChatStore = createInitialStore();
  }
  return globalThis.__rebookChatStore;
}

export function isBlockedBetween(
  blocks: ChatBlockEntry[],
  userA: string,
  userB: string
): { blockedByMe: boolean; blockedByOther: boolean } {
  const blockedByMe = blocks.some(
    (b) => b.blockerId === userA && b.blockedId === userB
  );
  const blockedByOther = blocks.some(
    (b) => b.blockerId === userB && b.blockedId === userA
  );
  return { blockedByMe, blockedByOther };
}

export function buildMessagePreview(
  type: ChatMessageType,
  content: string,
  product?: ChatProductInfo
): string {
  if (type === "image") return "[圖片]";
  if (type === "product_card") return `[商品] ${product?.title ?? content}`;
  return content.slice(0, 60);
}
