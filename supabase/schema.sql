-- RE:BOOK｜書適圈 (中原大學 CYCU) Supabase 資料庫預留結構
-- 說明：目前前端原型使用模擬資料與 localStorage；未來接軌正式環境時可於 Supabase SQL Editor 執行。

create table if not exists public.colleges (
  id text primary key,
  name text not null,
  short_name text not null,
  accent_color text default '#004B87'
);

create table if not exists public.departments (
  id text primary key,
  college_id text references public.colleges(id) on delete cascade,
  name text not null,
  short_name text not null
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  student_label text,
  department_id text references public.departments(id),
  grade text check (grade in ('大一', '大二', '大三', '大四')),
  avatar_url text,
  rating numeric(3, 2) default 5.0,
  completed_trades integer default 0,
  cancelled_trades integer default 0,
  no_show_count integer default 0,
  created_at timestamptz default now()
);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  catalog_code text unique not null,
  title text not null,
  subtitle text,
  author text not null,
  isbn text not null,
  publisher text,
  edition text,
  publish_year integer,
  college_id text references public.colleges(id),
  department_id text references public.departments(id),
  grade text check (grade in ('大一', '大二', '大三', '大四')),
  course_name text not null,
  instructor text,
  cover_url text,
  new_book_price integer default 0,
  created_at timestamptz default now()
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('出售', '免費捐贈', '開放交換')),
  price integer not null default 0,
  condition text not null check (condition in ('全新', '近全新', '良好', '普通')),
  notes_level text not null,
  bonus_materials text,
  meetup_locations text[] not null,
  meetup_date_range text not null,
  meetup_time_slots text[] not null,
  note text,
  photo_url text,
  is_available boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.collections (
  user_id uuid references public.profiles(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, book_id)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  book_id uuid references public.books(id) on delete set null,
  buyer_id uuid references public.profiles(id) on delete cascade,
  seller_id uuid references public.profiles(id) on delete cascade,
  selected_location text not null,
  selected_date text not null,
  selected_time_slot text not null,
  buyer_message text,
  status text not null check (
    status in ('等待賣家確認', '已確認預約', '等待面交', '交易完成', '已取消')
  ),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz default now()
);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  course_name text,
  department_id text references public.departments(id),
  grade text,
  isbn text,
  max_price integer,
  note text,
  matched_listing_id uuid references public.listings(id) on delete set null,
  created_at timestamptz default now()
);
