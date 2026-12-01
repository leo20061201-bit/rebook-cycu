"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRebook } from "@/context/RebookContext";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  ChatBlockEntry,
  ChatConversation,
  ChatMessage,
  ChatMessageType,
  ChatProductInfo,
} from "@/types/rebook";

export interface ChatUserIdentity {
  id: string;
  name: string;
  avatar: string;
}

interface PersistedChatStorage {
  conversations: ChatConversation[];
  messagesByRoom: Record<string, ChatMessage[]>;
  blocks: ChatBlockEntry[];
  aiAutoReply: boolean;
}

const CHAT_STORAGE_KEY = "rebook-cycu-chat-v1";
const CHANNEL_NAME = "rebook-cycu-chat";

function loadLocalChatStorage(): PersistedChatStorage {
  if (typeof window === "undefined") {
    return { conversations: [], messagesByRoom: {}, blocks: [], aiAutoReply: true };
  }
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) {
      return { conversations: [], messagesByRoom: {}, blocks: [], aiAutoReply: true };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedChatStorage>;
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messagesByRoom: parsed.messagesByRoom ?? {},
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      aiAutoReply: parsed.aiAutoReply ?? true,
    };
  } catch {
    return { conversations: [], messagesByRoom: {}, blocks: [], aiAutoReply: true };
  }
}

function saveLocalChatStorage(patch: Partial<PersistedChatStorage>) {
  if (typeof window === "undefined") return;
  try {
    const current = loadLocalChatStorage();
    const next: PersistedChatStorage = { ...current, ...patch };
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors (e.g. very large images)
  }
}

