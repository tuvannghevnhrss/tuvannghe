"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ChoiceFields, { fieldClass } from "@/components/interview/ChoiceFields";
import { btn } from "@/components/site/ui";
import { buildPracticeSet } from "@/lib/interview/practiceSet";
import { startPractice } from "@/lib/interview/startPractice";
import { TRIAL_REVIEWS } from "@/lib/interview/trial";
import { advanceSet, DEFAULT_CHOICE, readChoice, readNextSet, saveChoice, type Choice } from "@/lib/interview/storage";

type When = "soon" | "weeks" | "none";
const WHEN: { value: When; label: string }[] = [
  { value: "soon", label: "Trong 3 ngày tới" },
  { value: "weeks", label: "1–2 tuần nữa" },
  { value: "none", label: "Chưa có lịch" },
];

const link = "font-semibold text-brand-navy underline underline-offset-4";

export default function InterviewStart() {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice>(DEFAULT_CHOICE);
  const [when, setWhen] = useState<When>("soon");
  const [nextSet, setNextSet] = useState(1);
  const [withJob, setWithJob] = useState(false);
  const [job, setJob] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setChoice(readChoice());
    setNextSet(readNextSet());
  }, []);

  // Sắp phỏng vấn thì luyện bộ câu hay gặp nhất; còn thời gian thì mỗi buổi một bộ khác
  const set = when === "soon" ? 0 : nextSet;
  const questions = buildPracticeSet(choice.roleId, choice.experienceId, set);
  const jobText = withJob ? job.trim() : "";

  const start = async () => {
    setStarting(true);
    setError("");
    saveChoice(choice);
    const result = await startPractice(choice, set, jobText);
    if (result.ok) {
      if (when !== "soon") advanceSet();
      return router.push(result.href);
    }
    if (result.reason === "quota") return router.push("/pricing?reason=quota");
    setError("Chưa mở được buổi luyện. Bạn thử lại sau ít phút nhé.");
    setStarting(false);
  };

  return (
    <div className="grid gap-9 lg:grid-cols-[1fr_500px] lg:gap-16">
      <div>
        <h1 className="text-balance text-[30px] font-extrabold leading-tight tracking-tight sm:text-[44px]">Luyện cho buổi phỏng vấn sắp tới</h1>

        <ChoiceFields value={choice} onChange={setChoice} />

        <fieldset className="mt-6">
          <legend className="mb-2.5 font-bold">Bạn phỏng vấn khi nào?</legend>
          <div className="flex flex-wrap gap-2.5">
            {WHEN.map((item) => (
              <label
                key={item.value}
                className={`cursor-pointer whitespace-nowrap rounded-xl border-2 px-4 py-2.5 font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-navy ${
                  when === item.value ? "border-brand-navy bg-brand-navy text-white" : "border-line hover:border-brand-navy"
                }`}
              >
                <input type="radio" name="when" className="sr-only" checked={when === item.value} onChange={() => setWhen(item.value)} />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>

        {withJob ? (
          <label className="mt-6 block font-bold">
            Tin tuyển dụng
            <textarea
              autoFocus
              rows={5}
              maxLength={6000}
              value={job}
              onChange={(event) => setJob(event.target.value)}
              placeholder="Dán phần mô tả và yêu cầu công việc."
              className={`${fieldClass} py-3`}
            />
          </label>
        ) : (
          <p className="mt-5">
            <button type="button" onClick={() => setWithJob(true)} className={link}>
              Dán tin tuyển dụng để câu hỏi sát hơn
            </button>{" "}
            <span className="text-muted">(có trong gói)</span>
          </p>
        )}

        <button type="button" onClick={start} disabled={starting} className={`${btn.navy} mt-7 w-full disabled:opacity-60 sm:w-auto`}>
          {starting ? (jobText ? "Đang soạn câu hỏi..." : "Đang mở...") : "Bắt đầu câu đầu tiên"}
        </button>
        {error && (
          <p role="alert" className="mt-3 font-semibold text-red-700">
            {error}
          </p>
        )}
        <p className="mt-3.5 text-[15px] text-muted">Khoảng 15 phút. Đăng nhập để được AI góp ý thử {TRIAL_REVIEWS} câu.</p>
      </div>

      <aside className="self-start rounded-2xl bg-brand-navy-soft p-5 sm:p-8">
        <h2 className="text-xl font-bold sm:text-2xl">5 câu của bạn hôm nay</h2>
        {jobText ? (
          <p className="mt-3">Khi có gói, câu hỏi được soạn theo tin tuyển dụng bạn dán. Nếu chưa có gói, bạn luyện bộ câu theo ngành và cấp bậc.</p>
        ) : (
          <ol className="mt-2 divide-y divide-[#c5cee6]">
            {questions.map((question, index) => (
              <li key={question.content} className="grid grid-cols-[28px_1fr] py-3.5">
                <b className="text-brand-navy">{index + 1}</b>
                {question.content}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 border-t border-[#c5cee6] pt-4">
          Xong 5 câu, bạn có thể{" "}
          <Link href="/interview/module-2" className={link}>
            phỏng vấn thử cả buổi
          </Link>{" "}
          hoặc{" "}
          <Link href="/interview/module-3" className={link}>
            phỏng vấn như thật
          </Link>
          . Hai phần này có trong gói.
        </p>
      </aside>
    </div>
  );
}
