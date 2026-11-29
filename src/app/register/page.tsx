"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  IdCard,
  MailCheck,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useRebook } from "@/context/RebookContext";

type AuthTab = "register" | "login";
type VerifyMethod = "email" | "student_id" | null;

export default function RegisterPage() {
  const router = useRouter();
  const { updateProfile, pushToast } = useRebook();

  const [tab, setTab] = useState<AuthTab>("register");

  // Register form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Student verification state
  const [verifyMethod, setVerifyMethod] = useState<VerifyMethod>(null);
  const [cycuEmail, setCycuEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [idFileName, setIdFileName] = useState<string | null>(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSendDemoCode = () => {
    const clean = cycuEmail.trim().toLowerCase();
    if (!clean.includes("@")) {
      setErrorMsg("請輸入有效的電子郵件格式（例如 s11012345@cycu.edu.tw）。");
      return;
    }
    setErrorMsg(null);
    setCodeSent(true);
    pushToast("已發送示範驗證碼 202688 至您的信箱（示範模式）", "info");
  };

  const handleConfirmEmailCode = () => {
    if (verifyCode.trim() === "202688" || verifyCode.trim().length >= 4) {
      setVerified(true);
      setErrorMsg(null);
      pushToast("中原大學學生信箱驗證完成！（示範模式）", "success");
    } else {
      setErrorMsg("請輸入示範驗證碼 202688 完成驗證。");
    }
  };

  const handleStudentIdUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIdFileName(file.name);
    setIdPreviewUrl(URL.createObjectURL(file));
    setVerifyMethod("student_id");
    setVerified(true);
    setErrorMsg(null);
    pushToast(`已上傳學生證「${file.name}」並完成示範身分驗證！`, "success");
  };

  const isRegisterReady =
    name.trim().length > 0 &&
    email.trim().length > 0 &&
    password.length >= 6 &&
    password === confirmPassword &&
    verified;

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setErrorMsg("請填寫姓名與電子郵件。");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("密碼長度請至少設定 6 碼。");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("兩次輸入的密碼不一致，請重新確認。");
      return;
    }
    if (!verified) {
      setErrorMsg("請先完成「學生身分驗證」（學生信箱或上傳學生證）。");
      return;
    }

    setErrorMsg(null);
    updateProfile({
      nickname: name.trim(),
    });
    pushToast(`歡迎加入 RE:BOOK｜書適圈，${name.trim()}！`, "success");
    router.push("/profile");
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg("請輸入電子郵件與密碼。");
      return;
    }
    setErrorMsg(null);
    pushToast("已登入示範帳號！（尚未串接真實 Supabase 驗證）", "success");
    router.push("/profile");
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#F7FBFC] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-md rounded-3xl border border-[#DCECEF] bg-white p-6 shadow-sm sm:p-8">
        {/* Brand Header (Matching Reference Image 3) */}
        <div className="text-center">
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            RE:BOOK
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            書適圈 | 中原大學二手書平台
          </p>
          <h2 className="mt-4 text-lg font-extrabold text-slate-900">
            {tab === "register" ? "建立你的帳號" : "登入你的帳號"}
          </h2>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}

        {tab === "register" ? (
          <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                姓名
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="請輸入姓名"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                電子郵件
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="請輸入電子郵件"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                密碼
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="請設定密碼（至少 6 碼）"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                確認密碼
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="請再次輸入密碼"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
              {confirmPassword && password !== confirmPassword && (
                <p className="mt-1 pl-3 text-[11px] font-semibold text-rose-600">
                  兩次密碼不一致
                </p>
              )}
            </div>

            {/* Student Verification Box */}
            <div className="mt-2 rounded-2xl bg-slate-100/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  學生身分驗證
                </h3>
                {verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    已驗證（示範）
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                請使用中原大學學生信箱驗證，或選擇學生證上傳驗證。
              </p>

              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setVerifyMethod("email");
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                    verifyMethod === "email"
                      ? "border-[#2B7FA3] bg-[#E8F5F8] text-[#2B7FA3]"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <MailCheck className="h-4 w-4" />
                  使用學生信箱驗證
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                    verifyMethod === "student_id"
                      ? "border-[#2B7FA3] bg-[#E8F5F8] text-[#2B7FA3]"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <IdCard className="h-4 w-4" />
                  上傳學生證
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleStudentIdUpload}
                  className="hidden"
                />
              </div>

              {/* Email Verification Sub-panel */}
              {verifyMethod === "email" && !verified && (
                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      value={cycuEmail}
                      onChange={(e) => setCycuEmail(e.target.value)}
                      placeholder="s11012345@cycu.edu.tw"
                      className="min-w-0 flex-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-[#2B7FA3]"
                    />
                    <button
                      type="button"
                      onClick={handleSendDemoCode}
                      className="shrink-0 rounded-full bg-[#2B7FA3] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#47A1BE]"
                    >
                      寄送驗證碼
                    </button>
                  </div>
                  {codeSent && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="輸入示範驗證碼 202688"
                        className="min-w-0 flex-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-[#2B7FA3]"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmEmailCode}
                        className="shrink-0 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        確認驗證
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Student ID Preview */}
              {verifyMethod === "student_id" && idFileName && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-2.5 text-xs">
                  {idPreviewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={idPreviewUrl}
                      alt="學生證預覽"
                      className="h-10 w-14 rounded-lg object-cover border border-slate-200"
                    />
                  ) : (
                    <Upload className="h-5 w-5 text-emerald-600" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-slate-800">
                      {idFileName}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      已完成中原大學學生證示範驗證
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              className={`w-full rounded-full py-3 text-sm font-bold transition ${
                isRegisterReady
                  ? "bg-[#2B7FA3] text-white shadow-sm hover:bg-[#47A1BE]"
                  : "bg-slate-200 text-slate-500 hover:bg-slate-300"
              }`}
            >
              註冊
            </button>

            <p className="pt-1 text-center text-xs text-slate-500">
              已有帳號？{" "}
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setErrorMsg(null);
                }}
                className="font-bold text-[#2B7FA3] hover:underline"
              >
                登入
              </button>
            </p>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                電子郵件
              </label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="請輸入註冊電子郵件"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                密碼
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="請輸入密碼"
                className="w-full rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#2B7FA3]"
              />
            </div>

            <div className="flex items-center gap-2 rounded-2xl bg-slate-100 p-3 text-xs text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#2B7FA3]" />
              <span>目前為前端示範帳號系統，尚未串接 Supabase Auth。</span>
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#2B7FA3] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#47A1BE]"
            >
              登入
            </button>

            <p className="pt-1 text-center text-xs text-slate-500">
              還沒有帳號？{" "}
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setErrorMsg(null);
                }}
                className="font-bold text-[#2B7FA3] hover:underline"
              >
                建立你的帳號
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
