"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PartIcon, PartList, Transcript } from "@/components/interview/Practice";
import { btn, Ticks, Wrap } from "@/components/site/ui";
import { commonMissing, hasReview, isReady } from "@/lib/interview/review";
import { readLocalInterviewResult } from "@/lib/interview/storage";
import type { InterviewAnswerReview, InterviewResultPayload } from "@/lib/interview/types";

type State = "loading" | "ready" | "not_found" | "auth_required" | "error";
const action = "font-semibold text-brand-navy underline underline-offset-4";

const MESSAGES: Record<Exclude<State, "ready">, { title: string; text: string }> = {
  loading: { title: "Đang mở kết quả...", text: "" },
  not_found: { title: "Không tìm thấy kết quả", text: "Kết quả luyện thử chỉ xem được trên trình duyệt đã dùng để luyện." },
  auth_required: { title: "Đăng nhập để xem kết quả", text: "Kết quả này được lưu trong tài khoản của bạn." },
  error: { title: "Chưa mở được kết quả", text: "Bạn thử lại sau ít phút nhé." },
};

function AnswerRow({ answer, retryHref }: { answer: InterviewAnswerReview; retryHref: string | null }) {
  const [open, setOpen] = useState(false);
  const reviewed = hasReview(answer);
  const ready = isReady(answer);
  const summary = answer.headline ?? (answer.transcript ? "Chưa có góp ý vì hệ thống gặp lỗi" : "Chưa có câu trả lời được góp ý");

  return (
    <li className="border-t border-line py-5">
      <div className="grid items-center gap-x-7 gap-y-2 md:grid-cols-[1fr_1.05fr_210px]">
        <div className="flex gap-3">
          <PartIcon ok={ready} />
          <b>{answer.question}</b>
        </div>
        <p className={reviewed ? "" : "text-muted"}>{summary}</p>
        <div className="flex gap-5 whitespace-nowrap md:justify-end">
          {answer.transcript && (
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={action}>
              {open ? "Thu gọn" : "Xem lại"}
            </button>
          )}
          {retryHref && !ready && (
            <Link href={retryHref} className={action}>
              Luyện câu này
            </Link>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-5 grid gap-7 lg:grid-cols-2">
          <div>
            <Transcript review={answer} />
            {answer.improvedAnswer && (
              <>
                <h3 className="mb-2 mt-5 font-bold">Thử nói phần này như sau</h3>
                <blockquote className="rounded-xl bg-brand-green-soft px-5 py-4">“{answer.improvedAnswer}”</blockquote>
              </>
            )}
          </div>
          {answer.parts.length > 0 ? <PartList parts={answer.parts} /> : answer.tips.length > 0 && <Ticks items={answer.tips} />}
        </div>
      )}
    </li>
  );
}

