"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { btn } from "@/components/site/ui";
import { RATINGS, summarise, type CompareData, type Criterion, type Rating } from "@/lib/career/compare";

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function CompareTab({ initial, criteria }: { initial: CompareData; criteria: Criterion[] }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const summary = summarise(data, criteria);
  const best = Math.max(0, ...summary.map((item) => item.points));

  const setJob = (index: number, value: string) => {
    setMessage(null);
    setData((prev) => ({ ...prev, jobs: prev.jobs.map((job, i) => (i === index ? value : job)) }));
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
    const ok = await post("/api/career/compare", data).then((res) => res.ok, () => false);
    setMessage(ok ? { text: "Đã lưu bảng so sánh." } : { text: "Chưa lưu được. Bạn thử lại sau ít phút nhé.", error: true });
    setBusy(false);
    return ok;
  };
  const tryJob = async (job: string, unknown: string[]) => {
    if (!(await save())) return;
    setBusy(true);
    const ok = await post("/api/career/plan30", { job, unknown }).then((res) => res.ok, () => false);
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
              <div key={item.index} className={`flex flex-col rounded-2xl p-5 ${best > 0 && item.points === best ? "bg-brand-green-soft" : "bg-[#f4f6f3]"}`}>
                <p className="break-words text-lg font-bold">{item.job}</p>
                <p className="mt-1">
                  {item.points}/{criteria.length * 2} điểm hợp
                </p>
                <p className="mb-5 text-muted">
                  {item.unknown.length ? `Còn ${item.unknown.length} điều chưa biết, sẽ đưa vào kế hoạch để hỏi.` : "Bạn đã chấm đủ các dòng."}
                </p>
                <button type="button" disabled={busy} onClick={() => tryJob(item.job, item.unknown)} className={`${btn.green} mt-auto disabled:opacity-60`}>
                  Thử nghề này
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-muted">Điểm chỉ giúp bạn nhìn rõ hơn. Bạn vẫn là người chọn.</p>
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
