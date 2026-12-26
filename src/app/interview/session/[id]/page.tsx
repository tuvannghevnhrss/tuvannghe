"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { isLocalInterviewSessionId } from "@/app/api/interview/_lib/data";
import FocusBar from "@/components/interview/FocusBar";
import { IdeaPanel, link, ListenButton, MicIcon, RecordingView, ReviewView, SelfCheckView, TypingView, type Attempt } from "@/components/interview/Practice";
import { btn, Wrap } from "@/components/site/ui";
import { GUIDES } from "@/lib/interview/guides";
import { REVIEWS_PER_SESSION } from "@/lib/interview/limits";
import { toAnswerReview } from "@/lib/interview/review";
import { readSession, saveLocalInterviewResult, saveSession, type StoredSession } from "@/lib/interview/storage";
import type { InterviewAnswerReview } from "@/lib/interview/types";
import { TRIAL_REVIEWS } from "@/lib/interview/trial";
import { useRecorder, type Recording } from "@/lib/interview/useRecorder";

type View = "ready" | "typing" | "working" | "review" | "failed" | "login" | "trial_used";
/** Câu trả lời đã có nhưng chưa được góp ý */
type Pending = { text: string } | (Recording & { takeId?: string });

const LOAD_ERRORS: Record<string, { title: string; text: string }> = {
  AUTH_REQUIRED: { title: "Đăng nhập để mở buổi luyện này", text: "Buổi luyện được lưu trong tài khoản của bạn." },
  SESSION_NOT_FOUND: { title: "Không tìm thấy buổi luyện", text: "Buổi luyện thử chỉ mở lại được trên trình duyệt đã dùng để luyện." },
};
const OTHER_ERROR = { title: "Chưa mở được buổi luyện", text: "Bạn kiểm tra mạng rồi tải lại trang nhé." };

const NOTICES: Record<string, string> = {
  NO_MIC: "Trang chưa dùng được micro. Bạn cho phép micro trong trình duyệt, hoặc gõ câu trả lời.",
  REVIEW_LIMIT: `Buổi này đã góp ý đủ ${REVIEWS_PER_SESSION} lần. Bạn xem kết quả rồi mở buổi mới để luyện tiếp nhé.`,
  NO_SPEECH: "Chưa nghe rõ câu trả lời. Bạn thử nói gần micro hơn, hoặc gõ câu trả lời.",
};

/** ?cau=2,4 chỉ luyện lại các câu đó. */
function pickQueue(param: string | null, total: number): number[] {
  const all = Array.from({ length: total }, (_, index) => index);
  const chosen = all.filter((index) => (param ?? "").split(",").includes(String(index + 1)));
  return chosen.length ? chosen : all;
}

export default function InterviewSessionPage() {
  return (
    <Suspense>
      <PracticeSession />
    </Suspense>
  );
}

