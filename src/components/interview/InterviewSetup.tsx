"use client";

import { useEffect, useState } from "react";
import { fallbackExperienceLevels, fallbackRoles } from "@/app/api/interview/_lib/data";
import ChoiceFields, { fieldClass } from "@/components/interview/ChoiceFields";
import { btn, Ticks, Wrap } from "@/components/site/ui";
import { DEFAULT_CHOICE, readChoice, saveChoice, type Choice } from "@/lib/interview/storage";

const TYPES = [
  { value: "mixed", label: "Kết hợp, hay gặp nhất" },
  { value: "behavioral", label: "Kinh nghiệm và cách xử lý tình huống" },
  { value: "technical", label: "Chuyên môn của nghề" },
];

export type SetupConfig = {
  roleId: number;
  experienceId: number;
  roleName: string;
  experienceLevelName: string;
  interviewType: string;
  voice: string;
  jobTitle: string;
  jobDescription: string;
  candidateSummary: string;
};

type Props = {
  title: string;
  lead: string;
  steps: string[];
  voices: { value: string; label: string }[];
  start: string;
  starting: string;
  busy: boolean;
  error: string;
  onStart: (config: SetupConfig) => void;
};

/** Trang chuẩn bị chung cho phỏng vấn thử và phỏng vấn như thật. */
export default function InterviewSetup({ title, lead, steps, voices, start, starting, busy, error, onStart }: Props) {
  const [choice, setChoice] = useState<Choice>(DEFAULT_CHOICE);
  const [interviewType, setInterviewType] = useState(TYPES[0].value);
  const [voice, setVoice] = useState(voices[0].value);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [candidateSummary, setCandidateSummary] = useState("");

  useEffect(() => {
    setChoice(readChoice());
  }, []);

  const submit = () => {
    saveChoice(choice);
    onStart({
      ...choice,
      roleName: fallbackRoles.find((item) => item.id === choice.roleId)?.name ?? "",
      experienceLevelName: fallbackExperienceLevels.find((item) => item.id === choice.experienceId)?.name ?? "",
      interviewType,
      voice,
      jobTitle: jobTitle.trim(),
      jobDescription: jobDescription.trim(),
      candidateSummary: candidateSummary.trim(),
    });
  };

  return (
    <Wrap className="py-9 sm:py-14">
      <div className="grid gap-9 lg:grid-cols-[1fr_440px] lg:gap-16">
        <div>
          <h1 className="text-balance text-[30px] font-extrabold leading-tight tracking-tight sm:text-[44px]">{title}</h1>
          <p className="mt-3 max-w-[640px] text-lg text-muted">{lead}</p>

          <ChoiceFields value={choice} onChange={setChoice} />

          <details className="mt-6 rounded-xl border-2 border-line px-4 py-3.5">
            <summary className="cursor-pointer font-semibold text-brand-navy">Thêm tin tuyển dụng, CV hoặc đổi giọng nói</summary>
            <label className="mt-5 block font-bold">
              Tên vị trí
              <input className={`${fieldClass} h-[54px]`} maxLength={80} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="Ví dụ: Nhân viên nội dung" />
            </label>
            <label className="mt-5 block font-bold">
              Tin tuyển dụng
              <textarea className={`${fieldClass} py-3`} rows={4} maxLength={6000} value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} />
            </label>
            <label className="mt-5 block font-bold">
              Tóm tắt kinh nghiệm của bạn
              <textarea className={`${fieldClass} py-3`} rows={3} maxLength={6000} value={candidateSummary} onChange={(event) => setCandidateSummary(event.target.value)} />
            </label>
            <label className="mt-5 block font-bold">
              Kiểu câu hỏi
              <select className={`${fieldClass} h-[54px]`} value={interviewType} onChange={(event) => setInterviewType(event.target.value)}>
                {TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="mb-2 mt-5 block font-bold">
              Giọng người phỏng vấn
              <select className={`${fieldClass} h-[54px]`} value={voice} onChange={(event) => setVoice(event.target.value)}>
                {voices.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </details>

          <button type="button" onClick={submit} disabled={busy} className={`${btn.navy} mt-7 w-full disabled:opacity-60 sm:w-auto`}>
            {busy ? starting : start}
          </button>
          {error && (
            <p role="alert" className="mt-3 font-semibold text-red-700">
              {error}
            </p>
          )}
        </div>

        <aside className="self-start rounded-2xl bg-brand-navy-soft p-5 sm:p-8">
          <h2 className="mb-4 text-xl font-bold sm:text-2xl">Buổi này diễn ra thế nào</h2>
          <Ticks items={steps} />
        </aside>
      </div>
    </Wrap>
  );
}
