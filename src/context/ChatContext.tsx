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

interface ChatContextValue {
  activeUser: ChatUserIdentity;
  demoOverride: ChatUserIdentity | null;
  setDemoOverride: (user: ChatUserIdentity | null) => void;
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
const CHANNEL_NAME = "rebook-cycu-chat";

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { profile, pushToast } = useRebook();
  const [demoOverride, setDemoOverride] = useState<ChatUserIdentity | null>(null);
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

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/chat/conversations?userId=${encodeURIComponent(activeUser.id)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        conversations: ChatConversation[];
        blocks: ChatBlockEntry[];
      };
      setConversations(data.conversations ?? []);
      setBlocks(data.blocks ?? []);
    } catch {
      // ignore transient network errors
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

  // 若已設定 Supabase，額外訂閱 Realtime 推播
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
        await refreshConversations();
        notifyOtherTabs();
        return data.conversation;
      } catch {
        pushToast("無法開啟聊聊對話室，請稍後再試", "warning");
        return null;
      }
    },
    [activeUser, notifyOtherTabs, pushToast, refreshConversations]
  );

  const fetchMessages = useCallback(async (conversationId: string) => {
    try {
      const res = await fetch(
        `/api/chat/messages?conversationId=${encodeURIComponent(conversationId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return [];
      const data = (await res.json()) as { messages: ChatMessage[] };
      return data.messages ?? [];
    } catch {
      return [];
    }
  }, []);

  const sendMessage = useCallback(
    async ({
      conversationId,
      messageType = "text",
      content = "",
      imageUrl,
      productSnapshot,
    }: {
      conversationId: string;
      messageType?: ChatMessageType;
      content?: string;
      imageUrl?: string;
      productSnapshot?: ChatProductInfo;
    }) => {
      try {
        const res = await fetch("/api/chat/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId,
            senderId: activeUser.id,
            senderName: activeUser.name,
            senderAvatar: activeUser.avatar,
            messageType,
            content,
            imageUrl,
            productSnapshot,
          }),
        });
        const data = (await res.json()) as {
          message?: ChatMessage;
          error?: string;
        };
        if (!res.ok || !data.message) {
          return { ok: false, error: data.error ?? "傳送失敗" };
        }
        await refreshConversations();
        notifyOtherTabs();
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, error: "網路連線異常，請稍後再試" };
      }
    },
    [activeUser, notifyOtherTabs, refreshConversations]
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
        await refreshConversations();
        notifyOtherTabs();
        pushToast("已封鎖該用戶，雙方將無法再傳送訊息", "info");
        return true;
      } catch {
        return false;
      }
    },
    [activeUser.id, notifyOtherTabs, pushToast, refreshConversations]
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
        await refreshConversations();
        notifyOtherTabs();
        pushToast("已解除封鎖該用戶", "success");
        return true;
      } catch {
        return false;
      }
    },
    [activeUser.id, notifyOtherTabs, pushToast, refreshConversations]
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