function PracticeSession() {
  const { id } = useParams<{ id: string }>();
  const only = useSearchParams().get("cau");
  const router = useRouter();
  const isTrial = isLocalInterviewSessionId(id);

  const [session, setSession] = useState<StoredSession | null>(null);
  const [loadError, setLoadError] = useState("");
  const [queue, setQueue] = useState<number[]>([]);
  const [position, setPosition] = useState(0);
  const [attempts, setAttempts] = useState<Record<number, Attempt[]>>({});
  const [view, setView] = useState<View>("ready");
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [finishing, setFinishing] = useState(false);
  /** Lượt góp ý thử còn lại; "guest": chưa đăng nhập; null: chưa biết */
  const [trial, setTrial] = useState<number | "guest" | null>(null);
  /** Bản ghi của câu không gửi được vì chưa đăng nhập hoặc hết lượt thử */
  const [unsent, setUnsent] = useState<string | null>(null);
  const pending = useRef<Record<number, Pending>>({});
  const attemptsRef = useRef(attempts);
  const warned = useRef(false);

  const index = queue[position] ?? 0;
  const question = session?.questions[index];
  const guide = GUIDES[question?.kind ?? "general"];
  const isLast = position === queue.length - 1;

  /* ---------- Mở buổi luyện ---------- */
  useEffect(() => {
    let alive = true;
    const load = async () => {
      let opened = readSession(id);
      if (!opened) {
        const res = await fetch(`/api/interview/session/${id}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error);
        opened = json as StoredSession;
      }
      const saved: Record<number, Attempt[]> = {};
      if (isTrial) {
        for (const [key, reviews] of Object.entries(opened.attempts ?? {})) saved[Number(key)] = reviews.map((review) => ({ review }));
      } else {
        const res = await fetch(`/api/interview/session/${id}/takes`);
        const json = await res.json();
        if (!res.ok) throw new Error(res.status === 401 ? "AUTH_REQUIRED" : json?.error);
        for (const [key, answer] of Object.entries(json.answers as Record<string, { review: InterviewAnswerReview; audio_url: string | null }>))
          saved[Number(key)] = [{ review: answer.review, audioUrl: answer.audio_url }];
      }
      if (!alive) return;
      const order = pickQueue(only, opened.questions.length);
      // Mở lại buổi đang dở thì vào câu chưa trả lời đầu tiên
      const firstOpen = only ? 0 : Math.max(0, order.findIndex((item) => !saved[item]));
      attemptsRef.current = saved;
      setAttempts(saved);
      setQueue(order);
      if (opened.draft && order.includes(opened.draft.index)) {
        setDraft(opened.draft.text);
        setPosition(order.indexOf(opened.draft.index));
        setView("typing");
        setSession(opened);
        return;
      }
      setPosition(firstOpen);
      setView(!only && saved[order[firstOpen]] ? "review" : "ready");
      setSession(opened);
    };
    load().catch((error) => {
      console.error("load practice session failed", error);
      if (alive) setLoadError(error instanceof Error && error.message ? error.message : "FAILED");
    });
    return () => {
      alive = false;
    };
  }, [id, isTrial, only]);

  useEffect(() => {
    if (!isTrial) return;
    fetch("/api/interview/access", { cache: "no-store" })
      .then(async (res) => setTrial(res.status === 401 ? "guest" : ((await res.json()).trialLeft ?? null)))
      .catch((error) => console.warn("trial count unavailable", error));
  }, [isTrial]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [position, view]);

  /* ---------- Gửi câu trả lời ---------- */
  const requestReview = async (at: number, answer: Pending): Promise<InterviewAnswerReview> => {
    if (!session) throw new Error("NO_SESSION");
    const form = new FormData();
    form.append("answer_index", String(at));
    if ("text" in answer) {
      form.append("answer_text", answer.text);
    } else if (isTrial) {
      form.append("audio", answer.blob, answer.blob.type.includes("mp4") ? "answer.mp4" : "answer.webm");
      form.append("seconds", String(answer.seconds));
    } else {
      // Lưu bản ghi trước; thử lại thì không phải gửi tệp lần nữa
      if (!answer.takeId) {
        const upload = new FormData();
        upload.append("audio", answer.blob, "take");
        upload.append("answer_index", String(at));
        upload.append("duration_seconds", String(answer.seconds));
        const res = await fetch(`/api/interview/session/${id}/takes`, { method: "POST", body: upload });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error);
        answer.takeId = json.take_id;
      }
      form.append("take_id", answer.takeId ?? "");
    }
    if (isTrial) {
      form.append("question", session.questions[at].content);
      form.append("kind", session.questions[at].kind);
      form.append("role", session.role);
      form.append("level", session.level);
    }
    const res = await fetch(`/api/interview/session/${id}/answers`, { method: "POST", body: form });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error);
    if (typeof json.trial_left === "number") setTrial(json.trial_left);
    return json.review;
  };

  const addAttempt = (at: number, attempt: Attempt) => {
    const next = { ...attemptsRef.current, [at]: [...(attemptsRef.current[at] ?? []), attempt] };
    attemptsRef.current = next;
    setAttempts(next);
    delete pending.current[at];
    if (isTrial && session) {
      const reviews = Object.fromEntries(Object.entries(next).map(([key, list]) => [key, list.map((item) => item.review)]));
      saveSession(id, { ...session, draft: undefined, attempts: reviews });
    }
  };

  const send = async (answer: Pending) => {
    const at = index;
    pending.current[at] = answer;
    setNotice("");
    setView("working");
    try {
      const review = await requestReview(at, answer);
      addAttempt(at, { review, audioUrl: "url" in answer ? answer.url : null });
      setDraft("");
      setView("review");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "QUOTA_EXCEEDED") return router.push("/pricing?reason=quota");
      if (code === "NO_SPEECH" || code === "REVIEW_LIMIT") {
        delete pending.current[at];
        setNotice(code);
        setView("text" in answer ? "typing" : "ready");
        return;
      }
      if (code === "AUTH_REQUIRED" || code === "TRIAL_USED") {
        delete pending.current[at];
        setUnsent("url" in answer ? answer.url : null);
        if (session && "text" in answer) saveSession(id, { ...(readSession(id) ?? session), draft: { index: at, text: answer.text } });
        setView(code === "AUTH_REQUIRED" ? "login" : "trial_used");
        return;
      }
      console.error("answer review failed", error);
      setView("failed");
    }
  };

  const recorder = useRecorder((recording) => void send(recording));

  const record = async () => {
    setNotice("");
    setView("ready");
    if (!(await recorder.start())) setNotice("NO_MIC");
  };

  /* ---------- Chuyển câu và kết thúc ---------- */
  const finish = async () => {
    if (!session || finishing) return;
    recorder.cancel();
    setFinishing(true);
    // Những câu lúc nãy AI lỗi: thử thêm một lần trước khi tổng kết
    for (const [key, answer] of Object.entries(pending.current)) {
      try {
        addAttempt(Number(key), { review: await requestReview(Number(key), answer) });
      } catch (error) {
        console.error("late review failed", error);
      }
    }
    const left = Object.keys(pending.current).length;
    if (left && !warned.current) {
      warned.current = true;
      setNotice(`Còn ${left} câu chưa góp ý được vì hệ thống đang lỗi. Bạn thử lại sau ít phút, hoặc bấm lần nữa để kết thúc.`);
      setFinishing(false);
      return;
    }
    if (!Object.keys(attemptsRef.current).length) return router.push("/interview");
    try {
      if (isTrial) {
        const resultId = `${id}-${Date.now()}`;
        saveLocalInterviewResult({
          id: resultId,
          sessionId: id,
          moduleId: "module-1",
          role: session.role,
          level: session.level,
          createdAt: new Date().toISOString(),
          answers: session.questions.map((item, at) => attemptsRef.current[at]?.at(-1)?.review ?? toAnswerReview(item.content, "")),
        });
        return router.push(`/interview/results/${resultId}`);
      }
      const res = await fetch(`/api/interview/session/${id}/complete`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      router.push(`/interview/results/${json.result_id}`);
    } catch (error) {
      console.error("finish failed", error);
      setNotice("Chưa tổng kết được buổi luyện. Bạn thử lại sau ít phút nhé.");
      setFinishing(false);
    }
  };

  const goNext = () => {
    if (isLast) return void finish();
    recorder.cancel();
    setNotice("");
    setDraft("");
    setView(!only && attempts[queue[position + 1]] ? "review" : "ready");
    setPosition(position + 1);
  };

  /* ---------- Hiển thị ---------- */
  if (loadError) {
    const { title, text } = LOAD_ERRORS[loadError] ?? OTHER_ERROR;
    return (
      <Wrap className="py-16">
        <h1 className="text-[28px] font-extrabold sm:text-[40px]">{title}</h1>
        <p className="mb-7 mt-3 text-lg text-muted">{text}</p>
        {loadError === "AUTH_REQUIRED" ? (
          <Link href={`/signup?redirectedFrom=${encodeURIComponent(`/interview/session/${id}`)}`} className={btn.navy}>
            Đăng nhập
          </Link>
        ) : (
          <Link href="/interview" className={btn.navy}>
            Mở buổi luyện mới
          </Link>
        )}
      </Wrap>
    );
  }
  if (!session || !question)
    return (
      <Wrap className="py-16">
        <p role="status" className="text-lg text-muted">
          Đang mở buổi luyện...
        </p>
      </Wrap>
    );

  const loginHref = `/signup?redirectedFrom=${encodeURIComponent(`/interview/session/${id}${only ? `?cau=${only}` : ""}`)}`;
  const nextLabel = isLast ? (Object.keys(attempts).length ? "Xem kết quả buổi luyện" : "Kết thúc buổi luyện") : `Sang câu ${position + 2}`;
  const shownNotice = NOTICES[notice] ?? notice;

  return (
    <>
      <FocusBar step={position + 1} total={queue.length} done={queue.map((item) => Boolean(attempts[item]))}>
        <button type="button" onClick={finish} disabled={finishing} className={`${link} whitespace-nowrap text-[15px] sm:text-base`}>
          Kết thúc sớm
        </button>
      </FocusBar>
      <Wrap className="py-8 sm:py-12">
        {session.jobNotice && position === 0 && view === "ready" && !recorder.recording && (
          <p className="mb-6 rounded-xl bg-[#fff4cf] px-5 py-3.5">{session.jobNotice === "package" ? "Soạn câu hỏi theo tin tuyển dụng có trong gói. " : "Chưa soạn được câu hỏi theo tin tuyển dụng. "}
            Buổi này dùng bộ câu theo ngành và cấp bậc bạn chọn.</p>
        )}
        {shownNotice && (
          <p role="alert" className="mb-6 rounded-xl bg-[#fff4cf] px-5 py-3.5 font-semibold">
            {shownNotice}
          </p>
        )}

        {view === "working" && (
          <div role="status" className="py-10">
            <h1 className="text-[28px] font-extrabold sm:text-[40px]">Đang xem câu trả lời của bạn</h1>
            <p className="mt-3 text-lg text-muted">Thường mất khoảng 10 đến 20 giây.</p>
            <div className="mt-7 h-2 max-w-md animate-pulse rounded-full bg-brand-navy" aria-hidden />
          </div>
        )}

        {view === "review" && attempts[index] && (
          <ReviewView attempts={attempts[index]} guide={guide} nextLabel={nextLabel} busy={finishing} onRetry={record} onNext={goNext} />
        )}

        {view === "failed" && (
          <SelfCheckView
            title="Chưa góp ý được câu này"
            text="Hệ thống đang gặp lỗi, không phải do bạn. Câu trả lời vẫn còn ở trang này, và bạn không bị trừ lượt."
            audioUrl={(pending.current[index] as Recording | undefined)?.url}
            guide={guide}
          >
            <button type="button" onClick={() => void send(pending.current[index])} className={btn.navy}>
              Thử lại
            </button>
            <button type="button" onClick={goNext} disabled={finishing} className={btn.outline}>
              {isLast ? nextLabel : `${nextLabel}, góp ý sau`}
            </button>
          </SelfCheckView>
        )}

        {view === "login" && (
          <SelfCheckView
            title="Đăng nhập để AI góp ý câu này"
            text={`Mỗi tài khoản được góp ý thử ${TRIAL_REVIEWS} câu. ${unsent ? "Bản ghi này không giữ lại được khi chuyển trang, nên sau khi đăng nhập bạn nói lại câu này nhé." : "Câu bạn vừa gõ được giữ lại."}`}
            audioUrl={unsent ?? undefined}
            guide={guide}
          >
            <Link href={loginHref} className={btn.navy}>
              Đăng nhập
            </Link>
            <button type="button" onClick={goNext} disabled={finishing} className={btn.outline}>
              {nextLabel}
            </button>
          </SelfCheckView>
        )}

        {view === "trial_used" && (
          <SelfCheckView
            title={`Bạn đã dùng hết ${TRIAL_REVIEWS} lượt góp ý thử`}
            text="Bạn vẫn luyện tiếp và tự kiểm tra được. Nếu đã có gói, hãy mở buổi luyện mới để dùng lượt trong gói."
            audioUrl={unsent ?? undefined}
            guide={guide}
          >
            <Link href="/pricing?nhu-cau=phong-van" className={btn.navy}>
              Xem các gói
            </Link>
            <button type="button" onClick={goNext} disabled={finishing} className={btn.outline}>
              {nextLabel}
            </button>
          </SelfCheckView>
        )}

        {(view === "ready" || view === "typing") && (
          <div className="grid gap-8 lg:grid-cols-[1fr_440px] lg:gap-16">
            <div>
              <h1 className={`text-balance font-extrabold leading-tight tracking-tight ${recorder.recording ? "text-xl sm:text-2xl" : "text-[28px] sm:text-[42px]"}`}>{question.content}</h1>
              {recorder.recording ? (
                <RecordingView seconds={recorder.seconds} target={guide.target} onStop={recorder.stop} onRestart={record} />
              ) : view === "typing" ? (
                <TypingView value={draft} onChange={setDraft} onSend={() => void send({ text: draft })} onCancel={() => setView("ready")} />
              ) : (
                <>
                  <div className="mt-4">
                    <ListenButton text={question.content} />
                  </div>
                  <h2 className="mt-8 text-lg font-bold">Người phỏng vấn muốn biết</h2>
                  <p className="mt-1 max-w-[560px] text-lg">{guide.wants}</p>
                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <button type="button" onClick={record} className={btn.navy}>
                      <MicIcon />
                      Bắt đầu trả lời
                    </button>
                    <button type="button" onClick={() => setView("typing")} className={btn.outline}>
                      Gõ câu trả lời
                    </button>
                  </div>
                  <p className="mt-3.5 text-[15px] text-muted">
                    Nên nói từ {guide.target[0]} đến {guide.target[1]} giây.
                    {typeof trial === "number" && ` Bạn còn ${trial} lượt AI góp ý thử.`}
                  </p>
                  {trial === "guest" && (
                    <p className="mt-2 text-[15px] text-muted">
                      <Link href={loginHref} className={link}>
                        Đăng nhập
                      </Link>{" "}
                      để AI góp ý thử {TRIAL_REVIEWS} câu. Chưa đăng nhập, bạn vẫn ghi âm và tự kiểm tra được.
                    </p>
                  )}
                  <button type="button" onClick={goNext} disabled={finishing} className={`${link} mt-6 text-[15px]`}>
                    {isLast ? "Bỏ qua và kết thúc" : "Bỏ qua câu này"}
                  </button>
                </>
              )}
            </div>
            <IdeaPanel guide={guide} />
          </div>
        )}
      </Wrap>
    </>
  );
}
