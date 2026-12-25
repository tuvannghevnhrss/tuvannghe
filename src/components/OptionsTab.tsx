"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { post, SAVE_FAILED } from "@/components/profile/post";
import { btn } from "@/components/site/ui";
import { sameJob, setCompareJobs, type CompareData } from "@/lib/career/compare";
import type { Suggestion } from "@/lib/career/extras";

type Props = {
  hasHolland: boolean;
  hasChoices: boolean;
  cards: Suggestion[];
  /** Người dùng đã đổi lựa chọn sau lần gợi ý gần nhất. */
  stale: boolean;
  /** Bài phân tích dạng chữ của phiên bản trước, nếu chưa có thẻ. */
  oldSummary: string;
  compare: CompareData;
};

export default function OptionsTab({ hasHolland, hasChoices, cards, stale, oldSummary, compare: saved }: Props) {
  const router = useRouter();
  const [compare, setCompare] = useState(saved);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!hasHolland || !hasChoices) {
    const [text, href, label] = !hasHolland
      ? ["Bạn cần làm trắc nghiệm Holland trước, khoảng 10 phút.", "/holland/quiz", "Làm trắc nghiệm Holland"]
      : ["Bạn cần chọn điều quan trọng với mình trước, để gợi ý sát hơn.", "/knowdell/quiz", "Bắt đầu chọn"];
    return (
      <div className="rounded-2xl bg-brand-green-soft p-6">
        <p className="mb-5 text-lg">{text}</p>
        <Link href={href} className={btn.green}>
          {label}
        </Link>
      </div>
    );
  }

  const generate = async () => {
    setBusy(true);
    setError("");
    if (await post("/api/career/analyse")) router.refresh();
    else setError("Chưa tạo được gợi ý. Bạn thử lại sau ít phút nhé.");
    setBusy(false);
  };

  const saveJobs = async (jobs: string[]) => {
    const next = setCompareJobs(compare, jobs);
    setBusy(true);
    setError("");
    if (await post("/api/career/compare", next)) {
      setCompare(next);
      setReplacing(null);
      router.refresh();
    } else setError(SAVE_FAILED);
    setBusy(false);
  };
  const add = (job: string) => {
    const slot = compare.jobs.findIndex((item) => !item);
    if (slot < 0) return setReplacing(job);
    void saveJobs(compare.jobs.map((item, index) => (index === slot ? job : item)));
  };

  const chosen = compare.jobs.filter(Boolean).length;

  return (
    <div className="space-y-7">
      {(!cards.length || stale) && (
        <div className="rounded-2xl bg-brand-green-soft p-6">
          <p className="mb-5 text-lg">
            {cards.length ? "Bạn đã đổi lựa chọn sau lần gợi ý này. Tạo lại để có gợi ý đúng hơn." : "Nhận 5 nghề nên tìm hiểu, dựa trên kết quả Holland và những điều bạn đã chọn."}
          </p>
          <button type="button" onClick={generate} disabled={busy} className={`${btn.green} disabled:opacity-60`}>
            {busy ? "Đang tạo, chờ một chút..." : cards.length ? "Tạo lại gợi ý" : "Xem gợi ý nghề"}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="font-semibold text-red-700">
          {error}
        </p>
      )}

      {cards.length > 0 && (
        <ul className="grid gap-5 md:grid-cols-2">
          {cards.map((card) => {
            const added = compare.jobs.some((job) => job && sameJob(job, card.job));
            return (
              <li key={card.job} className="flex flex-col rounded-2xl border border-line p-6">
                <h3 className="text-xl font-extrabold">{card.job}</h3>
                <p className="mt-2">{card.why}</p>
                {card.check.length > 0 && (
                  <>
                    <p className="mt-4 font-bold">Cần kiểm chứng</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {card.check.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </>
                )}
                {card.start && (
                  <p className="mt-4">
                    <b>Thử ngay:</b> {card.start}
                  </p>
                )}
                <div className="mt-auto pt-5">
                  {added ? (
                    <p className="flex min-h-[52px] items-center font-bold text-brand-green">✓ Đã có trong bảng so sánh</p>
                  ) : replacing === card.job ? (
                    <div role="group" aria-label="Chọn nghề để thay">
                      <p className="mb-2 font-semibold">Bảng đã đủ 3 nghề. Thay cho nghề nào?</p>
                      <div className="flex flex-wrap gap-2">
                        {compare.jobs.map((job, index) => (
                          <button
                            key={index}
                            type="button"
                            disabled={busy}
                            onClick={() => saveJobs(compare.jobs.map((item, i) => (i === index ? card.job : item)))}
                            className="rounded-xl border-2 border-ink px-3 py-2 font-semibold hover:bg-ink hover:text-white disabled:opacity-60"
                          >
                            {job}
                          </button>
                        ))}
                        <button type="button" onClick={() => setReplacing(null)} className="px-3 py-2 font-semibold underline underline-offset-4">
                          Thôi
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => add(card.job)} className={`${btn.outline} w-full disabled:opacity-60 sm:w-auto`}>
                      Đưa vào so sánh
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {cards.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/profile?step=compare" className={btn.green}>
            Sang bảng so sánh ({chosen}/3 nghề)
          </Link>
          <p className="max-w-xl text-muted">AI viết các gợi ý này và có thể sai. Hãy coi đây là điểm bắt đầu để tìm hiểu.</p>
        </div>
      )}

      {!cards.length && oldSummary && (
        <details>
          <summary className="cursor-pointer font-semibold text-brand-green">Xem bài phân tích trước đây</summary>
          <div className="prose mt-4 max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{oldSummary}</ReactMarkdown>
          </div>
        </details>
      )}
    </div>
  );
}
