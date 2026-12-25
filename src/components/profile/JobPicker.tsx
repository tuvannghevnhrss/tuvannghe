"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { btn } from "@/components/site/ui";
import { JOB_COUNT, sameJob, setCompareJobs, type CompareData } from "@/lib/career/compare";
import { post, SAVE_FAILED } from "@/components/profile/post";

const SHORT_LIST = 10;

/** Chọn tối đa 3 nghề trong danh sách đã quan tâm rồi chuyển sang bảng so sánh. */
export default function JobPicker({ jobs, compare }: { jobs: string[]; compare: CompareData }) {
  const router = useRouter();
  const initial = compare.jobs.filter(Boolean);
  const [list] = useState(() => [...initial, ...jobs.filter((job) => !initial.some((item) => sameJob(item, job)))]);
  const [picked, setPicked] = useState(initial);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const toggle = (job: string) => {
    setMessage("");
    if (picked.includes(job)) return setPicked(picked.filter((item) => item !== job));
    if (picked.length === JOB_COUNT) return setMessage(`Đã đủ ${JOB_COUNT} nghề. Bỏ một nghề để chọn nghề khác.`);
    setPicked([...picked, job]);
  };

  const compareJobs = async () => {
    setBusy(true);
    if (await post("/api/career/compare", setCompareJobs(compare, picked))) return router.push("/profile?step=compare");
    setBusy(false);
    setMessage(SAVE_FAILED);
  };

  return (
    <section className="rounded-2xl bg-brand-navy p-6 text-white sm:p-9">
      <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">Chọn {JOB_COUNT} nghề để so sánh</h2>
      <p className="mt-2 text-lg">Đây là các nghề bạn đã đánh dấu quan tâm. Hãy chọn những nghề bạn muốn xem kỹ hơn.</p>
      <ul className="mt-6 flex flex-wrap gap-2.5">
        {list.map((job, index) => {
          const on = picked.includes(job);
          return (
            <li key={job} className={index >= SHORT_LIST && !showAll && !on ? "hidden sm:block" : ""}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(job)}
                className={`rounded-xl border-2 px-4 py-2.5 text-left font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  on ? "border-brand-yellow bg-brand-yellow text-ink" : "border-white/40 hover:border-white"
                }`}
              >
                {on && <span aria-hidden>✓ </span>}
                {job}
              </button>
            </li>
          );
        })}
      </ul>
      {list.length > SHORT_LIST && !showAll && (
        <button type="button" onClick={() => setShowAll(true)} className="mt-4 py-1 font-semibold underline underline-offset-4 sm:hidden">
          Xem tất cả {list.length} nghề
        </button>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" disabled={busy || picked.length < 2} onClick={compareJobs} className={`${btn.yellow} w-full disabled:opacity-50 sm:w-auto`}>
          {busy ? "Đang lưu..." : picked.length < 2 ? "Chọn ít nhất 2 nghề" : `So sánh ${picked.length} nghề đã chọn`}
        </button>
        <p role="status" className="font-semibold">
          {message || `Đã chọn ${picked.length}/${JOB_COUNT}`}
        </p>
      </div>
    </section>
  );
}
