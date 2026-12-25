"use client";

import { useEffect, useMemo, useState } from "react";
import { btn } from "@/components/site/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type Deck = "values" | "skills" | "interests";

const DECKS = {
  values: { table: "lookup_values", key: "value_key", storage: "kv_values" },
  skills: { table: "lookup_skills", key: "skill_key", storage: "kv_skills" },
  interests: { table: "lookup_interests", key: "interest_key", storage: "kv_interests" },
} as const;

type Card = { id: string; label: string };
type Props = {
  deck: Deck;
  step: number;
  limit: number;
  title: string;
  hint: string;
  noun: string;
  nextLabel: string;
  /** Trả về lời báo lỗi, hoặc không trả gì khi đã xong. */
  onNext: (picked: string[]) => Promise<string | void> | string | void;
};

/** Mã thẻ đã chọn trong phiên này; thẻ kỹ năng lưu dạng { key }. */
export function readPicked(deck: Deck): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(DECKS[deck].storage) ?? "[]");
    return Array.isArray(raw) ? raw.map((item) => (typeof item === "string" ? item : item?.key)).filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function clearPicked() {
  for (const { storage } of Object.values(DECKS)) localStorage.removeItem(storage);
}

/** Màn hình chọn thẻ dùng chung cho giá trị, kỹ năng và nghề quan tâm. Mở lại thì hiện lựa chọn đã lưu. */
export default function CardPicker({ deck, step, limit, title, hint, noun, nextLabel, onNext }: Props) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      const { table, key } = DECKS[deck];
      const { data, error: listError } = await supabase.from(table).select("*").order("vi");
      if (!live) return;
      if (listError || !data) return setError("Chưa tải được danh sách. Bạn tải lại trang nhé.");
      const list = (data as Record<string, string>[]).map((row) => ({ id: row[key], label: row.vi }));

      let chosen = readPicked(deck);
      if (!chosen.length) {
        const { data: auth } = await supabase.auth.getUser();
        if (auth.user) {
          const { data: profile } = await supabase.from("career_profiles").select("knowdell").eq("user_id", auth.user.id).maybeSingle();
          const saved: unknown = profile?.knowdell?.[deck];
          chosen = Array.isArray(saved) ? saved.map((row: Record<string, string>) => row?.[key]) : [];
        }
      }
      if (!live) return;
      const known = new Set(list.map((card) => card.id));
      // Lựa chọn cũ có thể nhiều hơn mức hiện tại: giữ đủ để người dùng tự bỏ bớt
      setPicked(chosen.filter((id) => known.has(id)));
      setCards(list);
    })();
    return () => {
      live = false;
    };
  }, [deck, limit, supabase]);

  const toggle = (id: string) => {
    setError("");
    if (picked.includes(id)) return setPicked(picked.filter((item) => item !== id));
    if (extra >= 0) return setError(extra > 0 ? "" : `Đã đủ ${limit} ${noun}. Bỏ một ${noun} để chọn cái khác.`);
    setPicked([...picked, id]);
  };

  const next = async () => {
    setBusy(true);
    setError("");
    const problem = await onNext(picked);
    if (problem) {
      setError(problem);
      setBusy(false);
    }
  };

  const extra = picked.length - limit;
  const query = search.trim().toLocaleLowerCase("vi");
  const rest = (cards ?? []).filter((card) => !picked.includes(card.id) && card.label.toLocaleLowerCase("vi").includes(query));

  return (
    <div className="mx-auto max-w-4xl px-5 pt-10 text-ink">
      <p className="font-semibold text-muted">Phần {step}/3</p>
      <h1 className="mt-1 text-balance text-[28px] font-extrabold leading-tight tracking-tight sm:text-[38px]">{title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{hint}</p>

      {picked.length > 0 && (
        <section className="mt-7">
          <h2 className="font-bold">Đã chọn, bấm để bỏ</h2>
          <ol className="mt-3 flex flex-wrap gap-2">
            {picked.map((id, index) => (
              <li key={id}>
                <button type="button" onClick={() => toggle(id)} className="rounded-xl bg-brand-green px-3.5 py-2 text-left font-semibold text-white hover:bg-brand-green-dark">
                  {deck === "values" && `${index + 1}. `}
                  {cards?.find((card) => card.id === id)?.label}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="mt-7 pb-10">
        <label className="block font-bold">
          Tìm trong danh sách
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-2 block h-[52px] w-full max-w-md rounded-xl border-2 border-line px-4 font-normal focus:border-brand-navy focus:outline-none"
          />
        </label>
        <ul className="mt-5 flex flex-wrap gap-2">
          {rest.map((card) => (
            <li key={card.id}>
              <button type="button" onClick={() => toggle(card.id)} className="rounded-xl border-2 border-line px-3.5 py-2 text-left font-semibold hover:border-brand-green">
                {card.label}
              </button>
            </li>
          ))}
        </ul>
        {!cards && !error && <p className="text-muted">Đang tải danh sách...</p>}
        {cards && !rest.length && <p className="text-muted">Không còn {noun} nào khớp.</p>}
      </section>

      <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line bg-white px-5 py-4">
        <p role="status" className={`font-semibold ${error ? "text-red-700" : ""}`}>
          {error || (extra > 0 ? `Đã chọn ${picked.length}/${limit}. Bỏ bớt ${extra} ${noun} để tiếp tục.` : `Đã chọn ${picked.length}/${limit}`)}
        </p>
        <button type="button" onClick={next} disabled={busy || picked.length !== limit} className={`${btn.green} w-full disabled:opacity-50 sm:w-auto`}>
          {busy ? "Đang lưu..." : nextLabel}
        </button>
      </div>
    </div>
  );
}
