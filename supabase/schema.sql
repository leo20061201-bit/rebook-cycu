-- RE:BOOK｜書適圈 (中原大學 CYCU) Supabase 資料庫正規化結構
-- 說明：支援「書本圖鑑 (books)」與「賣家上架商品 (listings)」分離，以及「系所 - 課程 - 書本」多對多關聯。
-- 實際執行建議使用 supabase/migrations/20261130_upgrade_books_courses_listings.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 中原系所表
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  college VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 中原課程表 (對接 /courses 頁面)
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  course_code VARCHAR(30),
  name VARCHAR(150) NOT NULL,
  professor VARCHAR(100),
  is_general BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (department_id, name, professor)
);

-- 3. 書本圖鑑主表 (Master Catalog，每本實體書種只會有一筆)
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  isbn_13 VARCHAR(13) UNIQUE,
  isbn_10 VARCHAR(10),
  title VARCHAR(255) NOT NULL,
  author VARCHAR(255),
  publisher VARCHAR(150),
  edition VARCHAR(50),
  publish_year INT,
  cover_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. 書本 <-> 課程 多對多關聯表（核心智慧歸類表）
CREATE TABLE IF NOT EXISTS public.book_courses (
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  usage_count INT DEFAULT 1 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (book_id, course_id)
);

-- 5. 賣家上架商品表 (每筆上架都是一本實際要賣的二手書)
CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  seller_id UUID NOT NULL,
  price INT NOT NULL CHECK (price >= 0),
  condition VARCHAR(20) NOT NULL CHECK (
    condition IN ('brand_new', 'like_new', 'good', 'acceptable')
  ),
  notes_level VARCHAR(20) NOT NULL CHECK (
    notes_level IN ('none', 'light', 'moderate', 'heavy')
  ),
  description TEXT,
  images TEXT[] DEFAULT '{}',
  meetup_location VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'reserved', 'sold', 'archived')
  ),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 常用查詢索引
CREATE INDEX IF NOT EXISTS idx_books_isbn13 ON public.books(isbn_13);
CREATE INDEX IF NOT EXISTS idx_books_isbn10 ON public.books(isbn_10);
CREATE INDEX IF NOT EXISTS idx_courses_dept ON public.courses(department_id);
CREATE INDEX IF NOT EXISTS idx_book_courses_course ON public.book_courses(course_id);
CREATE INDEX IF NOT EXISTS idx_listings_book_status ON public.listings(book_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON public.listings(seller_id);

-- 書本圖鑑彙總 View
CREATE OR REPLACE VIEW public.book_catalog_summary AS
SELECT
  b.*,
  COUNT(l.id) FILTER (WHERE l.status = 'active') AS active_listing_count,
  MIN(l.price) FILTER (WHERE l.status = 'active') AS min_price,
  MAX(l.created_at) FILTER (WHERE l.status = 'active') AS latest_listed_at
FROM public.books b
LEFT JOIN public.listings l ON b.id = l.book_id
GROUP BY b.id;

-- 使用者、收藏、交易、評價與許願清單（預留結構）
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  student_label TEXT,
  department_id UUID REFERENCES public.departments(id),
  grade TEXT CHECK (grade IN ('大一', '大二', '大三', '大四')),
  avatar_url TEXT,
  rating NUMERIC(3, 2) DEFAULT 5.0,
  completed_trades INTEGER DEFAULT 0,
  cancelled_trades INTEGER DEFAULT 0,
  no_show_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.collections (
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  book_id UUID REFERENCES public.books(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  buyer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  selected_location TEXT NOT NULL,
  selected_date TEXT NOT NULL,
  selected_time_slot TEXT NOT NULL,
  buyer_message TEXT,
  status TEXT NOT NULL CHECK (
    status IN ('等待賣家確認', '已確認預約', '等待面交', '交易完成', '已取消')
  ),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  course_name TEXT,
  department_id UUID REFERENCES public.departments(id),
  grade TEXT,
  isbn TEXT,
  max_price INTEGER,
  note TEXT,
  matched_listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
