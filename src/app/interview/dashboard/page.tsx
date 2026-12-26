"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AccessInfo } from "@/app/api/interview/_lib/access";
import { btn, Wrap } from "@/components/site/ui";
import { MODULE_NAMES } from "@/lib/constants";
import { isReady } from "@/lib/interview/review";
import { listLocalInterviewResults } from "@/lib/interview/storage";
import type { InterviewResultPayload, ProgressPayload } from "@/lib/interview/types";

type State = "loading" | "ready" | "guest" | "error";
const link = "font-semibold text-brand-navy underline underline-offset-4";
const day = (value?: string) => (value ? new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }).replace("-", "/") : "");

type SessionLine = { id: string; href: string; action: string; date: string; text: string; at: string };

function savedLine(session: ProgressPayload["sessions"][number]): SessionLine {
  const resume = !session.done && session.moduleId === "module-1";
  const count = session.moduleId === "module-3" && !session.answered ? "" : `, ${session.answered} câu, ${session.ready} câu đủ ý`;
  return {
    id: session.id,
    href: resume ? `/interview/session/${session.id}` : `/interview/results/${session.id}`,
    action: resume ? "Làm tiếp" : "Xem",
    date: day(session.createdAt),
    text: `${MODULE_NAMES[session.moduleId]}${count}`,
    at: session.createdAt,
  };
}

function localLine(result: InterviewResultPayload): SessionLine {
  const answered = (result.answers ?? []).filter((answer) => answer.transcript);
  return {
    id: result.id,
    href: `/interview/results/${result.id}`,
    action: "Xem",
    date: day(result.createdAt),
    text: `${MODULE_NAMES[result.moduleId]}, ${answered.length} câu, ${answered.filter(isReady).length} câu đủ ý`,
    at: result.createdAt ?? "",
  };
}

function SessionList({ lines }: { lines: SessionLine[] }) {
  return (
    <ul>
      {lines.map((line) => (
        <li key={line.id} className="grid grid-cols-[60px_1fr_auto] gap-3 border-t border-line py-3.5">
          <span className="text-muted">{line.date}</span>
          {line.text}
          <Link href={line.href} className={link}>
            {line.action}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function remainingText(access: AccessInfo): string {
  const turns = (value: number | null) => (value === null ? "không giới hạn" : value);
  const { module1, module2, module3 } = access.remaining;
  return `Gói ${access.packageName} còn ${turns(module1)} buổi luyện từng câu, ${turns(module2)} buổi phỏng vấn thử và ${turns(module3)} buổi phỏng vấn như thật.`;
}

export default function InterviewProgressPage() {
  const [state, setState] = useState<State>("loading");
  const [progress, setProgress] = useState<ProgressPayload | null>(null);
  const [access, setAccess] = useState<AccessInfo | null>(null);
  const [local, setLocal] = useState<InterviewResultPayload[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    setLocal(listLocalInterviewResults());
    try {
      const [progressRes, accessRes] = await Promise.all([fetch("/api/interview/dashboard", { cache: "no-store" }), fetch("/api/interview/access", { cache: "no-store" })]);
      if (progressRes.status === 401) return setState("guest");
      if (!progressRes.ok) return setState("error");
      setProgress(await progressRes.json());
      if (accessRes.ok) setAccess(await accessRes.json());
      setState("ready");
    } catch (error) {
      console.error("load progress failed", error);
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const localLines = local.map(localLine);

  if (state !== "ready" || !progress) {
    const title = { loading: "Đang mở tiến độ...", guest: "Đăng nhập để xem tiến độ", error: "Chưa mở được tiến độ", ready: "" }[state];
    return (
      <Wrap className="py-10 sm:py-16">
        <h1 className="text-[29px] font-extrabold tracking-tight sm:text-[44px]">{title}</h1>
        {state === "guest" && (
          <>
            <p className="mb-7 mt-3 max-w-[640px] text-lg text-muted">Các buổi luyện trong gói được lưu ở tài khoản của bạn.</p>
            <Link href="/signup?redirectedFrom=/interview/dashboard" className={btn.navy}>
              Đăng nhập
            </Link>
          </>
        )}
        {state === "error" && (
          <button type="button" onClick={load} className={`${btn.navy} mt-6`}>
            Thử lại
          </button>
        )}
        {state !== "loading" && localLines.length > 0 && (
          <section className="mt-12 max-w-[640px]">
            <h2 className="mb-3 text-xl font-bold sm:text-2xl">Các buổi luyện thử trên trình duyệt này</h2>
            <SessionList lines={localLines} />
          </section>
        )}
      </Wrap>
    );
  }

  const { missing, questions, sessions } = progress;
  const lines = [...sessions.map(savedLine), ...localLines].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  const weak = sessions.find((session) => session.moduleId === "module-1" && session.weak.length > 0);
  const title = missing ? `Bạn hay thiếu ý: ${missing.title.toLowerCase()}` : questions.length ? "Tiến độ luyện phỏng vấn" : "Bắt đầu buổi luyện đầu tiên";
  const lead = missing
    ? `Điều này lặp lại ở ${missing.count} trong ${missing.total} câu gần đây.`
    : questions.length
      ? "Mỗi câu ghi lại lần luyện gần nhất của bạn."
      : "Luyện xong một buổi, bạn sẽ thấy câu nào đã ổn và câu nào cần luyện lại ở đây.";

  return (
    <Wrap className="py-9 sm:py-14">
      <h1 className="text-balance text-[29px] font-extrabold leading-tight tracking-tight sm:text-[44px]">{title}</h1>
      <p className="mt-3 max-w-[640px] text-lg text-muted">{lead}</p>
      <Link href={weak ? `/interview/session/${weak.id}?cau=${weak.weak.map((index) => index + 1).join(",")}` : "/interview"} className={`${btn.navy} mt-7`}>
        {weak ? `Luyện lại ${weak.weak.length} câu còn thiếu ý` : "Mở buổi luyện mới"}
      </Link>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_440px] lg:gap-16">
        {questions.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold sm:text-2xl">Các câu bạn đã luyện</h2>
            <ul>
              {questions.map((item) => (
                <li key={item.question} className="grid gap-x-5 gap-y-1 border-t border-line py-4 sm:grid-cols-[1fr_60px_170px]">
                  <b>{item.question}</b>
                  <span className="text-muted">{item.times} lần</span>
                  <span className={`font-semibold ${item.ready ? "text-brand-green" : "text-[#7a5400]"}`}>{item.ready ? "Đủ ý" : item.missing ? `Thiếu: ${item.missing.toLowerCase()}` : "Cần luyện lại"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          {lines.length > 0 && (
            <>
              <h2 className="mb-3 text-xl font-bold sm:text-2xl">Các buổi gần đây</h2>
              <SessionList lines={lines} />
            </>
          )}
          <p className="border-t border-line pt-4 text-muted">
            {access?.package ? (
              remainingText(access)
            ) : (
              <>
                Bạn chưa có gói luyện phỏng vấn.{" "}
                <Link href="/pricing?nhu-cau=phong-van" className={link}>
                  Xem các gói
                </Link>
              </>
            )}
          </p>
        </section>
      </div>
    </Wrap>
  );
}
