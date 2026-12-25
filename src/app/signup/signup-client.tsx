"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { btn } from "@/components/site/ui";
import { translateAuthError } from "@/lib/auth/authErrors";
import { safeInternalPath } from "@/lib/safeRedirect";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup" | "forgot";
type Sent = { kind: "signup" | "forgot"; email: string };

const TITLE: Record<Mode, string> = {
  signin: "Đăng nhập",
  signup: "Tạo tài khoản",
  forgot: "Đặt lại mật khẩu",
};
const SUBMIT: Record<Mode, string> = {
  signin: "Đăng nhập",
  signup: "Tạo tài khoản",
  forgot: "Gửi email đặt lại mật khẩu",
};

const pageClass = "mx-auto max-w-[480px] px-5 py-12 text-ink sm:py-16";
const h1Class = "text-[32px] font-extrabold leading-tight tracking-tight";
const inputClass =
  "mt-2 block h-[52px] w-full rounded-xl border-2 border-line bg-white px-4 text-base font-medium focus:border-brand-navy focus:outline-none";
const linkClass = "py-1 font-semibold text-brand-green underline underline-offset-4 disabled:opacity-60";

export default function SignupClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirectedFrom = safeInternalPath(sp.get("redirectedFrom"));
  const authError = sp.get("auth_error");
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(authError ? translateAuthError(authError) : null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) router.replace(redirectedFrom);
    });
    return () => data.subscription?.unsubscribe?.();
  }, [supabase, router, redirectedFrom]);

  const callbackUrl = () =>
    `${window.location.origin}/auth/callback?redirectedFrom=${encodeURIComponent(redirectedFrom)}`;

  /** Chạy một lệnh đăng nhập, hiện lỗi nếu có. Trả về true khi thành công. */
  async function run(call: () => Promise<{ error: { message: string } | null }>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const result = await call();
      if (result.error) {
        setError(translateAuthError(result.error.message));
        return false;
      }
      return true;
    } catch (e) {
      setError(translateAuthError(e instanceof Error ? e.message : String(e)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const sendReset = (address: string) =>
    run(() => supabase.auth.resetPasswordForEmail(address, { redirectTo: `${callbackUrl()}&type=recovery` }));

  const signInWith = (provider: "google" | "facebook") =>
    run(() => supabase.auth.signInWithOAuth({ provider, options: { redirectTo: callbackUrl() } }));

  function changeMode(next: Mode) {
    setMode(next);
    setSent(null);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();

    if (mode === "signin") {
      await run(() => supabase.auth.signInWithPassword({ email: address, password }));
      return;
    }

    const ok =
      mode === "signup"
        ? await run(() =>
            supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: callbackUrl() } })
          )
        : await sendReset(address);
    if (ok) {
      setResent(false);
      setSent({ kind: mode, email: address });
    }
  }

  async function resend(target: Sent) {
    setResent(false);
    const ok =
      target.kind === "signup"
        ? await run(() =>
            supabase.auth.resend({
              type: "signup",
              email: target.email,
              options: { emailRedirectTo: callbackUrl() },
            })
          )
        : await sendReset(target.email);
    setResent(ok);
  }

  const errorBox = error && (
    <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800">
      {error}
    </p>
  );

  if (sent) {
    const address = <strong className="break-words">{sent.email}</strong>;
    return (
      <div className={pageClass}>
        <h1 className={h1Class}>Kiểm tra email của bạn</h1>
        <p className="mt-3 text-lg">
          {sent.kind === "signup" ? (
            <>Bấm vào liên kết trong thư gửi tới {address} để bắt đầu dùng tài khoản.</>
          ) : (
            <>Nếu có tài khoản, thư đặt lại mật khẩu sẽ được gửi tới {address}.</>
          )}
        </p>
        <div className="mt-7 rounded-2xl bg-[#f4f6f3] p-5">
          <h2 className="font-bold">Không thấy thư?</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>Xem trong mục Spam, Thư rác hoặc Quảng cáo.</li>
            {sent.kind === "signup" && (
              <li>
                Email đã có tài khoản sẽ không nhận thêm thư xác nhận. Bạn hãy đăng nhập hoặc đặt lại mật khẩu.
              </li>
            )}
          </ul>
        </div>
        {errorBox}
        {resent && (
          <p role="status" className="mt-5 font-semibold text-brand-green">
            Đã yêu cầu gửi lại. Bạn chờ vài phút rồi kiểm tra nhé.
          </p>
        )}
        <div className="mt-7 flex flex-col gap-3">
          <button type="button" className={`${btn.green} w-full`} onClick={() => changeMode("signin")}>
            Đăng nhập
          </button>
          <button
            type="button"
            className={`${btn.outline} w-full disabled:opacity-60`}
            disabled={busy}
            onClick={() => resend(sent)}
          >
            {busy ? "Đang gửi..." : "Gửi lại email"}
          </button>
          {sent.kind === "signup" && (
            <button type="button" className={linkClass} onClick={() => changeMode("forgot")}>
              Đặt lại mật khẩu
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={pageClass}>
      <h1 className={h1Class}>{TITLE[mode]}</h1>
      {errorBox}

      {mode !== "forgot" && (
        <>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              className={`${btn.outline} flex-1 disabled:opacity-60`}
              disabled={busy}
              onClick={() => signInWith("google")}
            >
              Tiếp tục với Google
            </button>
            <button
              type="button"
              className={`${btn.outline} flex-1 disabled:opacity-60`}
              disabled={busy}
              onClick={() => signInWith("facebook")}
            >
              Tiếp tục với Facebook
            </button>
          </div>
          <p className="mt-6 text-muted">Hoặc dùng email</p>
        </>
      )}

      <form className="mt-4 space-y-5" onSubmit={submit}>
        <label className="block font-bold">
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        {mode !== "forgot" && (
          <label className="block font-bold">
            Mật khẩu
            <input
              type="password"
              name="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <button type="submit" className={`${btn.green} w-full disabled:opacity-60`} disabled={busy}>
          {busy ? "Đang xử lý..." : SUBMIT[mode]}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-2">
        {mode === "signin" ? (
          <>
            <button type="button" className={linkClass} disabled={busy} onClick={() => changeMode("signup")}>
              Chưa có tài khoản? Đăng ký
            </button>
            <button type="button" className={linkClass} disabled={busy} onClick={() => changeMode("forgot")}>
              Quên mật khẩu
            </button>
          </>
        ) : (
          <button type="button" className={linkClass} disabled={busy} onClick={() => changeMode("signin")}>
            Đã có tài khoản? Đăng nhập
          </button>
        )}
      </div>
    </div>
  );
}
