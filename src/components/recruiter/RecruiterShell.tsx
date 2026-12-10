"use client";

/** Khung ứng dụng: mở kho dữ liệu của tài khoản, thanh bên và thanh trên. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { backupStatus } from "@/lib/recruiter/backup";
import { countUnbackedUp, welcomeKind } from "@/lib/recruiter/onboarding";
import { toIsoDate } from "@/lib/recruiter/dates";
import { createLocalStore } from "@/lib/recruiter/store/localStore";
import type { RecruiterStore } from "@/lib/recruiter/store/RecruiterStore";
import { RecruiterStoreProvider, useRecruiterData } from "@/lib/recruiter/store/useRecruiter";
import { cn } from "@/lib/utils";
import { AiConfigProvider } from "./AiConfigContext";
import { CandidateDrawerProvider } from "./CandidateDrawer";
import { CvQueueProvider } from "./cvQueue";
import { NamePrompt, WhoAmI } from "./CurrentUser";
import { FileLinkProvider, useFileLink } from "./FileLinkContext";
import SafariBanner from "./SafariBanner";
import WelcomeDialog from "./WelcomeDialog";
import { Button, ToastProvider } from "./ui";
import { useBackup } from "./useBackup";

const BASE = "/nhatuyendung/app";

const NAV = [
  { href: BASE, label: "Tổng quan" },
  { href: `${BASE}/vi-tri`, label: "Vị trí tuyển" },
  { href: `${BASE}/phan-tich-cv`, label: "Phân tích CV" },
  { href: `${BASE}/ung-vien`, label: "Ứng viên" },
  { href: `${BASE}/kho-ung-vien`, label: "Kho ứng viên" },
  { href: `${BASE}/lich-pv`, label: "Lịch PV" },
  { href: `${BASE}/tin-nhan`, label: "Tin nhắn" },
  { href: `${BASE}/bao-cao`, label: "Báo cáo" },
  { href: `${BASE}/cai-dat`, label: "Cài đặt & dữ liệu" },
  { href: `${BASE}/huong-dan`, label: "Hướng dẫn" },
];

/** Mở CSDL quá lâu (không phải do tab khác giữ kết nối) thì báo lỗi thay vì quay vô hạn. */
export const OPEN_TIMEOUT_MS = 10_000;

