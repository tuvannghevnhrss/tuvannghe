"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { btn } from "@/components/site/ui";
import { post } from "@/components/profile/post";
import { bestJobs, minKnown, RATINGS, sameJob, summarise, type CompareData, type Criterion, type Rating } from "@/lib/career/compare";

export default function CompareTab({ initial, criteria, candidates }: { initial: CompareData; criteria: Criterion[]; candidates: string[] }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const summary = summarise(data, criteria);
  const best = bestJobs(summary, criteria.length);
  const enough = summary.every((item) => item.known >= minKnown(criteria.length));
  const emptySlot = data.jobs.findIndex((job) => !job.trim());
  const quickPicks = emptySlot < 0 ? [] : candidates.filter((job) => !data.jobs.some((item) => sameJob(item, job)));

  const setJob = (index: number, value: string) => {
    setMessage(null);
    setData((prev) => ({ ...prev, jobs: prev.jobs.map((job, i) => (i === index ? value : job)) }));
  };
  /** Điền nghề vào ô trống; điểm cũ của ô đó thuộc về nghề đã xóa nên không giữ lại. */
  const fillJob = (job: string) => {
    setJob(emptySlot, job);
    setData((prev) => ({
      ...prev,
      ratings: Object.fromEntries(Object.entries(prev.ratings).map(([id, row]) => [id, row.map((value, i) => (i === emptySlot ? "unknown" : value))])),
    }));
  };
  const rate = (id: string, index: number, value: Rating) => {
    setMessage(null);
    setData((prev) => {
      const row = prev.jobs.map((_, i) => prev.ratings[id]?.[i] ?? ("unknown" as Rating));
      row[index] = value;
      return { ...prev, ratings: { ...prev.ratings, [id]: row } };
    });
  };

  const save = async () => {
    setBusy(true);
    const ok = await post("/api/career/compare", {
      jobs: data.jobs,
      // Chỉ gửi các dòng đang hiện, bỏ điểm của những giá trị người dùng không còn chọn
      ratings: Object.fromEntries(criteria.flatMap(({ id }) => (data.ratings[id] ? [[id, data.ratings[id]]] : []))),
    });
    setMessage(ok ? { text: "Đã lưu bảng so sánh." } : { text: "Chưa lưu được. Bạn thử lại sau ít phút nhé.", error: true });
    setBusy(false);
    if (ok) router.refresh(); // cập nhật trạng thái trên hàng các bước
    return ok;
  };
  const tryJob = async (job: string, unknown: string[]) => {
    if (!(await save())) return;
    setBusy(true);
    const ok = await post("/api/career/plan30", { job, unknown });
    setBusy(false);
    if (!ok) return setMessage({ text: "Chưa tạo được kế hoạch. Bạn thử lại sau ít phút nhé.", error: true });
    router.push("/profile?step=plan");
    router.refresh();
  };

  return (
    <div className="space-y-9 text-ink">
      <div className="grid gap-4 md:grid-cols-3">
        {data.jobs.map((job, index) => (
          <label key={index} className="block font-bold">
            Nghề {index + 1}
            <input
              value={job}
              maxLength={80}
              onChange={(event) => setJob(index, event.target.value)}
              placeholder={["Ví dụ: Kế toán", "Ví dụ: Nhân sự", "Ví dụ: Giáo viên"][index]}
              className="mt-2 block h-[52px] w-full rounded-xl border-2 border-line px-4 font-medium focus:border-brand-navy focus:outline-none"
            />
          </label>
        ))}
      </div>

      {quickPicks.length > 0 && (
        <div>
          <p className="mb-3 font-semibold">Bấm để điền nhanh từ các nghề bạn quan tâm</p>
          <ul className="flex flex-wrap gap-2">
            {quickPicks.slice(0, 12).map((job) => (
              <li key={job}>
                <button type="button" onClick={() => fillJob(job)} className="rounded-xl border-2 border-line px-3 py-2 text-left font-semibold hover:border-brand-green">
                  {job}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.length > 0 && (
        <ul>
          {criteria.map((criterion) => (
            <li key={criterion.id} className="border-t border-line py-5">
              <p className="mb-3 font-bold">{criterion.label}</p>
              <div className="grid gap-3 md:grid-cols-3">
                {summary.map(({ index, job }) => (
                  <label key={index} className="flex items-center justify-between gap-3 md:block">
                    <span className="min-w-0 truncate text-muted">{job}</span>
                    <select
                      value={data.ratings[criterion.id]?.[index] ?? "unknown"}
                      onChange={(event) => rate(criterion.id, index, event.target.value as Rating)}
                      className="h-11 w-36 shrink-0 rounded-lg border-2 border-line bg-white px-3 focus:border-brand-navy focus:outline-none md:mt-1 md:w-full"
                    >
                      {RATINGS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {summary.length > 0 && (
        <section>
          <h3 className="mb-4 text-xl font-bold">Chọn một nghề để thử trong 30 ngày</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {summary.map((item) => (
              <div key={item.index} className={`flex flex-col rounded-2xl p-5 ${best.includes(item.index) ? "bg-brand-green-soft" : "bg-[#f4f6f3]"}`}>
                <p className="break-words text-lg font-bold">{item.job}</p>
                <p className="mt-1 font-semibold">{item.known ? `Hợp ${item.points}/${item.max} điểm trên ${item.known} điều đã biết` : "Chưa chấm dòng nào"}</p>
                <p className="mb-5 text-muted">
                  {item.unknown.length ? `Còn ${item.unknown.length} điều cần hỏi, sẽ đưa vào kế hoạch.` : "Bạn đã chấm đủ các dòng."}
                </p>
                <button type="button" disabled={busy} onClick={() => tryJob(item.job, item.unknown)} className={`${btn.green} mt-auto disabled:opacity-60`}>
                  Thử nghề này
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-muted">{!enough && `Mỗi nghề cần biết ít nhất ${minKnown(criteria.length)} điều thì so sánh mới rõ. `}Điểm chỉ giúp bạn nhìn rõ hơn. Bạn vẫn là người chọn.</p>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={save} disabled={busy || !summary.length} className={`${btn.outline} disabled:opacity-50`}>
          {busy ? "Đang lưu..." : "Lưu bảng so sánh"}
        </button>
        {message && (
          <p role="status" className={message.error ? "font-semibold text-red-700" : "font-semibold text-brand-green"}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
