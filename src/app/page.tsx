"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  LayoutGrid,
  Leaf,
  Search,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { BookCollectorCard } from "@/components/BookCollectorCard";
import { BookQuickModal } from "@/components/BookQuickModal";
import { WishlistModal } from "@/components/WishlistModal";
import { CYCU_COLLEGES, CYCU_DEPARTMENTS } from "@/data/mockCatalog";
import { BookCard } from "@/types/rebook";

const HERO_SLOGANS: [string, string][] = [
  ["預算有限照樣買，", "二手書海任你採。"],
  ["讓好書繼續流浪，", "把知識傳到遠方。"],
  ["每一頁都有溫度，", "下一站由你守護。"],
  ["舊書換新主，", "閱讀不落幕。"],
  ["銅板價格挖好書，", "省錢閱讀不認輸。"],
  ["經典好書不嫌舊，", "超值優惠隨你湊。"],
  ["讀完別當裝飾品，", "一鍵轉手變現金。"],
  ["買書賣書一指通，", "書櫃荷包都輕鬆。"],
];

const SLOGAN_STORAGE_KEY = "rebook-cycu-last-slogan-idx";

export default function HomePage() {
  const router = useRouter();
  const { books, listings, collectionIds, toggleCollect } = useRebook();
  const [sloganIndex, setSloganIndex] = useState(0);
  const [heroInput, setHeroInput] = useState("");
  const [quickBook, setQuickBook] = useState<BookCard | null>(null);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistPrefill, setWishlistPrefill] = useState<BookCard | null>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      try {
        const lastRaw = window.localStorage.getItem(SLOGAN_STORAGE_KEY);
        const lastIdx = lastRaw !== null ? Number.parseInt(lastRaw, 10) : -1;
        const candidates = HERO_SLOGANS.map((_, idx) => idx).filter(
          (idx) => idx !== lastIdx
        );
        const nextIdx =
          candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
        window.localStorage.setItem(SLOGAN_STORAGE_KEY, String(nextIdx));
        setSloganIndex(nextIdx);
      } catch {
        setSloganIndex(Math.floor(Math.random() * HERO_SLOGANS.length));
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const hotPurchasableBooks = useMemo(() => {
    return [...books]
      .filter((b) => listings.some((l) => l.bookId === b.id && l.isAvailable))
      .sort((a, b) => {
        const aCount = listings.filter((l) => l.bookId === a.id && l.isAvailable).length;
        const bCount = listings.filter((l) => l.bookId === b.id && l.isAvailable).length;
        return bCount - aCount;
      })
      .slice(0, 5);
  }, [books, listings]);

  const fanBooks = hotPurchasableBooks.slice(0, 3);

  const dualDegreeDepts = useMemo(
    () => CYCU_DEPARTMENTS.filter((d) => d.name.includes("雙學士")),
    []
  );

  const countDeptBooks = (deptId: string) =>
    books.filter((b) => b.departmentId === deptId).length;

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroInput.trim();
    router.push(q ? `/catalog?q=${encodeURIComponent(q)}` : "/catalog");
  };

  return (
    <div style={{ background: "var(--bg)" }}>
      {/* ══ 滿版 Hero Banner（無圓角） ══ */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background: "linear-gradient(120deg, #0a4f9f, #0079b4)",
          paddingTop: "64px",
          paddingBottom: "64px",
        }}
      >
        <div className="mx-auto grid max-w-[1100px] items-center gap-10 px-4 sm:px-6 md:grid-cols-[1.3fr_0.9fr]">
          {/* Left */}
          <div className="space-y-5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
              style={{ background: "rgba(255,255,255,0.18)", backdropFilter: "blur(4px)" }}
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--amber)" }} />
              中原大學 CYCU 校園教材循環計畫
            </span>

            <h1
              className="leading-[1.15] tracking-tight text-white"
              style={{
                fontSize: "clamp(2.4rem, 5vw, 4.25rem)",
                fontWeight: 800,
                fontFamily: "var(--font-display)",
              }}
            >
              {HERO_SLOGANS[sloganIndex][0]}
              <br />
              {HERO_SLOGANS[sloganIndex][1]}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed sm:text-base" style={{ color: "#cfe3f6" }}>
              依系所與年級找到每門課的用書，向學長姐買二手、拍照上架、捐給下一屆。
            </p>

            {/* 搜尋列 */}
            <form onSubmit={handleHeroSearch} className="flex max-w-xl items-center gap-2 pt-1">
              <label
                className="flex flex-1 items-center gap-2.5 px-5"
                style={{
                  height: "52px",
                  borderRadius: "99px",
                  background: "#fff",
                  boxShadow: "0 4px 16px -4px rgba(0,0,0,0.20)",
                }}
              >
                <Search className="h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
                <input
                  type="text"
                  value={heroInput}
                  onChange={(e) => setHeroInput(e.target.value)}
                  placeholder="書名、作者或 ISBN"
                  className="h-full w-full bg-transparent text-sm font-medium outline-none"
                  style={{ color: "var(--text-main)" }}
                />
              </label>
              <button
                type="submit"
                className="shrink-0 font-bold transition active:scale-95"
                style={{
                  height: "52px",
                  padding: "0 24px",
                  borderRadius: "99px",
                  background: "var(--amber)",
                  color: "var(--amber-text)",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                }}
              >
                搜尋
              </button>
            </form>
          </div>

          {/* Right: 扇形書卡 */}
          <div className="relative mx-auto hidden h-[280px] w-full max-w-[380px] md:block">
            {fanBooks.map((book, idx) => {
              const dept = CYCU_DEPARTMENTS.find((d) => d.id === book.departmentId);
              const hue = (book.id.charCodeAt(0) * 47 + book.id.charCodeAt(book.id.length - 1) * 13) % 360;
              const fanStyle: React.CSSProperties =
                idx === 0
                  ? { transform: "translateX(-92px) rotate(-8deg)", zIndex: 1 }
                  : idx === 1
                    ? { transform: "translateX(0) rotate(-2deg)", zIndex: 10 }
                    : { transform: "translateX(92px) rotate(8deg)", zIndex: 20 };
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setQuickBook(book)}
                  className="absolute top-4 text-left transition-all duration-300 hover:-translate-y-3"
                  style={{
                    left: "50%",
                    marginLeft: "-82px",
                    width: "164px",
                    borderRadius: "24px",
                    background: "#fff",
                    padding: "8px",
                    boxShadow: "0 14px 34px -12px rgba(0,0,0,0.35)",
                    ...fanStyle,
                  }}
                >
                  <div
                    className="relative flex flex-col justify-between overflow-hidden p-3.5 text-white"
                    style={{
                      aspectRatio: "3/4",
                      borderRadius: "18px",
                      background: book.coverUrl
                        ? "#0f172a"
                        : `linear-gradient(160deg, hsl(${hue} 45% 52%), hsl(${(hue + 30) % 360} 42% 30%))`,
                    }}
                  >
                    {book.coverUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              "linear-gradient(180deg, rgba(15,23,42,0.45) 0%, rgba(15,23,42,0.12) 45%, rgba(15,23,42,0.85) 100%)",
                          }}
                        />
                      </>
                    ) : (
                      <>
                        <div className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }} />
                        <div className="pointer-events-none absolute bottom-6 right-3 h-8 w-8 rounded-xl" style={{ background: "rgba(255,255,255,0.10)", transform: "rotate(12deg)" }} />
                      </>
                    )}
                    <span className="relative z-10 text-[10px] font-medium" style={{ color: "rgba(255,255,255,0.85)" }}>
                      {dept?.shortName ?? ""}
                    </span>
                    <div className="relative z-10 space-y-1">
                      <p className="line-clamp-2 text-sm font-extrabold leading-snug text-white">{book.title}</p>
                      <p className="line-clamp-1 text-[11px]" style={{ color: "rgba(255,255,255,0.80)" }}>{book.author}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ 快捷入口卡片 ══ */}
      <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              href: "/catalog",
              icon: <LayoutGrid className="h-5 w-5" />,
              iconBg: "var(--primary-light)",
              iconColor: "var(--primary)",
              title: "書籍圖鑑",
              desc: "依系所、年級、課程找書",
            },
            {
              href: "/goods#goods",
              icon: <ShoppingBag className="h-5 w-5" />,
              iconBg: "#fef4d9",
              iconColor: "#b4820b",
              title: "二手好物",
              desc: "文具、計算機、宿舍用品與更多",
            },
            {
              href: "/sell",
              icon: <Camera className="h-5 w-5" />,
              iconBg: "#fdeef2",
              iconColor: "#e07d96",
              title: "智慧拍照上架",
              desc: "拍封面或輸入 ISBN（模擬流程）",
            },
            {
              href: "/sustainability",
              icon: <Leaf className="h-5 w-5" />,
              iconBg: "#e1f5ea",
              iconColor: "var(--success)",
              title: "永續循環",
              desc: "看看大家一起省下多少紙",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-center gap-3.5 p-4 transition card-hover"
              style={{
                borderRadius: "28px",
                background: "var(--card)",
                border: "1px solid var(--border)",
                boxShadow: "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
              }}
            >
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                style={{ background: item.iconBg, color: item.iconColor }}
              >
                {item.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold" style={{ color: "var(--text-main)" }}>{item.title}</p>
                <p className="truncate text-xs" style={{ color: "var(--text-sub)" }}>{item.desc}</p>
              </div>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                style={{ color: "var(--text-sub)" }}
              />
            </Link>
          ))}
        </div>
      </section>

      {/* ══ 學院與系所 ══ */}
      <section className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-6">
        <h2
          className="mb-4 text-xl sm:text-2xl"
          style={{ color: "var(--text-main)", fontWeight: 800, fontFamily: "var(--font-display)" }}
        >
          學院與系所
        </h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {CYCU_COLLEGES.map((college) => {
            const depts = CYCU_DEPARTMENTS.filter(
              (d) => d.collegeId === college.id && !d.name.includes("雙學士")
            );
            return (
              <div
                key={college.id}
                className="p-4"
                style={{
                  borderRadius: "28px",
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  boxShadow: "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
                }}
              >
                <h3
                  className="mb-2.5 text-base font-extrabold"
                  style={{ color: "var(--text-main)" }}
                >
                  {college.name}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {depts.map((dept) => {
                    const count = countDeptBooks(dept.id);
                    return (
                      <Link
                        key={dept.id}
                        href={`/catalog?dept=${dept.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition"
                        style={{
                          background: "var(--primary-light)",
                          color: "var(--primary)",
                        }}
                      >
                        <span>{dept.name}</span>
                        <span
                          className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                          style={{ background: "var(--primary)" }}
                        >
                          {count}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {dualDegreeDepts.length > 0 && (
            <div
              className="p-4"
              style={{
                borderRadius: "28px",
                background: "var(--card)",
                border: "1px solid var(--border)",
                boxShadow: "0 1px 2px rgba(35,45,61,.06), 0 8px 24px -12px rgba(35,45,61,.25)",
              }}
            >
              <h3 className="mb-2.5 text-base font-extrabold" style={{ color: "var(--text-main)" }}>
                國際雙學士學位學程
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {dualDegreeDepts.map((dept) => {
                  const count = countDeptBooks(dept.id);
                  return (
                    <Link
                      key={dept.id}
                      href={`/catalog?dept=${dept.id}`}
                      className="inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-semibold transition"
                      style={{ background: "var(--primary-light)", color: "var(--primary)" }}
                    >
                      <span>{dept.name}</span>
                      <span
                        className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                        style={{ background: "var(--primary)" }}
                      >
                        {count}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ══ 熱門可購買書籍 ══ */}
      <section className="mx-auto max-w-[1100px] px-4 pb-12 pt-9 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="text-xl sm:text-2xl"
            style={{ color: "var(--text-main)", fontWeight: 800, fontFamily: "var(--font-display)" }}
          >
            熱門可購買書籍
          </h2>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-1 text-xs font-bold hover:underline sm:text-sm"
            style={{ color: "var(--primary)" }}
          >
            查看全部書籍
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {hotPurchasableBooks.map((book) => (
            <BookCollectorCard
              key={book.id}
              book={book}
              listings={listings.filter((l) => l.bookId === book.id)}
              isCollected={collectionIds.includes(book.id)}
              onToggleCollect={toggleCollect}
              onOpenModal={setQuickBook}
            />
          ))}
        </div>
      </section>

      {/* Modals */}
      <BookQuickModal
        book={quickBook}
        onClose={() => setQuickBook(null)}
        onRequestWishlist={(book) => {
          setWishlistPrefill(book);
          setWishlistOpen(true);
        }}
      />
      <WishlistModal
        open={wishlistOpen}
        prefillBook={wishlistPrefill}
        onClose={() => {
          setWishlistOpen(false);
          setWishlistPrefill(null);
        }}
      />
    </div>
  );
}