function mergeConversations(
  serverList: ChatConversation[],
  localList: ChatConversation[]
): ChatConversation[] {
  const map = new Map<string, ChatConversation>();
  for (const c of localList) map.set(c.id, c);
  for (const s of serverList) {
    const existing = map.get(s.id);
    if (!existing || s.lastMessageAt >= existing.lastMessageAt) {
      map.set(s.id, {
        ...existing,
        ...s,
        activeProduct: s.activeProduct ?? existing?.activeProduct,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.lastMessageAt.localeCompare(a.lastMessageAt)
  );
}

function mergeMessages(
  serverList: ChatMessage[],
  localList: ChatMessage[]
): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const m of localList) map.set(m.id, m);
  for (const s of serverList) map.set(s.id, s);
  return Array.from(map.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
}

interface ChatContextValue {
  activeUser: ChatUserIdentity;
  demoOverride: ChatUserIdentity | null;
  setDemoOverride: (user: ChatUserIdentity | null) => void;
  aiAutoReply: boolean;
  setAiAutoReply: (enabled: boolean) => void;
  conversations: ChatConversation[];
  blocks: ChatBlockEntry[];
  unreadTotal: number;
  loadingConversations: boolean;
  refreshConversations: () => Promise<void>;
  openConversationWithSeller: (params: {
    seller: ChatUserIdentity;
    product?: ChatProductInfo;
  }) => Promise<ChatConversation | null>;
  fetchMessages: (conversationId: string) => Promise<ChatMessage[]>;
  sendMessage: (params: {
    conversationId: string;
    messageType?: ChatMessageType;
    content?: string;
    imageUrl?: string;
    productSnapshot?: ChatProductInfo;
    senderOverride?: ChatUserIdentity;
  }) => Promise<{ ok: boolean; message?: ChatMessage; error?: string }>;
  markAsRead: (conversationId: string) => Promise<void>;
  blockUser: (targetId: string) => Promise<boolean>;
  unblockUser: (targetId: string) => Promise<boolean>;
  reportUser: (params: {
    conversationId?: string;
    reportedId: string;
    reason: string;
    detail?: string;
  }) => Promise<boolean>;
  getUnreadForConversation: (conv: ChatConversation) => number;
  getOtherParticipant: (conv: ChatConversation) => ChatUserIdentity;
  getBlockStatus: (otherId: string) => {
    blockedByMe: boolean;
    blockedByOther: boolean;
  };
  broadcastVersion: number;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { profile, pushToast } = useRebook();
  const [demoOverride, setDemoOverride] = useState<ChatUserIdentity | null>(null);
  const [aiAutoReply, setAiAutoReplyState] = useState<boolean>(true);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [blocks, setBlocks] = useState<ChatBlockEntry[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [broadcastVersion, setBroadcastVersion] = useState(0);

  const channelRef = useRef<BroadcastChannel | null>(null);

  const activeUser: ChatUserIdentity = useMemo(
    () =>
      demoOverride ?? {
        id: profile.id,
        name: profile.nickname,
        avatar: profile.avatarEmoji,
      },
    [demoOverride, profile.id, profile.nickname, profile.avatarEmoji]
  );

  // 初始化時先從 localStorage 載入既有對話紀錄，讓畫面瞬間還原
  useEffect(() => {
    const timer = setTimeout(() => {
      const local = loadLocalChatStorage();
      setAiAutoReplyState(local.aiAutoReply);
      if (local.conversations.length > 0) {
        setConversations(
          local.conversations.filter(
            (c) =>
              c.participantA === activeUser.id ||
              c.participantB === activeUser.id
          )
        );
        setBlocks(local.blocks);
        setLoadingConversations(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [activeUser.id]);

  const setAiAutoReply = useCallback((enabled: boolean) => {
    setAiAutoReplyState(enabled);
    saveLocalChatStorage({ aiAutoReply: enabled });
  }, []);

  const refreshConversations = useCallback(async () => {
    const local = loadLocalChatStorage();
    try {
      const res = await fetch(
        `/api/chat/conversations?userId=${encodeURIComponent(activeUser.id)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        source?: string;
        conversations: ChatConversation[];
        blocks: ChatBlockEntry[];
      };

      const mergedConvs =
        data.source === "supabase"
          ? data.conversations ?? []
          : mergeConversations(
              data.conversations ?? [],
              local.conversations.filter(
                (c) =>
                  c.participantA === activeUser.id ||
                  c.participantB === activeUser.id
              )
            );

      const mergedBlocks =
        data.source === "supabase"
          ? data.blocks ?? []
          : Array.from(
              new Map(
                [...local.blocks, ...(data.blocks ?? [])].map((b) => [
                  `${b.blockerId}__${b.blockedId}`,
                  b,
                ])
              ).values()
            );

      setConversations(mergedConvs);
      setBlocks(mergedBlocks);
      saveLocalChatStorage({
        conversations: mergeConversations(mergedConvs, local.conversations),
        blocks: mergedBlocks,
      });
    } catch {
      // Fallback gracefully to localStorage cache
    } finally {
      setLoadingConversations(false);
    }
  }, [activeUser.id]);

  const notifyOtherTabs = useCallback(() => {
    try {
      channelRef.current?.postMessage({ type: "chat-updated", at: Date.now() });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) void refreshConversations();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [refreshConversations]);

  // BroadcastChannel 跨分頁即時同步 + 定期背景同步
  useEffect(() => {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = () => {
        setBroadcastVersion((v) => v + 1);
        void refreshConversations();
      };
    }

    const timer = setInterval(() => {
      void refreshConversations();
    }, 5000);

    return () => {
      clearInterval(timer);
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [refreshConversations]);

  // Supabase Realtime 推播（若有設定 Supabase）
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`rebook-chat-${activeUser.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_conversations" },
        () => {
          setBroadcastVersion((v) => v + 1);
          void refreshConversations();
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        () => {
          setBroadcastVersion((v) => v + 1);
          void refreshConversations();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeUser.id, refreshConversations]);

  const getUnreadForConversation = useCallback(
    (conv: ChatConversation) =>
      conv.participantA === activeUser.id ? conv.unreadForA : conv.unreadForB,
    [activeUser.id]
  );

  const getOtherParticipant = useCallback(
    (conv: ChatConversation): ChatUserIdentity =>
      conv.participantA === activeUser.id
        ? {
            id: conv.participantB,
            name: conv.participantBName,
            avatar: conv.participantBAvatar,
          }
        : {
            id: conv.participantA,
            name: conv.participantAName,
            avatar: conv.participantAAvatar,
          },
    [activeUser.id]
  );

  const getBlockStatus = useCallback(
    (otherId: string) => ({
      blockedByMe: blocks.some(
        (b) => b.blockerId === activeUser.id && b.blockedId === otherId
      ),
      blockedByOther: blocks.some(
        (b) => b.blockerId === otherId && b.blockedId === activeUser.id
      ),
    }),
    [blocks, activeUser.id]
  );

  const unreadTotal = useMemo(
    () =>
      conversations.reduce(
        (sum, conv) => sum + getUnreadForConversation(conv),
        0
      ),
    [conversations, getUnreadForConversation]
  );

  const openConversationWithSeller = useCallback(
    async ({
      seller,
      product,
    }: {
      seller: ChatUserIdentity;
      product?: ChatProductInfo;
    }): Promise<ChatConversation | null> => {
      if (seller.id === activeUser.id) {
        pushToast("這是您自己上架的商品喔！", "info");
        return null;
      }
      try {
        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            buyer: activeUser,
            seller,
            product,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { conversation: ChatConversation };
        const local = loadLocalChatStorage();
        const updatedConvs = mergeConversations(
          [data.conversation],
          local.conversations
        );
        saveLocalChatStorage({ conversations: updatedConvs });
        setConversations(
          updatedConvs.filter(
            (c) =>
              c.participantA === activeUser.id ||
              c.participantB === activeUser.id
          )
        );
        notifyOtherTabs();
        return data.conversation;
      } catch {
        pushToast("無法開啟聊聊對話室，請稍後再試", "warning");
        return null;
      }
    },
    [activeUser, notifyOtherTabs, pushToast]
  );

  const fetchMessages = useCallback(async (conversationId: string) => {
    const local = loadLocalChatStorage();
    const localMessages = local.messagesByRoom[conversationId] ?? [];
    try {
      const res = await fetch(
        `/api/chat/messages?conversationId=${encodeURIComponent(conversationId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return localMessages;
      const data = (await res.json()) as { messages: ChatMessage[] };
      const merged = mergeMessages(data.messages ?? [], localMessages);
      saveLocalChatStorage({
        messagesByRoom: {
          ...local.messagesByRoom,
          [conversationId]: merged,
        },
      });
      return merged;
    } catch {
      return localMessages;
    }
  }, []);

  const sendMessage = useCallback(
    async ({
      conversationId,
      messageType = "text",
      content = "",
      imageUrl,
      productSnapshot,
      senderOverride,
    }: {
      conversationId: string;
      messageType?: ChatMessageType;
      content?: string;
      imageUrl?: string;
      productSnapshot?: ChatProductInfo;
      senderOverride?: ChatUserIdentity;
    }) => {
      const sender = senderOverride ?? activeUser;
      const postPayload = {
        conversationId,
        senderId: sender.id,
        senderName: sender.name,
        senderAvatar: sender.avatar,
        messageType,
        content,
        imageUrl,
        productSnapshot,
      };

      try {
        let res = await fetch("/api/chat/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(postPayload),
        });

        // 若無伺服器記憶體實例（如 Vercel 冷啟動），先重新建立對話室再送訊息
        if (res.status === 404) {
          const localConv = loadLocalChatStorage().conversations.find(
            (c) => c.id === conversationId
          );
          if (localConv) {
            await fetch("/api/chat/conversations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                buyer: {
                  id: localConv.participantA,
                  name: localConv.participantAName,
                  avatar: localConv.participantAAvatar,
                },
                seller: {
                  id: localConv.participantB,
                  name: localConv.participantBName,
                  avatar: localConv.participantBAvatar,
                },
                product: localConv.activeProduct,
              }),
            });
            res = await fetch("/api/chat/messages", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(postPayload),
            });
          }
        }

        const data = (await res.json()) as {
          message?: ChatMessage;
          error?: string;
        };
        if (!res.ok || !data.message) {
          return { ok: false, error: data.error ?? "傳送失敗" };
        }

        // 同步存入 localStorage 確保永久保留
        const local = loadLocalChatStorage();
        const prevRoomMsgs = local.messagesByRoom[conversationId] ?? [];
        const nextRoomMsgs = mergeMessages([data.message], prevRoomMsgs);
        const preview =
          messageType === "image"
            ? "[圖片]"
            : content.trim().slice(0, 60);
        const nextConvs = local.conversations.map((c) => {
          if (c.id !== conversationId) return c;
          const isSenderA = c.participantA === sender.id;
          return {
            ...c,
            lastMessagePreview: preview,
            lastMessageAt: data.message!.createdAt,
            unreadForA: isSenderA ? c.unreadForA : c.unreadForA + 1,
            unreadForB: isSenderA ? c.unreadForB + 1 : c.unreadForB,
          };
        });

        saveLocalChatStorage({
          conversations: nextConvs,
          messagesByRoom: {
            ...local.messagesByRoom,
            [conversationId]: nextRoomMsgs,
          },
        });
        setConversations(
          nextConvs
            .filter(
              (c) =>
                c.participantA === activeUser.id ||
                c.participantB === activeUser.id
            )
            .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
        );
        notifyOtherTabs();
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, error: "網路連線異常，請稍後再試" };
      }
    },
    [activeUser, notifyOtherTabs]
  );

  const markAsRead = useCallback(
    async (conversationId: string) => {
      try {
        await fetch("/api/chat/messages", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId,
            readerId: activeUser.id,
          }),
        });
        const local = loadLocalChatStorage();
        const nextConvs = local.conversations.map((c) =>
          c.id === conversationId
            ? c.participantA === activeUser.id
              ? { ...c, unreadForA: 0 }
              : { ...c, unreadForB: 0 }
            : c
        );
        const nextMsgs = (local.messagesByRoom[conversationId] ?? []).map((m) =>
          m.senderId !== activeUser.id ? { ...m, isRead: true } : m
        );
        saveLocalChatStorage({
          conversations: nextConvs,
          messagesByRoom: {
            ...local.messagesByRoom,
            [conversationId]: nextMsgs,
          },
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? c.participantA === activeUser.id
                ? { ...c, unreadForA: 0 }
                : { ...c, unreadForB: 0 }
              : c
          )
        );
        notifyOtherTabs();
      } catch {
        // ignore
      }
    },
    [activeUser.id, notifyOtherTabs]
  );

  const blockUser = useCallback(
    async (targetId: string) => {
      try {
        const res = await fetch("/api/chat/block", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blockerId: activeUser.id,
            blockedId: targetId,
          }),
        });
        if (!res.ok) return false;
        const local = loadLocalChatStorage();
        const nextBlocks = [
          ...local.blocks.filter(
            (b) => !(b.blockerId === activeUser.id && b.blockedId === targetId)
          ),
          {
            blockerId: activeUser.id,
            blockedId: targetId,
            createdAt: new Date().toISOString(),
          },
        ];
        saveLocalChatStorage({ blocks: nextBlocks });
        setBlocks(nextBlocks);
        notifyOtherTabs();
        pushToast("已封鎖該用戶，雙方將無法再傳送訊息", "info");
        return true;
      } catch {
        return false;
      }
    },
    [activeUser.id, notifyOtherTabs, pushToast]
  );

  const unblockUser = useCallback(
    async (targetId: string) => {
      try {
        const res = await fetch("/api/chat/block", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blockerId: activeUser.id,
            blockedId: targetId,
          }),
        });
        if (!res.ok) return false;
        const local = loadLocalChatStorage();
        const nextBlocks = local.blocks.filter(
          (b) => !(b.blockerId === activeUser.id && b.blockedId === targetId)
        );
        saveLocalChatStorage({ blocks: nextBlocks });
        setBlocks(nextBlocks);
        notifyOtherTabs();
        pushToast("已解除封鎖該用戶", "success");
        return true;
      } catch {
        return false;
      }
    },
    [activeUser.id, notifyOtherTabs, pushToast]
  );

  const reportUser = useCallback(
    async ({
      conversationId,
      reportedId,
      reason,
      detail,
    }: {
      conversationId?: string;
      reportedId: string;
      reason: string;
      detail?: string;
    }) => {
      try {
        const res = await fetch("/api/chat/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId,
            reporterId: activeUser.id,
            reportedId,
            reason,
            detail,
          }),
        });
        if (!res.ok) return false;
        pushToast("已收到您的檢舉，平台管理員將會盡快審查處理", "success");
        return true;
      } catch {
        return false;
      }
    },
    [activeUser.id, pushToast]
  );

  return (
    <ChatContext.Provider
      value={{
        activeUser,
        demoOverride,
        setDemoOverride,
        aiAutoReply,
        setAiAutoReply,
        conversations,
        blocks,
        unreadTotal,
        loadingConversations,
        refreshConversations,
        openConversationWithSeller,
        fetchMessages,
        sendMessage,
        markAsRead,
        blockUser,
        unblockUser,
        reportUser,
        getUnreadForConversation,
        getOtherParticipant,
        getBlockStatus,
        broadcastVersion,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used inside ChatProvider");
  }
  return ctx;
}