export default function InterviewResultPage() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<InterviewResultPayload | null>(null);
  const [isLocal, setIsLocal] = useState(false);
  const [state, setState] = useState<State>("loading");

  const load = useCallback(async () => {
    setState("loading");
    // Kết quả luyện thử và phỏng vấn như thật chỉ nằm trên trình duyệt này
    const local = readLocalInterviewResult(id);
    setIsLocal(Boolean(local));
    if (local) {
      setResult(local);
      return setState("ready");
    }
    if (id.startsWith("local-") || id.startsWith("rt-")) return setState("not_found");
    try {
      const res = await fetch(`/api/interview/results/${id}`, { cache: "no-store" });
      if (res.ok) {
        setResult(await res.json());
        return setState("ready");
      }
      setState(res.status === 401 ? "auth_required" : res.status === 404 ? "not_found" : "error");
    } catch (error) {
      console.error("load result failed", error);
      setState("error");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state !== "ready" || !result) {
    const { title, text } = MESSAGES[state === "ready" ? "error" : state];
    return (
      <Wrap className="py-16">
        <h1 className="text-[28px] font-extrabold sm:text-[40px]">{title}</h1>
        <p className="mb-7 mt-3 text-lg text-muted">{text}</p>
        {state === "error" && (
          <button type="button" onClick={load} className={btn.navy}>
            Thử lại
          </button>
        )}
        {state === "auth_required" && (
          <Link href={`/signup?redirectedFrom=${encodeURIComponent(`/interview/results/${id}`)}`} className={btn.navy}>
            Đăng nhập
          </Link>
        )}
        {state === "not_found" && (
          <Link href="/interview" className={btn.navy}>
            Mở buổi luyện mới
          </Link>
        )}
      </Wrap>
    );
  }

  const answers = result.answers ?? [];
  const reviewed = answers.filter(hasReview);
  const readyCount = answers.filter(isReady).length;
  const again = answers.map((answer, index) => ({ answer, index })).filter(({ answer }) => !isReady(answer));
  const missing = commonMissing(answers);
  const sessionHref = result.moduleId === "module-1" && result.sessionId ? `/interview/session/${result.sessionId}` : null;

  const title = !reviewed.length ? "Chưa có góp ý cho buổi này" : again.length ? `${readyCount} trong ${answers.length} câu đã sẵn sàng` : `Cả ${answers.length} câu đã sẵn sàng`;
  const lead = !reviewed.length
    ? "Hệ thống gặp lỗi khi góp ý. Lời bạn đã nói vẫn xem lại được bên dưới."
    : missing
      ? `${missing.count} câu cùng thiếu một điều: ${missing.title.toLowerCase()}.`
      : again.length
        ? "Luyện lại các câu còn thiếu ý trước khi phỏng vấn thật."
        : "Bạn có thể thử cả buổi để quen với câu hỏi nối tiếp.";

  const wholeInterview = (primary: boolean) => (
    <Link key="whole" href="/interview/module-2" className={primary ? btn.navy : btn.outline}>
      {result.moduleId === "module-1" ? "Phỏng vấn thử cả buổi" : "Phỏng vấn thử buổi nữa"}
    </Link>
  );

  return (
    <Wrap className="py-9 sm:py-14">
      <p className="text-muted">{[result.role, result.level].filter(Boolean).join(", ")}</p>
      <h1 className="mt-1.5 text-balance text-[29px] font-extrabold leading-tight tracking-tight sm:text-[44px]">{title}</h1>
      <p className="mt-3 max-w-[640px] text-lg text-muted">{lead}</p>

      <ul className="mt-8 border-b border-line">
        {answers.map((answer, index) => (
          <AnswerRow key={index} answer={answer} retryHref={sessionHref && `${sessionHref}?cau=${index + 1}`} />
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {sessionHref && again.length > 0 ? (
          <>
            <Link href={`${sessionHref}?cau=${again.map(({ index }) => index + 1).join(",")}`} className={btn.navy}>
              Luyện lại {again.length} câu này
            </Link>
            {wholeInterview(false)}
          </>
        ) : (
          <>
            {wholeInterview(true)}
            <Link href="/interview" className={btn.outline}>
              Luyện từng câu
            </Link>
          </>
        )}
      </div>

      {isLocal && (
        <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-2xl bg-brand-navy-soft p-5 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-xl font-bold sm:text-2xl">Kết quả này chỉ nằm trên trình duyệt này</h2>
            <p className="mt-1">
              {result.moduleId === "module-3" ? "Bạn đừng xóa dữ liệu trình duyệt nếu muốn xem lại." : "Khi có gói, các buổi luyện được lưu vào tài khoản để bạn xem lại trước ngày phỏng vấn."}
            </p>
          </div>
          {result.moduleId !== "module-3" && (
            <Link href="/pricing?nhu-cau=phong-van" className={`${btn.outline} shrink-0`}>
              Xem các gói
            </Link>
          )}
        </div>
      )}
    </Wrap>
  );
}
