"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post, SAVE_FAILED } from "@/components/profile/post";
import { btn } from "@/components/site/ui";
import { planKind, type PlanKind } from "@/lib/career/compare";
import { MAX_NOTE } from "@/lib/career/extras";

export type Action = { id: string; what: string; who?: string | null; deadline: string; done: boolean };

const GUIDE: Record<Exclude<PlanKind, "decide">, { title: string; questions: string[] }> = {
  read: {
    title: "Khi đọc, hãy tìm câu trả lời cho",
    questions: ["Việc nào lặp lại ở nhiều tin nhất?", "Yêu cầu nào bạn đã có, yêu cầu nào còn thiếu?", "Điều gì trong tin làm bạn muốn hoặc không muốn làm nghề này?"],
  },
  talk: {
    title: "Câu hỏi mẫu để hỏi người trong nghề",
    questions: [
      "Một ngày làm việc bình thường của anh/chị gồm những gì?",
      "Điều gì khó nhất mà người ngoài ít biết?",
      "Người mới vào nghề thường có thu nhập và giờ làm thế nào?",
      "Nếu bắt đầu lại, anh/chị sẽ chuẩn bị gì trước?",
    ],
  },
  try: {
    title: "Sau khi làm thử, tự hỏi",
    questions: ["Lúc nào bạn thấy hứng thú nhất?", "Lúc nào bạn thấy nản?", "Bạn có muốn làm lại việc này vào tuần sau không?"],
  },
};

const day = (value: string) => value.slice(0, 10).split("-").reverse().join("/");

type Props = { actions: Action[]; past: Action[]; notes: Record<string, string>; job: string | null };

export default function PlanTab({ actions, past, notes, job }: Props) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const done = actions.filter((item) => item.done).length;
  const next = actions.find((item) => !item.done);

  const addTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const what = String(data.get("what") ?? "").trim();
    const deadline = String(data.get("deadline") ?? "");
    if (!what || !deadline) return setError("Bạn điền việc cần làm và hạn nhé.");
    setAdding(true);
    setError("");
    if (await post("/api/career/action", { what, deadline })) {
      form.reset();
      router.refresh();
    } else setError(SAVE_FAILED);
    setAdding(false);
  };

  return (
    <div className="space-y-8">
      {actions.length ? (
        <>
          <div>
            <p className="mb-2 font-bold">
              {job && `Đang thử nghề ${job}. `}Đã xong {done}/{actions.length} việc
            </p>
            <div className="h-3 rounded-full bg-line">
              <div className="h-3 rounded-full bg-brand-green transition-all" style={{ width: `${(done / actions.length) * 100}%` }} />
            </div>
          </div>
          <ol className="border-b border-line">
            {actions.map((item) => (
              <Task key={`${item.id}-${item.done}`} item={item} note={notes[item.id] ?? ""} open={item.id === next?.id} />
            ))}
          </ol>
          {!next && (
            <Link href="/profile?step=focus" className={btn.green}>
              Sang bước Quyết định
            </Link>
          )}
        </>
      ) : (
        <div className="rounded-2xl bg-brand-green-soft p-6">
          <p className="mb-5 text-lg">Chọn một nghề trong bảng so sánh để tạo sẵn bốn việc cho 30 ngày.</p>
          <Link href="/profile?step=compare" className={btn.green}>
            Mở bảng so sánh
          </Link>
        </div>
      )}

      <details>
        <summary className="cursor-pointer font-semibold text-brand-green">Thêm việc của riêng bạn</summary>
        <form onSubmit={addTask} className="mt-4 flex flex-wrap items-end gap-4">
          <label className="min-w-[220px] flex-1 font-semibold">
            Việc cần làm
            <input name="what" maxLength={300} className="mt-1 block h-[52px] w-full rounded-xl border-2 border-line px-4 font-normal focus:border-brand-navy focus:outline-none" />
          </label>
          <label className="font-semibold">
            Hạn
            <input name="deadline" type="date" className="mt-1 block h-[52px] rounded-xl border-2 border-line px-4 font-normal focus:border-brand-navy focus:outline-none" />
          </label>
          <button type="submit" disabled={adding} className={`${btn.outline} disabled:opacity-60`}>
            {adding ? "Đang lưu..." : "Thêm việc"}
          </button>
        </form>
        {error && (
          <p role="alert" className="mt-3 font-semibold text-red-700">
            {error}
          </p>
        )}
      </details>

      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-brand-green">Xem việc của nghề đã thử trước ({past.length})</summary>
          <ul className="mt-4 space-y-4">
            {past.map((item) => (
              <li key={item.id}>
                <p className="font-semibold">{item.what}</p>
                <p className="text-muted">{item.done ? "Đã xong" : "Chưa làm"}</p>
                {notes[item.id] && <p className="mt-1 whitespace-pre-line">{notes[item.id]}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Task({ item, note: saved, open }: { item: Action; note: string; open: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const kind = planKind(item.what);
  const guide = kind && kind !== "decide" ? GUIDE[kind] : null;

  const save = async (done?: boolean) => {
    setBusy(true);
    setMessage(null);
    let ok = note === saved || (await post("/api/career/note", { id: item.id, note }));
    if (ok && done !== undefined) ok = await post("/api/career/action/done", { id: item.id, done });
    setBusy(false);
    setMessage(ok ? { text: "Đã lưu." } : { text: SAVE_FAILED, error: true });
    if (ok) router.refresh();
  };

  return (
    <li className="border-t border-line">
      <details open={open}>
        <summary className="flex cursor-pointer list-none items-start gap-4 py-5 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${item.done ? "border-brand-green bg-brand-green text-white" : "border-muted"}`}
          >
            {item.done && "✓"}
          </span>
          <span>
            <span className="block text-lg font-bold">{item.what}</span>
            <span className={item.done ? "text-brand-green" : "text-muted"}>
              {item.done ? "Đã xong" : `Hạn ${day(item.deadline)}`}
              {item.who ? `. Phần thưởng: ${item.who}` : ""}
            </span>
          </span>
        </summary>
        <div className="pb-7 sm:pl-10">
          {kind === "decide" ? (
            <Link href="/profile?step=focus" className={btn.green}>
              Sang bước Quyết định
            </Link>
          ) : (
            <>
              {guide && (
                <div className="mb-5 rounded-2xl bg-brand-green-soft p-5">
                  <p className="font-bold">{guide.title}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {guide.questions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </div>
              )}
              <label className="block font-bold">
                Điều bạn học được
                <textarea
                  value={note}
                  maxLength={MAX_NOTE}
                  rows={4}
                  onChange={(event) => {
                    setMessage(null);
                    setNote(event.target.value);
                  }}
                  className="mt-2 block w-full rounded-xl border-2 border-line p-4 font-normal focus:border-brand-navy focus:outline-none"
                />
              </label>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                {!item.done && (
                  <button type="button" disabled={busy} onClick={() => save(true)} className={`${btn.green} disabled:opacity-60`}>
                    {busy ? "Đang lưu..." : "Đánh dấu đã xong"}
                  </button>
                )}
                <button type="button" disabled={busy || note === saved} onClick={() => save()} className={`${btn.outline} disabled:opacity-50`}>
                  Lưu ghi chú
                </button>
                {item.done && (
                  <button type="button" disabled={busy} onClick={() => save(false)} className="font-semibold underline underline-offset-4">
                    Đánh dấu chưa xong
                  </button>
                )}
              </div>
            </>
          )}
          {message && (
            <p role="status" className={`mt-3 font-semibold ${message.error ? "text-red-700" : "text-brand-green"}`}>
              {message.text}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}
