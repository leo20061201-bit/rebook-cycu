-- RE:BOOK｜書適圈 (中原大學 CYCU) 資料庫正規化升級 Migration
-- 目標：分離「書本圖鑑 (books)」與「賣家上架商品 (listings)」，建立「系所 (departments) - 課程 (courses) - 書籍 (books)」多對多關聯

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 中原系所表
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) UNIQUE NOT NULL,        -- 系所代碼，如 'CS', 'EE', 'BA', 'GE'(通識)
  name VARCHAR(100) NOT NULL,              -- 系所名稱，如 '資訊工程學系'
  college VARCHAR(100),                    -- 所屬學院，如 '電機資訊學院'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 中原課程表 (對接 /courses 頁面)
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  course_code VARCHAR(30),                 -- 課號（選填，如 'CS101'）
  name VARCHAR(150) NOT NULL,              -- 課名，如 '資料結構'、'微積分'
  professor VARCHAR(100),                  -- 授課老師（選填，方便同學精準找同老師用書）
  is_general BOOLEAN DEFAULT FALSE,        -- 是否為共同必修或通識課
  created_at TIMESTAMPTZ DEFAULT NOW(),
  -- 防止同系同課名同老師重複建檔
  UNIQUE (department_id, name, professor)
);

-- 3. 書本圖鑑主表 (Master Catalog，每本實體書種只會有一筆)
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  isbn_13 VARCHAR(13) UNIQUE,              -- 正規化後的純數字 13 碼（唯一鍵；無 ISBN 的老師自編講義可為 NULL）
  isbn_10 VARCHAR(10),                     -- 備用 10 碼 ISBN
  title VARCHAR(255) NOT NULL,             -- 標準書名
  author VARCHAR(255),                     -- 作者
  publisher VARCHAR(150),                  -- 出版社
  edition VARCHAR(50),                     -- 版次，如 '第8版'、'Global Edition'
  publish_year INT,                        -- 出版年份
  cover_url TEXT,                          -- 書封圖片 URL
  is_verified BOOLEAN DEFAULT FALSE,       -- 管理員驗證標記（避免後續賣家誤改正確書目）
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. 書本 <-> 課程 多對多關聯表（核心智慧歸類表）
CREATE TABLE IF NOT EXISTS public.book_courses (
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  usage_count INT DEFAULT 1 NOT NULL,      -- 紀錄有幾位同學把這本書歸類到這門課（用來排序推薦！）
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (book_id, course_id)
);

-- 5. 賣家上架商品表 (每筆上架都是一本實際要賣的二手書)
CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL, -- 紀錄賣家當初是修哪門課買的
  seller_id UUID NOT NULL,                 -- 關聯至你的 users / auth.users 表
  price INT NOT NULL CHECK (price >= 0),   -- 售價（新台幣）
  condition VARCHAR(20) NOT NULL CHECK (
    condition IN ('brand_new', 'like_new', 'good', 'acceptable')
  ),                                       -- 書況：全新 / 近全新 / 良好 / 有使用痕跡
  notes_level VARCHAR(20) NOT NULL CHECK (
    notes_level IN ('none', 'light', 'moderate', 'heavy')
  ),                                       -- 劃記程度：無劃記 / 少量 / 中等 / 滿滿學霸筆記
  description TEXT,                        -- 賣家補充說明
  images TEXT[] DEFAULT '{}',              -- 賣家實拍照片 URL 陣列
  meetup_location VARCHAR(100),            -- 中原校內面交點，如 '全人村'、'教學大樓'、'麥當勞'
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'reserved', 'sold', 'archived')
  ),                                       -- 上架狀態：販售中 / 保留中 / 已售出 / 已下架
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 常用查詢索引（大幅加速掃碼查詢與課程篩選）
CREATE INDEX IF NOT EXISTS idx_books_isbn13 ON public.books(isbn_13);
CREATE INDEX IF NOT EXISTS idx_books_isbn10 ON public.books(isbn_10);
CREATE INDEX IF NOT EXISTS idx_courses_dept ON public.courses(department_id);
CREATE INDEX IF NOT EXISTS idx_book_courses_course ON public.book_courses(course_id);
CREATE INDEX IF NOT EXISTS idx_listings_book_status ON public.listings(book_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON public.listings(seller_id);

-- 圖鑑總覽彙總 View（即時計算在售本數與最低價）
CREATE OR REPLACE VIEW public.book_catalog_summary AS
SELECT
  b.*,
  COUNT(l.id) FILTER (WHERE l.status = 'active') AS active_listing_count,
  MIN(l.price) FILTER (WHERE l.status = 'active') AS min_price,
  MAX(l.created_at) FILTER (WHERE l.status = 'active') AS latest_listed_at
FROM public.books b
LEFT JOIN public.listings l ON b.id = l.book_id
GROUP BY b.id;

-- Upsert 書本與課程關聯並累加使用熱度計數
CREATE OR REPLACE FUNCTION public.increment_book_course_usage(
  p_book_id UUID,
  p_course_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.book_courses (book_id, course_id, usage_count)
  VALUES (p_book_id, p_course_id, 1)
  ON CONFLICT (book_id, course_id)
  DO UPDATE SET usage_count = public.book_courses.usage_count + 1;
END;
$$;

-- 預置通用/通識分類與主要中原系所
INSERT INTO public.departments (code, name, college) VALUES
  ('GE', '通識教育／共同必修／其他', '通識教育中心'),
  ('IM', '資訊管理學系', '商學院'),
  ('CS', '資訊工程學系', '電機資訊學院'),
  ('EE', '電機工程學系', '電機資訊學院'),
  ('EL', '電子工程學系', '電機資訊學院'),
  ('IE-A', '工業工程學系管理組', '電機資訊學院'),
  ('IE-B', '工業工程學系工程組', '電機資訊學院'),
  ('SC', '智慧運算與大數據學士班', '智慧運算與量子資訊學院')
ON CONFLICT (code) DO NOTHING;
