-- RE:BOOK｜書適圈 聊聊即時通訊系統 Migration
-- 包含：聊天室（同買賣家唯一整合）、訊息紀錄（文字/圖片/商品快照）、封鎖名單、檢舉紀錄

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 聊聊對話室（同一買家與賣家之間整合為單一聊天室，不重複建立）
CREATE TABLE IF NOT EXISTS public.chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a TEXT NOT NULL,              -- 較小的 user_id（字典序，確保雙方唯一鍵）
  participant_b TEXT NOT NULL,              -- 較大的 user_id
  participant_a_name TEXT NOT NULL,
  participant_a_avatar TEXT DEFAULT '📘',
  participant_b_name TEXT NOT NULL,
  participant_b_avatar TEXT DEFAULT '🎓',
  -- 目前正在討論的商品（點擊可返回商品頁；從不同商品進入時更新此商品資訊）
  active_product_id TEXT,
  active_product_title TEXT,
  active_product_price INT,
  active_product_image TEXT,
  active_product_url TEXT,
  last_message_preview TEXT DEFAULT '',
  last_message_at TIMESTAMPTZ DEFAULT NOW(),
  unread_for_a INT DEFAULT 0 NOT NULL,
  unread_for_b INT DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (participant_a, participant_b)
);

-- 2. 聊聊訊息紀錄（支援文字、圖片、商品卡片）
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT DEFAULT '📘',
  message_type VARCHAR(20) NOT NULL DEFAULT 'text' CHECK (
    message_type IN ('text', 'image', 'product_card')
  ),
  content TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  product_snapshot JSONB,
  is_read BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 封鎖名單
CREATE TABLE IF NOT EXISTS public.chat_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);

-- 4. 檢舉紀錄
CREATE TABLE IF NOT EXISTS public.chat_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES public.chat_conversations(id) ON DELETE SET NULL,
  reporter_id TEXT NOT NULL,
  reported_id TEXT NOT NULL,
  reason VARCHAR(100) NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_conv_a ON public.chat_conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_chat_conv_b ON public.chat_conversations(participant_b);
CREATE INDEX IF NOT EXISTS idx_chat_conv_last ON public.chat_conversations(last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_msg_conv_time ON public.chat_messages(conversation_id, created_at ASC);

-- 啟用 Supabase Realtime 推播（若為 Supabase 環境）
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_conversations;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
