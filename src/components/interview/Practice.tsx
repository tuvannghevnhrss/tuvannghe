"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MicrophoneIcon, StopIcon, VideoCameraIcon } from "@heroicons/react/24/solid";
import { btn } from "@/components/site/ui";
import { clock, inWords, lengthNote, type Guide } from "@/lib/interview/guides";
import { gainedParts, isReady } from "@/lib/interview/review";
import type { AnswerPart, InterviewAnswerReview } from "@/lib/interview/types";

export const link = "font-semibold text-brand-navy underline underline-offset-4";
const title = "text-balance text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]";
const TRACK_SECONDS = 120;

export const CameraIcon = () => <VideoCameraIcon className="mr-2.5 h-5 w-5" aria-hidden />;
export const MicIcon = () => <MicrophoneIcon className="mr-2.5 h-5 w-5" aria-hidden />;

export function IdeaPanel({ guide }: { guide: Guide }) {
  return (
    <aside className="self-start rounded-2xl bg-brand-navy-soft p-5 sm:p-7">
      <h2 className="text-xl font-bold sm:text-2xl">Nói theo {inWords(guide.ideas.length)} ý</h2>
      <ul className="mt-2 divide-y divide-[#c5cee6]">
        {guide.ideas.map((idea) => (
          <li key={idea.title} className="py-3.5 last:pb-0">
            <b className="block">{idea.title}</b>
            {idea.hint}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Đọc câu hỏi: ưu tiên giọng đã tạo sẵn, sau đó đến giọng tiếng Việt của thiết bị. */
export function ListenButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setState("idle");
    return () => {
      audio.current?.pause();
      audio.current = null;
      window.speechSynthesis?.cancel();
    };
  }, [text]);

  const speak = () => {
    const voice = window.speechSynthesis?.getVoices().find((item) => item.lang.toLowerCase().startsWith("vi"));
    if (!voice) return setState("none");
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice;
    words.lang = voice.lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(words);
    setState("idle");
  };

  const listen = async () => {
    setState("busy");
    try {
      const res = await fetch(`/api/interview/tts?voice=shimmer&text=${encodeURIComponent(text)}`);
      if (!res.ok) return speak();
      audio.current?.pause();
      audio.current = new Audio((await res.json()).url);
      await audio.current.play();
      setState("idle");
    } catch {
      speak();
    }
  };

  if (state === "none") return <p className="text-muted">Thiết bị này chưa đọc được câu hỏi.</p>;
  return (
    <button type="button" onClick={listen} disabled={state === "busy"} className={link}>
      Nghe câu hỏi
    </button>
  );
}

export function RecordingView({ seconds, target, filming = false, onStop, onRestart }: { seconds: number; target: Guide["target"]; filming?: boolean; onStop: () => void; onRestart: () => void }) {
  const at = (value: number) => `${Math.min(100, (100 * value) / TRACK_SECONDS)}%`;
  return (
    <div>
      {/* Khi quay, chữ này đã nằm trên hình của khách */}
      <p className={filming ? "sr-only" : "mt-8 font-bold text-red-700"} role="status">
        {filming ? "Đang quay" : "Đang ghi"}
      </p>
      <p className={`${filming ? "mt-7 " : ""}text-[80px] font-extrabold leading-none tracking-tighter tabular-nums sm:text-[108px]`} role="timer">
        {clock(seconds)}
      </p>
      <div className="relative mb-2 mt-7 h-4 overflow-hidden rounded-full bg-line" aria-hidden>
        <i className="absolute inset-y-0 bg-[#a9cfae]" style={{ left: at(target[0]), width: at(target[1] - target[0]) }} />
        <i className="absolute inset-y-0 left-0 rounded-full bg-brand-navy" style={{ width: at(seconds) }} />
      </div>
      <p className="text-[15px] text-muted">
        Nên dừng trong khoảng {clock(target[0])} đến {clock(target[1])}, phần màu xanh.
      </p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onStop} className={`${btn.navy} !bg-red-700 hover:!bg-red-800`}>
          <StopIcon className="mr-2.5 h-5 w-5" aria-hidden />
          Tôi nói xong
        </button>
        <button type="button" onClick={onRestart} className={btn.outline}>
          {filming ? "Ghi hình lại từ đầu" : "Ghi lại từ đầu"}
        </button>
      </div>
    </div>
  );
}

export function TypingView({ value, onChange, onSend, onCancel, submit = "Xem góp ý" }: { submit?: string; value: string; onChange: (value: string) => void; onSend: () => void; onCancel: () => void }) {
  return (
    <form
      className="mt-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <label className="block font-bold">
        Câu trả lời của bạn
        <textarea
          autoFocus
          rows={8}
          maxLength={4000}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Viết như khi bạn đang nói."
          className="mt-2 block w-full rounded-xl border-2 border-line p-4 text-base font-normal focus:border-brand-navy focus:outline-none"
        />
      </label>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button type="submit" disabled={!value.trim()} className={`${btn.navy} disabled:opacity-50`}>
          {submit}
        </button>
        <button type="button" onClick={onCancel} className={btn.outline}>
          Quay lại ghi âm
        </button>
      </div>
    </form>
  );
}

function PartIcon({ ok }: { ok: boolean }) {
  return ok ? (
    <svg viewBox="0 0 20 20" className="mt-1 h-5 w-5 shrink-0 text-brand-green" fill="none" role="img" aria-label="Đã có">
      <path d="M3 10.5l4.5 4.5L17 5.5" stroke="currentColor" strokeWidth="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" className="mt-1 h-5 w-5 shrink-0 text-[#9a6a00]" fill="none" role="img" aria-label="Còn thiếu">
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}
export { PartIcon };

export function PartList({ parts }: { parts: AnswerPart[] }) {
  return (
    <ul>
      {parts.map((part) => (
        <li key={part.title} className="flex gap-3 border-t border-line py-3">
          <PartIcon ok={part.ok} />
          <div>
            <b>{part.title}</b>
            {part.note && <p className="text-muted">{part.note}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Lời người dùng, tô đoạn nên sửa. */
export function Transcript({ review, good = false }: { review: InterviewAnswerReview; good?: boolean }) {
  const start = review.quote ? review.transcript.indexOf(review.quote) : -1;
  const end = start + (review.quote?.length ?? 0);
  return (
    <blockquote className={`whitespace-pre-line rounded-xl px-5 py-4 ${good ? "bg-brand-green-soft" : "bg-[#f1f3f1]"}`}>
      “
      {start < 0 ? (
        review.transcript
      ) : (
        <>
          {review.transcript.slice(0, start)}
          <mark className="rounded bg-brand-yellow px-1">{review.transcript.slice(start, end)}</mark>
          {review.transcript.slice(end)}
        </>
      )}
      ”
    </blockquote>
  );
}

function Rewrite({ text }: { text: string }) {
  return (
    <>
      <h2 className="mb-3 mt-7 text-xl font-bold">Thử nói phần này như sau</h2>
      <blockquote className="rounded-xl bg-brand-green-soft px-5 py-4">“{text}”</blockquote>
      {text.includes("[") && <p className="mt-2.5 text-[15px] text-muted">Điền chi tiết thật của bạn vào chỗ trong ngoặc.</p>}
    </>
  );
}

export type Attempt = { review: InterviewAnswerReview; audioUrl?: string | null };
type ReviewProps = { attempts: Attempt[]; guide: Guide; nextLabel: string; busy: boolean; onRetry: () => void; onNext: () => void };

/** Góp ý cho lần trả lời mới nhất; từ lần thứ hai trở đi thì so với lần ngay trước. */
export function ReviewView({ attempts, guide, nextLabel, busy, onRetry, onNext }: ReviewProps) {
  const latest = attempts[attempts.length - 1];
  const before = attempts[attempts.length - 2];
  const { review } = latest;
  const ready = isReady(review);

  const again = (
    <button key="again" type="button" onClick={onRetry} disabled={busy} className={ready ? btn.outline : btn.navy}>
      {!ready && <MicIcon />}
      {ready ? "Nói thêm lần nữa" : "Nói lại câu này"}
    </button>
  );
  const next = (
    <button key="next" type="button" onClick={onNext} disabled={busy} className={`${ready ? btn.navy : btn.outline} disabled:opacity-60`}>
      {busy ? "Đang tổng kết..." : nextLabel}
    </button>
  );
  const actions = <div className="mt-8 flex flex-col gap-3 sm:flex-row">{ready ? [next, again] : [again, next]}</div>;

  if (before) {
    const gained = gainedParts(before.review, review);
    return (
      <div>
        <h1 className={title}>{gained.length ? `Lần này đã có: ${gained.join(", ").toLowerCase()}` : review.headline}</h1>
        {gained.length > 0 && <p className="mt-3 max-w-[680px] text-lg text-muted">{review.headline}</p>}
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          {[before, latest].map((attempt, index) => {
            const { parts } = attempt.review;
            const has = parts.filter((part) => part.ok).length;
            return (
              <section key={index}>
                <h2 className="mb-3 text-xl font-bold">{index ? "Lần này" : "Lần trước"}</h2>
                {attempt.audioUrl && <audio controls src={attempt.audioUrl} className="mb-3.5 h-11 w-full" />}
                <Transcript review={attempt.review} good={index === 1 && ready} />
                <p className={`mt-3 ${has === parts.length ? "font-bold text-brand-green" : ""}`}>
                  {has === parts.length ? `Đủ ${parts.length} ý` : `Có ${has} trong ${parts.length} ý`}
                </p>
              </section>
            );
          })}
        </div>
        {review.improvedAnswer && <Rewrite text={review.improvedAnswer} />}
        {actions}
      </div>
    );
  }

  return (
    <div>
      <h1 className={title}>{review.headline}</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px] lg:gap-14">
        <div>
          <h2 className="mb-3 text-xl font-bold">{review.seconds ? "Bạn đã nói" : "Bạn đã viết"}</h2>
          {latest.audioUrl && <audio controls src={latest.audioUrl} className="mb-3.5 h-11 w-full" />}
          <Transcript review={review} />
          {review.improvedAnswer && <Rewrite text={review.improvedAnswer} />}
          {actions}
        </div>
        <div>
          <h2 className="mb-3 text-xl font-bold">Các ý của câu trả lời</h2>
          <PartList parts={review.parts} />
          {review.seconds && (
            <div className="border-t border-line py-3">
              <b>Độ dài: {clock(review.seconds)}</b>
              <p className="text-muted">{lengthNote(review.seconds, guide.target)}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Chưa có góp ý của AI: nghe lại và tự kiểm tra theo các ý nên có. */
export function SelfCheckView({ title: heading, text, audioUrl, guide, children }: { title: string; text: string; audioUrl?: string; guide: Guide; children: ReactNode }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_440px] lg:gap-16">
      <div>
        <h1 className={title}>{heading}</h1>
        <p className="mt-3 max-w-[600px] text-lg text-muted">{text}</p>
        {audioUrl && <audio controls src={audioUrl} className="mt-6 h-11 w-full max-w-[480px]" />}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">{children}</div>
      </div>
      <aside className="self-start rounded-2xl bg-brand-navy-soft p-5 sm:p-7">
        <h2 className="text-xl font-bold">Tự kiểm tra câu trả lời</h2>
        <ul className="mt-2 divide-y divide-[#c5cee6]">
          {guide.ideas.map((idea) => (
            <li key={idea.title}>
              <label className="flex cursor-pointer items-center gap-3 py-3.5">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-navy" />
                {idea.title}
              </label>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
