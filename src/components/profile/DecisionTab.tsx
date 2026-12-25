"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post, SAVE_FAILED } from "@/components/profile/post";
import { btn, TextLink } from "@/components/site/ui";
import type { Action } from "@/components/PlanTab";
import { MAX_NOTE, type Decision, type DecisionChoice } from "@/lib/career/extras";

const CHOICES: { value: DecisionChoice; label: string; hint: string; after: string; href: string; cta: string }[] = [
  { value: "go", label: "Đi tiếp với nghề này", hint: "Bạn thấy hợp và muốn chuẩn bị để vào nghề.", after: "Bước tiếp theo là chuẩn bị ứng tuyển.", href: "/interview", cta: "Luyện phỏng vấn" },
  { value: "switch", label: "Thử nghề khác", hint: "Biết một nghề không hợp cũng là một kết quả tốt.", after: "Chọn một nghề khác trong bảng so sánh để thử tiếp.", href: "/profile?step=compare", cta: "Mở bảng so sánh" },
  { value: "help", label: "Tôi vẫn phân vân", hint: "Bạn muốn có người cùng xem lại kết quả.", after: "Mang ghi chú này đến buổi tư vấn 1-1. Trao đổi 15 phút đầu miễn phí.", href: "/phongtran", cta: "Xem tư vấn 1-1" },
];

type Props = { job: string | null; open: boolean; actions: Action[]; notes: Record<string, string>; decision: Decision | null };

export default function DecisionTab({ job, open, actions, notes, decision }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(!decision);
  const [choice, setChoice] = useState<DecisionChoice | null>(decision?.choice ?? null);
  const [reason, setReason] = useState(decision?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!job || !actions.length) {
    return (
      <div className="rounded-2xl bg-brand-green-soft p-6">
        <p className="mb-5 text-lg">Bước này dành cho lúc bạn đã thử một nghề. Hãy chọn nghề để thử trong bảng so sánh trước.</p>
        <Link href="/profile?step=compare" className={btn.green}>
          Mở bảng so sánh
        </Link>
      </div>
    );
  }

  if (!open && !decision) {
    const left = actions.filter((item) => !item.done).length;
    return (
      <div className="rounded-2xl bg-brand-green-soft p-6">
        <p className="text-lg font-bold">Bạn đang thử nghề {job}, còn {left} việc trong kế hoạch.</p>
        <p className="mb-5 mt-1">Bước này mở khi bạn làm xong các việc tìm hiểu hoặc tới ngày 30. Nếu đã thấy rõ là không hợp, bạn đổi nghề ngay cũng được.</p>
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/profile?step=plan" className={btn.green}>
            Làm tiếp kế hoạch
          </Link>
          <TextLink href="/profile?step=compare">Đổi sang nghề khác</TextLink>
        </div>
      </div>
    );
  }

  const save = async () => {
    if (!choice) return setError("Bạn chọn một hướng trước nhé.");
    setBusy(true);
    setError("");
    if (await post("/api/career/decision", { choice, reason })) {
      setEditing(false);
      router.refresh();
    } else setError(SAVE_FAILED);
    setBusy(false);
  };

  const learned = actions.filter((item) => notes[item.id]);
  const picked = CHOICES.find((item) => item.value === choice);

  return (
    <div className="space-y-8">
      <section>
        <h3 className="text-xl font-bold">Bạn đã học được gì về nghề {job}</h3>
        {learned.length ? (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {learned.map((item) => (
              <li key={item.id} className="py-4">
                <p className="font-semibold">{item.what}</p>
                <p className="mt-1 whitespace-pre-line">{notes[item.id]}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">
            Bạn chưa ghi lại điều gì. <TextLink href="/profile?step=plan">Thêm ghi chú trong kế hoạch</TextLink>
          </p>
        )}
      </section>

      {editing ? (
        <section>
          <fieldset>
            <legend className="text-xl font-bold">Bạn muốn làm gì tiếp?</legend>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {CHOICES.map((item) => (
                <label key={item.value} className={`cursor-pointer rounded-2xl border-2 p-5 ${choice === item.value ? "border-brand-green bg-brand-green-soft" : "border-line hover:border-muted"}`}>
                  <span className="flex items-center gap-3 text-lg font-bold">
                    <input type="radio" name="decision" checked={choice === item.value} onChange={() => setChoice(item.value)} className="h-5 w-5 accent-brand-green" />
                    {item.label}
                  </span>
                  <span className="mt-2 block">{item.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-6 block font-bold">
            Vì sao? <span className="font-normal text-muted">(không bắt buộc)</span>
            <textarea
              value={reason}
              maxLength={MAX_NOTE}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
              className="mt-2 block w-full rounded-xl border-2 border-line p-4 font-normal focus:border-brand-navy focus:outline-none"
            />
          </label>
          <button type="button" disabled={busy} onClick={save} className={`${btn.green} mt-5 disabled:opacity-60`}>
            {busy ? "Đang lưu..." : "Lưu quyết định"}
          </button>
          {error && (
            <p role="alert" className="mt-3 font-semibold text-red-700">
              {error}
            </p>
          )}
        </section>
      ) : (
        picked && (
          <section className="rounded-2xl bg-brand-navy p-6 text-white sm:p-9">
            <p className="font-semibold text-brand-yellow">Quyết định của bạn về nghề {job}</p>
            <h3 className="mt-1 text-[26px] font-extrabold tracking-tight sm:text-[32px]">{picked.label}</h3>
            {reason && <p className="mt-2 whitespace-pre-line">{reason}</p>}
            <p className="mb-6 mt-3 text-lg">{picked.after}</p>
            <div className="flex flex-wrap items-center gap-6">
              <Link href={picked.href} className={btn.yellow}>
                {picked.cta}
              </Link>
              <button type="button" onClick={() => setEditing(true)} className="font-semibold underline underline-offset-4">
                Đổi quyết định
              </button>
            </div>
          </section>
        )
      )}
    </div>
  );
}
