"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpen,
  Bot,
  ExternalLink,
  Flag,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { useChat } from "@/context/ChatContext";
import { useRebook } from "@/context/RebookContext";
import { ChatConversation, ChatMessage } from "@/types/rebook";

interface ChatWorkspaceProps {
  initialRoomId?: string;
  compact?: boolean;
}

const REPORT_REASONS = [
  "疑似詐騙或引導至外部可疑連結",
  "言語騷擾、辱罵或不當內容",
  "商品與描述嚴重不符／販售違禁品",
  "惡意放鳥或拒絕正常面交",
  "其他違規行為",
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("zh-TW", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

async function compressChatImage(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = raw;
  });
  const scale = Math.min(1, 1080 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function ChatWorkspace({
  initialRoomId,
  compact = false,
}: ChatWorkspaceProps) {
  const { pushToast } = useRebook();
  const {
    activeUser,
    demoOverride,
    setDemoOverride,
    aiAutoReply,
    setAiAutoReply,
    conversations,
    loadingConversations,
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
  } = useChat();

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    initialRoomId ?? null
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [aiTypingRoomId, setAiTypingRoomId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // 檢舉彈窗狀態
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetail, setReportDetail] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 若未指定 roomId，桌面版預設選第一筆對話
  const activeConversation: ChatConversation | undefined = useMemo(() => {
    if (selectedRoomId) {
      return conversations.find((c) => c.id === selectedRoomId);
    }
    return compact ? undefined : conversations[0];
  }, [conversations, selectedRoomId, compact]);

  const activeRoomId = activeConversation?.id ?? null;

  const loadedRoomRef = useRef<string | null>(null);

  // 切換聊天室、收到同步廣播或定期輪詢時非同步載入訊息
  useEffect(() => {
    if (!activeRoomId) return;
    let cancelled = false;
    const isInitialForRoom = loadedRoomRef.current !== activeRoomId;

    const sync = async (showSpinner: boolean) => {
      if (showSpinner) setLoadingMessages(true);
      try {
        const list = await fetchMessages(activeRoomId);
        if (cancelled) return;
        loadedRoomRef.current = activeRoomId;
        setMessages(list);
        const hasUnreadIncoming = list.some(
          (m) => !m.isRead && m.senderId !== activeUser.id
        );
        if (hasUnreadIncoming) {
          void markAsRead(activeRoomId);
        }
      } finally {
        if (!cancelled && showSpinner) setLoadingMessages(false);
      }
    };

    const initTimer = setTimeout(() => {
      if (!cancelled) void sync(isInitialForRoom);
    }, 0);

    const pollTimer = setInterval(() => {
      if (!cancelled) void sync(false);
    }, 2000);

    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      clearInterval(pollTimer);
    };
  }, [activeRoomId, activeUser.id, broadcastVersion, fetchMessages, markAsRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeRoomId]);

  const otherUser = activeConversation
    ? getOtherParticipant(activeConversation)
    : null;
  const blockStatus = otherUser
    ? getBlockStatus(otherUser.id)
    : { blockedByMe: false, blockedByOther: false };

  const scheduleAiSellerReply = async (
    conv: ChatConversation,
    seller: { id: string; name: string; avatar: string },
    userMessage: string,
    messageType: "text" | "image",
    historySnapshot: ChatMessage[]
  ) => {
    if (!aiAutoReply || demoOverride) return;
    const status = getBlockStatus(seller.id);
    if (status.blockedByMe || status.blockedByOther) return;

    setAiTypingRoomId(conv.id);
    try {
      const [replyRes] = await Promise.all([
        fetch("/api/chat/ai-reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sellerName: seller.name,
            product: conv.activeProduct,
            userMessage,
            messageType,
            recentHistory: historySnapshot.slice(-6).map((m) => ({
              senderName: m.senderName,
              content: m.content,
            })),
          }),
        }).then((r) => r.json() as Promise<{ reply?: string }>),
        new Promise((r) => setTimeout(r, 900)),
      ]);

      const replyText = replyRes.reply?.trim();
      if (!replyText) return;

      const sent = await sendMessage({
        conversationId: conv.id,
        messageType: "text",
        content: replyText,
        senderOverride: seller,
      });

      if (sent.ok && sent.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === sent.message!.id)
            ? prev
            : [...prev, sent.message!]
        );
        if (activeRoomId === conv.id) {
          void markAsRead(conv.id);
        }
      }
    } catch {
      // Ignore transient AI reply errors
    } finally {
      setAiTypingRoomId((curr) => (curr === conv.id ? null : curr));
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !otherUser || !text.trim() || sending) return;
    const outgoing = text.trim();
    setSending(true);
    const res = await sendMessage({
      conversationId: activeConversation.id,
      messageType: "text",
      content: outgoing,
    });
    setSending(false);
    if (res.ok && res.message) {
      setText("");
      const nextHistory = [...messages, res.message];
      setMessages(nextHistory);
      void scheduleAiSellerReply(
        activeConversation,
        otherUser,
        outgoing,
        "text",
        nextHistory
      );
    } else if (res.error) {
      pushToast(res.error, "warning");
    }
  };

  const handleSendImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeConversation || !otherUser) return;
    if (!file.type.startsWith("image/")) {
      pushToast("請選擇圖片檔案（JPG / PNG）", "warning");
      return;
    }

    setSending(true);
    try {
      const dataUrl = await compressChatImage(file);
      const res = await sendMessage({
        conversationId: activeConversation.id,
        messageType: "image",
        content: "[圖片]",
        imageUrl: dataUrl,
      });
      if (res.ok && res.message) {
        const nextHistory = [...messages, res.message];
        setMessages(nextHistory);
        void scheduleAiSellerReply(
          activeConversation,
          otherUser,
          "[圖片]",
          "image",
          nextHistory
        );
      } else if (res.error) {
        pushToast(res.error, "warning");
      }
    } catch {
      pushToast("圖片處理失敗，請換一張再試", "warning");
    } finally {
      setSending(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otherUser || !activeConversation) return;
    setSubmittingReport(true);
    const ok = await reportUser({
      conversationId: activeConversation.id,
      reportedId: otherUser.id,
      reason: reportReason,
      detail: reportDetail,
    });
    setSubmittingReport(false);
    if (ok) {
      setReportOpen(false);
      setReportDetail("");
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-3xl border border-[#DCECEF] bg-white shadow-sm ${
        compact ? "h-[560px]" : "h-[calc(100vh-170px)] min-h-[540px]"
      }`}
    >
      <div className="grid h-full md:grid-cols-[300px_1fr]">
        {/* ══ 左側：聊天對象列表 ══ */}
        <aside
          className={`flex h-full flex-col border-r border-[#DCECEF] bg-[#F7FBFC] ${
            activeConversation ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#DCECEF] bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[#2B7FA3]" />
              <h2 className="text-sm font-extrabold text-slate-900">
                聊聊對象（{conversations.length}）
              </h2>
            </div>
            {demoOverride && (
              <button
                type="button"
                onClick={() => setDemoOverride(null)}
                className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-200"
              >
                切回本人身份
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {loadingConversations ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                載入對話中...
              </div>
            ) : conversations.length > 0 ? (
              conversations.map((conv) => {
                const other = getOtherParticipant(conv);
                const unread = getUnreadForConversation(conv);
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedRoomId(conv.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "bg-[#E8F5F8] ring-1 ring-[#2B7FA3]/40"
                        : "bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2B7FA3] text-base font-extrabold text-white">
                      {other.avatar}
                      {unread > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ec6a5a] px-1 text-[10px] font-extrabold text-white shadow-xs">
                          {unread}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold text-slate-900">
                          {other.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      {conv.activeProduct && (
                        <p className="truncate text-[11px] font-semibold text-[#2B7FA3]">
                          [{conv.activeProduct.title}]
                        </p>
                      )}
                      <p className="truncate text-xs text-slate-500">
                        {conv.lastMessagePreview || "點擊開始傳送訊息"}
                      </p>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                目前還沒有聊聊紀錄，快去商品頁面點選「聊聊」詢問賣家吧！
              </div>
            )}
          </div>
        </aside>

        {/* ══ 右側：聊天室主體 ══ */}
        <section
          className={`flex h-full flex-col bg-white ${
            activeConversation ? "flex" : "hidden md:flex"
          }`}
        >
          {activeConversation && otherUser ? (
            <>
              {/* 1. 聊天室標頭（對方頭像、暱稱、封鎖與檢舉、雙向測試切換） */}
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCECEF] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedRoomId(null)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                    aria-label="返回聊聊列表"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2B7FA3] text-sm font-extrabold text-white">
                    {otherUser.avatar}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-900">
                        {otherUser.name}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        即時連線
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      目前身份：{activeUser.name}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* AI 模擬回覆開關 */}
                  <button
                    type="button"
                    onClick={() => setAiAutoReply(!aiAutoReply)}
                    title="開啟後賣家會自動以 AI 模擬回覆訊息"
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      aiAutoReply
                        ? "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    AI 回覆：{aiAutoReply ? "開" : "關"}
                  </button>

                  {/* 雙向即時收發測試切換鈕 */}
                  <button
                    type="button"
                    onClick={() =>
                      setDemoOverride(demoOverride ? null : otherUser)
                    }
                    title="切換身份以體驗真實雙向即時傳訊"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-2.5 py-1.5 text-[11px] font-bold text-[#2B7FA3] hover:bg-[#E8F5F8]"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {demoOverride ? "切回買家" : "模擬對方回覆"}
                  </button>

                  {/* 封鎖／解除封鎖 */}
                  {blockStatus.blockedByMe ? (
                    <button
                      type="button"
                      onClick={() => void unblockUser(otherUser.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      解除封鎖
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void blockUser(otherUser.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      封鎖
                    </button>
                  )}

                  {/* 檢舉 */}
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    檢舉
                  </button>
                </div>
              </header>

              {/* 2. 上方正在討論的商品資訊卡片（點擊返回商品頁） */}
              {activeConversation.activeProduct && (
                <Link
                  href={activeConversation.activeProduct.url}
                  className="flex items-center justify-between gap-3 border-b border-[#DCECEF] bg-[#F7FBFC] px-4 py-2.5 transition hover:bg-[#E8F5F8]/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#DCECEF] bg-white">
                      {activeConversation.activeProduct.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeConversation.activeProduct.imageUrl}
                          alt={activeConversation.activeProduct.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <BookOpen className="h-4 w-4 text-[#2B7FA3]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-slate-900">
                        {activeConversation.activeProduct.title}
                      </p>
                      <p className="text-xs font-black text-[#2B7FA3]">
                        {activeConversation.activeProduct.price === 0
                          ? "免費贈書 NT$ 0"
                          : `NT$ ${activeConversation.activeProduct.price}`}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCECEF] bg-white px-2.5 py-1 text-[11px] font-bold text-[#2B7FA3]">
                    返回商品頁
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </Link>
              )}

              {/* 3. 訊息氣泡區 */}
              <div className="flex-1 space-y-3 overflow-y-auto bg-[#F9FBFD] p-4">
                {loadingMessages ? (
                  <div className="flex items-center justify-center py-12 text-xs text-slate-400">
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    載入對話紀錄中...
                  </div>
                ) : messages.length > 0 ? (
                  messages.map((msg) => {
                    const isMine = msg.senderId === activeUser.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${
                          isMine ? "flex-row-reverse" : "flex-row"
                        }`}
                      >
                        {/* 頭像 */}
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                            isMine
                              ? "bg-[#E8F5F8] text-[#1e5bb8]"
                              : "bg-[#2B7FA3] text-white"
                          }`}
                        >
                          {msg.senderAvatar}
                        </div>

                        {/* 暱稱 + 氣泡 + 時間 */}
                        <div
                          className={`flex max-w-[75%] flex-col ${
                            isMine ? "items-end" : "items-start"
                          }`}
                        >
                          <span className="mb-0.5 text-[10px] font-semibold text-slate-400">
                            {msg.senderName}
                          </span>

                          {msg.messageType === "image" && msg.imageUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewImage(msg.imageUrl!)}
                              className="overflow-hidden rounded-2xl border border-[#DCECEF] bg-white p-1 shadow-xs"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={msg.imageUrl}
                                alt="聊聊圖片"
                                className="max-h-56 max-w-[220px] rounded-xl object-cover"
                              />
                            </button>
                          ) : (
                            <div
                              className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs sm:text-sm ${
                                isMine
                                  ? "rounded-br-sm bg-[#2B7FA3] text-white"
                                  : "rounded-bl-sm border border-[#DCECEF] bg-white text-slate-800"
                              }`}
                            >
                              {msg.content}
                            </div>
                          )}

                          <span className="mt-0.5 text-[10px] text-slate-400">
                            {formatTime(msg.createdAt)}
                            {isMine && (msg.isRead ? " · 已讀" : "")}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-xs text-slate-400">
                    尚未有任何訊息，打個招呼詢問書況或面交時間吧！
                  </div>
                )}
                {aiTypingRoomId === activeConversation.id && (
                  <div className="flex items-end gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2B7FA3] text-xs font-extrabold text-white">
                      {otherUser.avatar}
                    </div>
                    <div className="rounded-2xl rounded-bl-sm border border-[#DCECEF] bg-white px-3.5 py-2 text-xs text-slate-500 shadow-xs">
                      <span className="inline-flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin text-[#2B7FA3]" />
                        {otherUser.name} 正在輸入中...
                      </span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* 4. 底部輸入列（或封鎖提示） */}
              {blockStatus.blockedByMe ? (
                <div className="flex items-center justify-between border-t border-[#DCECEF] bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="h-4 w-4" />
                    您已封鎖「{otherUser.name}」，目前無法傳送訊息。
                  </span>
                  <button
                    type="button"
                    onClick={() => void unblockUser(otherUser.id)}
                    className="rounded-lg bg-white px-3 py-1 font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                  >
                    解除封鎖
                  </button>
                </div>
              ) : blockStatus.blockedByOther ? (
                <div className="border-t border-[#DCECEF] bg-slate-100 px-4 py-3 text-center text-xs font-semibold text-slate-500">
                  目前無法傳送訊息給對方。
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleSendText(e)}
                  className="flex items-center gap-2 border-t border-[#DCECEF] bg-white px-3 py-2.5"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleSendImage(e)}
                  />
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => fileInputRef.current?.click()}
                    title="傳送圖片"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCECEF] bg-[#F7FBFC] text-[#2B7FA3] hover:bg-[#E8F5F8]"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="輸入訊息詢問書況、筆記或校內面交時間..."
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3.5 text-sm text-slate-900 outline-none focus:border-[#2B7FA3]"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#2B7FA3] px-4 text-xs font-bold text-white transition hover:bg-[#1e5bb8] disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    傳送
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-400">
              <MessageCircle className="h-12 w-12 text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-600">
                選擇左側聊天對象開始對話
              </p>
              <p className="mt-1 text-xs">
                同一買家與賣家的所有對話都會整合在同一個聊天室中。
              </p>
            </div>
          )}
        </section>
      </div>

      {/* 圖片放大預覽 */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage}
            alt="圖片預覽"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}

      {/* 檢舉彈窗 */}
      {reportOpen && otherUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setReportOpen(false)}
        >
          <form
            onSubmit={(e) => void handleReportSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#DCECEF] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                檢舉用戶：{otherUser.name}
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                請選擇檢舉原因
              </label>
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <input
                    type="radio"
                    name="reportReason"
                    checked={reportReason === r}
                    onChange={() => setReportReason(r)}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                補充說明（選填）
              </label>
              <textarea
                rows={3}
                value={reportDetail}
                onChange={(e) => setReportDetail(e.target.value)}
                placeholder="簡述事情經過，協助管理員快速處理..."
                className="w-full rounded-xl border border-[#DCECEF] bg-[#F7FBFC] px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2B7FA3]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {submittingReport ? "送出中..." : "送出檢舉"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