function Notice({ title, children, tone = "info" }: { title: string; children: ReactNode; tone?: "info" | "error" }) {
  return (
    <div role="alert" className={`mx-auto my-16 max-w-xl rounded-xl border px-5 py-6 text-center text-sm ${tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
      <p className="font-semibold">{title}</p>
      <p className="mt-2">{children}</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg border border-current bg-white px-4 py-2 font-medium">
        Tải lại
      </button>
    </div>
  );
}

export default function RecruiterShell({ userId, children, openTimeoutMs = OPEN_TIMEOUT_MS }: { userId: string; children: ReactNode; openTimeoutMs?: number }) {
  const [store, setStore] = useState<RecruiterStore | null>(null);
  const [failed, setFailed] = useState(false);
  // tab khác đang giữ kết nối bản cũ (đang chờ), hoặc tab khác đã có bản mới hơn (phải nhường)
  const [waitingOtherTab, setWaitingOtherTab] = useState(false);
  const [supersededBy, setSupersededBy] = useState(false);
  const [terminated, setTerminated] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let alive = true;
    let opened: RecruiterStore | null = null;
    const timer = setTimeout(() => alive && setSlow(true), openTimeoutMs);
    createLocalStore({
      userId,
      onBlocked: () => alive && setWaitingOtherTab(true),
      onTerminated: () => alive && setTerminated(true),
    })
      .then((s) => {
        clearTimeout(timer);
        if (!alive) return s.close();
        opened = s;
        setWaitingOtherTab(false);
        setSlow(false);
        s.onBlocking(() => setSupersededBy(true));
        setStore(s);
        // xin trình duyệt không tự xóa dữ liệu khi thiếu dung lượng
        void navigator.storage?.persist?.().catch(() => false);
      })
      .catch(() => {
        clearTimeout(timer);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      clearTimeout(timer);
      opened?.close();
      setStore(null);
    };
  }, [userId, openTimeoutMs]);

  if (supersededBy) {
    return (
      <Notice title="Đã có phiên bản mới của Nhà tuyển dụng ở tab khác">
        Hãy tải lại trang này để tiếp tục. Dữ liệu của bạn vẫn còn nguyên; phần chưa lưu vào file liên kết (nếu có) đã được lưu lần cuối.
      </Notice>
    );
  }
  if (terminated) {
    return (
      <Notice tone="error" title="Kết nối với dữ liệu trên trình duyệt đã bị đóng">
        Có thể trình duyệt đã dọn dữ liệu hoặc hết dung lượng. Hãy tải lại trang; nếu vẫn lỗi, kiểm tra dung lượng và quyền lưu trữ của trang.
      </Notice>
    );
  }

  if (failed) {
    return (
      <p className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-red-700">
        Trình duyệt không cho lưu dữ liệu (có thể đang ở chế độ ẩn danh hoặc đã chặn lưu trữ). Hãy mở bằng cửa sổ thường rồi thử lại.
      </p>
    );
  }
  if (!store && waitingOtherTab) {
    return (
      <p role="status" className="mx-auto my-16 max-w-xl rounded-xl border border-amber-300 bg-amber-50 px-5 py-6 text-center text-sm text-amber-900">
        Hãy đóng các tab Nhà tuyển dụng khác (hoặc tải lại chúng) để hoàn tất cập nhật. Trang này sẽ tự tiếp tục ngay sau đó.
      </p>
    );
  }
  if (!store && slow) {
    return (
      <Notice tone="error" title="Mở dữ liệu quá lâu">
        Trình duyệt chưa mở được dữ liệu sau {Math.round(openTimeoutMs / 1000)} giây. Hãy tải lại trang; nếu vẫn vậy, đóng các tab khác của trang này hoặc khởi động lại trình duyệt.
      </Notice>
    );
  }
  if (!store) return <p className="px-4 py-16 text-center text-sm text-slate-500">Đang mở dữ liệu…</p>;

  return (
    <RecruiterStoreProvider store={store}>
      <ToastProvider>
        <AiConfigProvider userId={userId}>
          <CvQueueProvider>
            <CandidateDrawerProvider>
              <FileLinkProvider userId={userId}>
                <Frame>{children}</Frame>
              </FileLinkProvider>
            </CandidateDrawerProvider>
          </CvQueueProvider>
        </AiConfigProvider>
      </ToastProvider>
    </RecruiterStoreProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, meta, error } = useRecruiterData();
  const { backup, busy } = useBackup();
  const fileLink = useFileLink();
  const [welcomed, setWelcomed] = useState(false);
  const changed = data && meta ? countUnbackedUp(data, meta) : 0;
  const status = meta ? backupStatus(meta, toIsoDate(new Date()), changed) : null;
  const welcome = data && meta && !welcomed ? welcomeKind(meta, data.settings) : null;

  return (
    // sm:pt-4 bù phần thanh đầu trang cao 80px trong khi layout gốc chỉ chừa 64px
    <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 pb-6 pt-3 sm:px-4 sm:pt-7 lg:flex-row print:p-0">
      <aside className="shrink-0 lg:w-48 print:hidden">
        <nav aria-label="Nhà tuyển dụng" className="flex gap-1 overflow-x-auto lg:sticky lg:top-24 lg:flex-col">
          {NAV.map((item) => {
            const active = item.href === BASE ? pathname === BASE : pathname.startsWith(item.href);
            const base = "whitespace-nowrap rounded-lg px-3 py-2 text-sm";
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(base, active ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700 hover:bg-slate-100")}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 print:hidden">
          <strong className="min-w-0 truncate text-slate-900">{data?.settings.companyName || "Công ty của bạn"}</strong>
          {data && <WhoAmI settings={data.settings} />}
          <span className="flex-1" />
          {status && (
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs",
                status.overdue ? "bg-amber-100 text-amber-900" : status.upToDate ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600",
              )}
            >
              {status.label}
            </span>
          )}
          <Button size="sm" onClick={backup} disabled={busy}>
            {busy ? "Đang tạo file…" : "Sao lưu Excel"}
          </Button>
        </div>

        <SafariBanner />

        {status?.overdue && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
            {status.reason === "count" ? `Có ${status.changed} hồ sơ mới hoặc đã sửa chưa sao lưu.` : "Đã hơn 7 ngày bạn chưa sao lưu."} Dữ liệu chỉ nằm trong trình duyệt của máy này, hãy bấm <b>Sao lưu Excel</b>.
          </div>
        )}
        {(fileLink.status === "needs-permission" || fileLink.status === "error") && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
            <span className="min-w-0 flex-1">
              {fileLink.error || `Chưa tự lưu vào file ${fileLink.fileName}: trình duyệt cần bạn cấp quyền lại.`}
            </span>
            <Button size="sm" onClick={fileLink.reconnect}>Lưu lại vào file</Button>
          </div>
        )}
        {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        {children}
      </div>
      {welcome === "full" && data && <WelcomeDialog settings={data.settings} onDone={() => setWelcomed(true)} />}
      {welcome === "name" && <NamePrompt onDone={() => setWelcomed(true)} />}
    </div>
  );
}
