"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { btn } from "@/components/site/ui";
import type { HollandAnswers } from "@/lib/holland";
import { isHollandDone, readHollandAnswers, writeHollandAnswers } from "@/lib/hollandStorage";
import { QUESTIONS } from "../questions";

const SCALE = [
  { value: 0, label: "Rất không thích" },
  { value: 1, label: "Không thích" },
  { value: 2, label: "Bình thường" },
  { value: 3, label: "Thích" },
  { value: 4, label: "Rất thích" },
];

/** Dừng một nhịp để người dùng thấy lựa chọn của mình trước khi sang câu sau. */
const ADVANCE_MS = 220;
const LAST = QUESTIONS.length - 1;

export default function QuizClient() {
  const router = useRouter();
  const [answers, setAnswers] = useState<HollandAnswers | null>(null);
  const [index, setIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const saved = readHollandAnswers();
    const firstEmpty = QUESTIONS.findIndex(({ id }) => !(id in saved));
    setAnswers(saved);
    setIndex(firstEmpty === -1 ? LAST : firstEmpty);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!answers) return <div className="min-h-[70vh] bg-white" aria-busy="true" />;

  const question = QUESTIONS[index];
  const done = isHollandDone(answers);
  const answeredCount = Object.keys(answers).length;

  const goTo = (next: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setIndex(next);
  };

  const choose = (value: number) => {
    if (timer.current) return; // đang chuyển câu, bỏ qua lần bấm thừa
    const next = { ...answers, [question.id]: value };
    setAnswers(next);
    writeHollandAnswers(next);
    if (index < LAST) timer.current = setTimeout(() => goTo(index + 1), ADVANCE_MS);
  };

  return (
    <div className="bg-white text-ink">
      <div className="mx-auto max-w-[680px] px-5 pb-16 pt-8 sm:pt-12">
        <div className="flex items-center justify-between text-[15px] font-medium text-muted">
          <span>
            Câu {index + 1} trong {QUESTIONS.length}
          </span>
          <span>{answeredCount > 0 ? "Bài làm được tự lưu" : "Miễn phí, không cần đăng ký"}</span>
        </div>
        <div className="mt-2 h-2 rounded-full bg-line">
          <div className="h-2 rounded-full bg-brand-green transition-all" style={{ width: `${(answeredCount / QUESTIONS.length) * 100}%` }} />
        </div>

        <p className="mt-10 text-lg text-muted" id="holland-prompt">
          Bạn thích việc này đến mức nào?
        </p>
        <h1 className="mt-1 min-h-[72px] text-balance text-2xl font-extrabold leading-snug sm:min-h-[84px] sm:text-[32px]" aria-live="polite">
          {question.text}
        </h1>

        <div className="mt-6 space-y-2.5" role="group" aria-labelledby="holland-prompt">
          {SCALE.map((option) => {
            const picked = answers[question.id] === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={picked}
                onClick={() => choose(option.value)}
                className={`block min-h-[52px] w-full rounded-xl border-2 px-5 py-3 text-left font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy ${
                  picked ? "border-brand-green bg-brand-green text-white" : "border-line bg-white hover:border-brand-green"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="mt-7 flex min-h-[52px] items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="py-3 font-semibold text-brand-green disabled:invisible"
          >
            Quay lại câu trước
          </button>
          {done ? (
            <button type="button" onClick={() => router.push("/holland/result?luu=1")} className={btn.green}>
              Xem kết quả
            </button>
          ) : (
            question.id in answers &&
            index < LAST && (
              <button type="button" onClick={() => goTo(index + 1)} className="py-3 font-semibold text-brand-green">
                Câu tiếp theo
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
