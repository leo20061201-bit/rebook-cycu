-- RE:BOOK｜書適圈 二手好物資料表 Migration
CREATE TABLE IF NOT EXISTS public.goods (
  id TEXT PRIMARY KEY,
  cat VARCHAR(40) NOT NULL DEFAULT 'other',
  title VARCHAR(255) NOT NULL,
  price INT NOT NULL DEFAULT 0 CHECK (price >= 0),
  cond VARCHAR(20) NOT NULL DEFAULT '近全新',
  qty INT NOT NULL DEFAULT 1 CHECK (qty >= 0),
  status VARCHAR(20) NOT NULL DEFAULT '販售中',
  seller_id TEXT NOT NULL DEFAULT 'student',
  seller_name VARCHAR(80) NOT NULL DEFAULT '中原同學',
  seller_dept VARCHAR(100) NOT NULL DEFAULT '中原大學',
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  place TEXT[] NOT NULL DEFAULT '{"全人村廣場"}',
  methods TEXT[] NOT NULL DEFAULT '{"校園面交"}',
  usage_time TEXT NOT NULL DEFAULT '',
  func_desc TEXT NOT NULL DEFAULT '',
  appearance_desc TEXT NOT NULL DEFAULT '',
  buyer_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goods_cat ON public.goods(cat);
CREATE INDEX IF NOT EXISTS idx_goods_created_at ON public.goods(created_at DESC);

ALTER TABLE public.goods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goods_public_read" ON public.goods;
CREATE POLICY "goods_public_read"
  ON public.goods FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "goods_public_write" ON public.goods;
CREATE POLICY "goods_public_write"
  ON public.goods FOR ALL
  USING (true)
  WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.goods TO anon, authenticated, service_role;
