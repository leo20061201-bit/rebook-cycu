-- RE:BOOK｜書適圈 真實後端資料表與 RLS 安全性政策 Migration
-- 包含：users（使用者擴充）、books（書籍主檔）、listings（校內二手書上架）、transactions（預約面交紀錄）

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 使用者擴充資料表 (users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname VARCHAR(80) NOT NULL DEFAULT '中原同學',
  department VARCHAR(100) NOT NULL DEFAULT '資訊管理學系',
  grade VARCHAR(20) NOT NULL DEFAULT '大二',
  avatar_emoji VARCHAR(16) DEFAULT '📘',
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  completed_trades INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 書籍主檔 (books)
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code VARCHAR(40) NOT NULL,            -- 如 'CYCU-IM-141'
  title VARCHAR(255) NOT NULL,
  authors TEXT[] NOT NULL DEFAULT '{}',        -- 作者陣列
  publisher VARCHAR(150),
  edition VARCHAR(80),
  publish_year INT,
  isbn_13 VARCHAR(13) UNIQUE,                  -- 允許 NULL（確實無 ISBN 的自編講義）
  cover_url TEXT,
  list_price INT NOT NULL DEFAULT 0,           -- 參考定價
  department_id VARCHAR(60),
  grade VARCHAR(20),
  course_name VARCHAR(150),
  instructor VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 若舊表已存在則補齊缺少欄位
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS course_code VARCHAR(40);
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS authors TEXT[] DEFAULT '{}';
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS list_price INT DEFAULT 0;
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS department_id VARCHAR(60);
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS grade VARCHAR(20);
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS course_name VARCHAR(150);
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS instructor VARCHAR(100);

-- 3. 校內二手書上架 (listings)
CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  condition VARCHAR(20) NOT NULL CHECK (condition IN ('全新', '近全新', '良好', '普通')),
  notes VARCHAR(60) NOT NULL DEFAULT '少量重點畫線',
  price INT NOT NULL CHECK (price >= 0),
  trade_type VARCHAR(20) NOT NULL DEFAULT '出售' CHECK (trade_type IN ('出售', '捐贈', '交換')),
  meetup_locations TEXT[] NOT NULL DEFAULT '{"全人村"}',
  meetup_times TEXT[] NOT NULL DEFAULT '{"12:10 - 13:00"}',
  description TEXT,
  images TEXT[] DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT '上架中' CHECK (status IN ('上架中', '已預約', '已售出')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. 面交預約與交易紀錄 (transactions)
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  selected_location VARCHAR(80) NOT NULL,
  selected_date VARCHAR(40) NOT NULL,
  selected_time_slot VARCHAR(60) NOT NULL,
  buyer_message TEXT,
  status VARCHAR(30) NOT NULL DEFAULT '等待賣家確認',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_books_isbn13 ON public.books(isbn_13);
CREATE INDEX IF NOT EXISTS idx_books_course_code ON public.books(course_code);
CREATE INDEX IF NOT EXISTS idx_listings_book_status ON public.listings(book_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON public.listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_tx_buyer_seller ON public.transactions(buyer_id, seller_id);

-- =============================================
-- Row Level Security (RLS) 安全性政策
-- =============================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "users_public_read" ON public.users FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "users_self_insert" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "users_self_update" ON public.users FOR UPDATE USING (auth.uid() = id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "books_public_read" ON public.books FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "books_auth_insert" ON public.books FOR INSERT WITH CHECK (auth.role() = 'authenticated');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "books_auth_update" ON public.books FOR UPDATE USING (auth.role() = 'authenticated');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "listings_public_read" ON public.listings FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "listings_seller_insert" ON public.listings FOR INSERT WITH CHECK (auth.uid() = seller_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "listings_seller_update" ON public.listings FOR UPDATE USING (auth.uid() = seller_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "listings_seller_delete" ON public.listings FOR DELETE USING (auth.uid() = seller_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "tx_parties_read" ON public.transactions
    FOR SELECT USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "tx_buyer_insert" ON public.transactions
    FOR INSERT WITH CHECK (auth.uid() = buyer_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "tx_parties_update" ON public.transactions
    FOR UPDATE USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
