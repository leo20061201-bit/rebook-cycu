"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  ClipboardList,
  Gift,
  GraduationCap,
  Home,
  Leaf,
  Library,
  ShoppingBag,
  User,
  UserPlus,
  X,
  CheckCircle2,
  Info,
  AlertTriangle,
} from "lucide-react";
import { useRebook } from "@/context/RebookContext";
import { useChat } from "@/context/ChatContext";

const MAIN_NAV_ITEMS = [
  { href: "/", matchPath: "/", label: "首頁", shortLabel: "首頁", icon: Home },
  { href: "/catalog", matchPath: "/catalog", label: "書籍圖鑑", shortLabel: "圖鑑", icon: Library },
  { href: "/courses", matchPath: "/courses", label: "課程瀏覽", shortLabel: "課程", icon: GraduationCap },
  { href: "/goods#goods", matchPath: "/goods", label: "二手好物", shortLabel: "好物", icon: ShoppingBag },
  { href: "/sell", matchPath: "/sell", label: "我要上架", shortLabel: "上架", icon: Camera },
  { href: "/transactions", matchPath: "/transactions", label: "交易紀錄", shortLabel: "紀錄", icon: ClipboardList },
  { href: "/profile", matchPath: "/profile", label: "個人中心", shortLabel: "我的", icon: User },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { transactions, toasts, dismissToast } = useRebook();
  const { unreadTotal } = useChat();

  useEffect(() => {
    const checkHashRedirect = () => {
      const h = window.location.hash;
      if (
        pathname !== "/goods" &&
        /^#(goods|goods-|good-|seller-)/.test(h)
      ) {
        router.replace(`/goods${h}`);
      }
    };
    checkHashRedirect();
    window.addEventListener("hashchange", checkHashRedirect);
    return () => window.removeEventListener("hashchange", checkHashRedirect);
  }, [pathname, router]);

  const activeTxCount = transactions.filter(
    (t) =>
      t.status === "等待賣家確認" ||
      t.status === "已確認預約" ||
      t.status === "等待面交"
  ).length;

  return (
    <>
      <header
        className="sticky top-0 z-40"
        style={{ background: "var(--bg)" }}
      >
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-2 px-3 py-3 sm:px-6">
          {/* ── Logo ── */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            {/* 藍色圓形 RE: 標誌 */}
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white font-display font-bold text-sm shadow-sm transition-transform group-hover:scale-105"
              style={{ background: "var(--primary)", fontFamily: "var(--font-display)" }}
            >
              RE:
            </div>
            <div className="shrink-0">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="text-base font-extrabold tracking-tight sm:text-lg"
                  style={{ color: "var(--primary)", fontFamily: "var(--font-display)" }}
                >
                  RE:BOOK
                </span>
                <span
                  className="hidden text-base font-semibold sm:inline"
                  style={{ color: "var(--text-main)" }}
                >
                  ｜書適圈
                </span>
              </div>
              <p className="text-[11px] whitespace-nowrap" style={{ color: "var(--text-sub)" }}>
                中原大學校園二手書平台
              </p>
            </div>
          </Link>

          {/* ── Desktop nav ── */}
          <nav aria-label="主導覽列" className="hidden items-center gap-0.5 xl:gap-1 md:flex overflow-x-auto no-scrollbar py-0.5">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.matchPath === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.matchPath);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="relative flex shrink-0 items-center gap-1 xl:gap-1.5 rounded-full px-2 py-1 xl:px-3.5 xl:py-1.5 text-xs xl:text-sm font-medium whitespace-nowrap transition-all duration-150"
                  style={
                    active
                      ? {
                          background: "var(--primary-light)",
                          color: "var(--primary)",
                          fontWeight: 700,
                        }
                      : { color: "var(--text-sub)" }
                  }
                  onMouseEnter={(e) => {
                    if (!active) {
                      (e.currentTarget as HTMLAnchorElement).style.color = "var(--primary)";
                      (e.currentTarget as HTMLAnchorElement).style.background = "var(--primary-light)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!active) {
                      (e.currentTarget as HTMLAnchorElement).style.color = "var(--text-sub)";
                      (e.currentTarget as HTMLAnchorElement).style.background = "transparent";
                    }
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                  {item.href === "/transactions" && activeTxCount > 0 && (
                    <span
                      className="ml-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-bold"
                      style={
                        active
                          ? { background: "var(--amber)", color: "var(--amber-text)" }
                          : { background: "var(--primary)", color: "#fff" }
                      }
                    >
                      {activeTxCount}
                    </span>
                  )}
                  {item.href === "/profile" && unreadTotal > 0 && (
                    <span
                      className="ml-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                      style={{ background: "var(--coral)" }}
                      title={`${unreadTotal} 則未讀聊聊`}
                    >
                      {unreadTotal}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* ── Right actions ── */}
          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            {/* 捐書區（暖珊瑚） */}
            <Link
              href="/donate"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 lg:px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-all sm:text-sm"
              style={
                pathname.startsWith("/donate")
                  ? { background: "#d96b52", color: "#fff", borderColor: "#d96b52" }
                  : { background: "#fff1ed", color: "#c24d34", borderColor: "#f7c7bc" }
              }
            >
              <Gift className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="whitespace-nowrap sm:hidden">捐書</span>
              <span className="hidden whitespace-nowrap sm:inline">捐書區</span>
            </Link>
            {/* 永續（綠色） */}
            <Link
              href="/sustainability"
              className="hidden items-center gap-1.5 rounded-full border px-2.5 lg:px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-all sm:inline-flex sm:text-sm"
              style={
                pathname.startsWith("/sustainability")
                  ? { background: "#2e9d62", color: "#fff", borderColor: "#2e9d62" }
                  : { background: "#e1f5ea", color: "#2e7d52", borderColor: "#b6dfc8" }
              }
            >
              <Leaf className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="whitespace-nowrap">永續</span>
            </Link>
            {/* 註冊／登入 */}
            <Link
              href="/register"
              className="flex items-center gap-1.5 rounded-full border px-2.5 lg:px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-all sm:text-sm"
              style={
                pathname.startsWith("/register")
                  ? { background: "var(--primary)", color: "#fff", borderColor: "var(--primary)" }
                  : {
                      background: "var(--primary-light)",
                      color: "var(--primary)",
                      borderColor: "transparent",
                    }
              }
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="whitespace-nowrap">註冊／登入</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Mobile Bottom Nav ── */}
      <nav
        aria-label="手機版導覽列"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-7 px-1 py-1.5 backdrop-blur-md md:hidden"
        style={{
          background: "rgba(251,250,246,0.96)",
          borderTop: "1px solid var(--border)",
        }}
      >
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.matchPath === "/"
              ? pathname === "/"
              : pathname.startsWith(item.matchPath);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition-colors"
              style={{ color: active ? "var(--primary)" : "var(--text-sub)" }}
            >
              <div
                className="flex h-7 w-10 items-center justify-center rounded-full"
                style={active ? { background: "var(--primary-light)" } : {}}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span>{item.shortLabel}</span>
              {item.href === "/transactions" && activeTxCount > 0 && (
                <span
                  className="absolute right-3 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
                  style={{ background: "var(--amber)", color: "var(--amber-text)" }}
                >
                  {activeTxCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* ── Toast 通知 ── */}
      {toasts.length > 0 && (
        <div className="fixed right-4 top-16 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:top-20">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm font-medium shadow-lg backdrop-blur-md"
              style={
                toast.tone === "success"
                  ? { background: "#fff", color: "#1a5c38", borderColor: "#b6dfc8" }
                  : toast.tone === "warning"
                    ? { background: "var(--tip-bg)", color: "var(--tip-text)", borderColor: "#d4b88a" }
                    : { background: "#fff", color: "var(--primary)", borderColor: "var(--primary-light)" }
              }
            >
              {toast.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2e9d62]" />
              ) : toast.tone === "warning" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--tip-text)" }} />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
              )}
              <span className="flex-1 leading-snug">{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-0.5 hover:bg-black/5"
                aria-label="關閉通知"
                style={{ color: "var(--text-sub)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
