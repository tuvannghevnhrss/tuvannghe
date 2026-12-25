"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { fallbackDifficultyLevels, fallbackExperienceLevels, fallbackRoles, createClassicInterviewQuestions, getFallbackQuestions } from "@/app/api/interview/_lib/data";
import { btn } from "@/components/site/ui";
import { MODULE_NAMES } from "@/lib/constants";
import { startPractice } from "@/lib/interview/startPractice";

type When = "soon" | "weeks" | "none";

const WHEN: { value: When; label: string }[] = [
  { value: "soon", label: "Trong 3 ngày tới" },
  { value: "weeks", label: "Trong 1–2 tuần" },
  { value: "none", label: "Chưa có lịch" },
];

/** Sắp phỏng vấn thì luyện bộ câu gần như buổi nào cũng gặp; còn thời gian thì luyện theo ngành. */
const PLAN: Record<When, { mode: "classic" | "industry"; title: string; text: string }> = {
  soon: { mode: "classic", title: "10 câu hay gặp nhất", text: "Không còn nhiều thời gian, nên hãy chắc những câu gần như buổi phỏng vấn nào cũng hỏi." },
  weeks: { mode: "industry", title: "Luyện từng câu theo ngành", text: "Bạn còn thời gian để sửa kỹ từng câu trả lời trước khi phỏng vấn thử cả buổi." },
  none: { mode: "industry", title: "Luyện từng câu theo ngành", text: "Mỗi lần luyện vài câu để quen cách trả lời. Khi có lịch, bạn quay lại đổi kế hoạch." },
};

const difficulty = fallbackDifficultyLevels[1];
const field =
  "mt-2 block h-[54px] w-full rounded-xl border-2 border-line bg-white px-4 text-base font-medium focus:border-brand-navy focus:outline-none";

export default function InterviewStart() {
  const router = useRouter();
  const [when, setWhen] = useState<When>("weeks");
  const [roleId, setRoleId] = useState(4);
  const [experienceId, setExperienceId] = useState(2);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const plan = PLAN[when];
  const role = fallbackRoles.find((item) => item.id === roleId) ?? fallbackRoles[0];
  const experience = fallbackExperienceLevels.find((item) => item.id === experienceId) ?? fallbackExperienceLevels[0];
  const questions =
    plan.mode === "classic" ? createClassicInterviewQuestions(experience.id) : getFallbackQuestions(role.id, difficulty.id, experience.id).slice(0, 10);

  const start = async () => {
    setStarting(true);
    setError("");
    const result = await startPractice({ questionMode: plan.mode, languageCode: "vi", role, difficulty, experience });
    if (result.ok) return router.push(result.href);
    if (result.reason === "quota") return router.push("/pricing?reason=quota");
    setError("Chưa mở được buổi luyện. Bạn thử lại sau ít phút nhé.");
    setStarting(false);
  };

  return (
    <div className="grid gap-9 lg:grid-cols-2 lg:gap-14">
      <div>
        <h1 className="text-balance text-[33px] font-extrabold leading-tight tracking-tight sm:text-[52px]">Luyện cho buổi phỏng vấn sắp tới</h1>

        <fieldset className="mt-7">
          <legend className="mb-2.5 font-bold">Bạn phỏng vấn khi nào?</legend>
          <div className="flex flex-wrap gap-3">
            {WHEN.map((item) => (
              <label
                key={item.value}
                className={`flex-1 cursor-pointer whitespace-nowrap rounded-xl border-2 px-4 py-3 text-center font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-navy sm:flex-none ${
                  when === item.value ? "border-brand-navy bg-brand-navy text-white" : "border-line hover:border-brand-navy"
                }`}
              >
                <input type="radio" name="when" className="sr-only" checked={when === item.value} onChange={() => setWhen(item.value)} />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-6 block font-bold">
          Vị trí ứng tuyển
          <select className={field} value={roleId} onChange={(event) => setRoleId(Number(event.target.value))}>
            {fallbackRoles.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-6 block font-bold">
          Cấp bậc
          <select className={field} value={experienceId} onChange={(event) => setExperienceId(Number(event.target.value))}>
            {fallbackExperienceLevels.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <Link href="/interview/module-1" className="mt-4 inline-block py-1 font-semibold text-brand-navy underline underline-offset-4">
          Chọn thêm độ khó và ngôn ngữ
        </Link>

        <div className="mt-6">
          <button type="button" onClick={start} disabled={starting} className={`${btn.navy} w-full disabled:opacity-60 sm:w-auto`}>
            {starting ? "Đang mở..." : "Bắt đầu câu đầu tiên"}
          </button>
          {error && (
            <p role="alert" className="mt-3 font-semibold text-red-700">
              {error}
            </p>
          )}
          <p className="mt-3 text-[15px] text-muted">Không cần đăng ký để thử. Trang sẽ xin quyền dùng micro.</p>
        </div>
      </div>

      <aside className="self-start rounded-2xl bg-brand-navy p-6 text-white sm:p-9">
        <p className="font-semibold text-brand-yellow">Gợi ý cho bạn</p>
        <h2 className="mb-2.5 mt-2 text-[26px] font-extrabold leading-tight sm:text-[34px]">{plan.title}</h2>
        <p>{plan.text}</p>
        <div className="my-6 rounded-2xl bg-white p-5 text-ink sm:p-6">
          <p className="text-[15px] text-muted">Câu 1 trong {questions.length}</p>
          <p className="mb-2.5 mt-1.5 text-xl font-bold leading-snug">{questions[0]?.content}</p>
          <p className="text-muted">Trả lời bằng giọng nói, rồi xem góp ý.</p>
        </div>
        <p className="font-bold">Cách luyện khác, có trong gói</p>
        <Link href="/interview/module-2" className="block border-b border-white/25 py-3 hover:underline">
          {MODULE_NAMES["module-2"]}, hỏi đáp theo lượt
        </Link>
        <Link href="/interview/module-3" className="block py-3 hover:underline">
          {MODULE_NAMES["module-3"]}, có video
        </Link>
      </aside>
    </div>
  );
}
