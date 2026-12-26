"use client";

import { useEffect, useRef, useState } from "react";
import { link } from "@/components/interview/Practice";
import { improved, SELF_CHECK, type SelfCheck } from "@/lib/interview/selfCheck";
import type { Take } from "@/lib/interview/videos";

function useBlobUrl(blob: Blob) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function TakePlayer({ take, label, className = "" }: { take: Take; label: string; className?: string }) {
  const url = useBlobUrl(take.video);
  const measuring = useRef(false);
  if (!url) return <div className={`rounded-xl bg-[#16201a] sm:rounded-2xl ${className}`} />;
  return (
    <video
      src={url}
      controls
      playsInline
      preload="metadata"
      aria-label={label}
      className={`w-full rounded-xl bg-[#16201a] object-contain sm:rounded-2xl ${className}`}
      // Tệp do trình duyệt quay thường thiếu độ dài nên không tua được; nhảy tới cuối một lần để trình duyệt tự tính
      onLoadedMetadata={(event) => {
        if (Number.isFinite(event.currentTarget.duration)) return;
        measuring.current = true;
        event.currentTarget.currentTime = 1e7;
      }}
      onTimeUpdate={(event) => {
        if (!measuring.current) return;
        measuring.current = false;
        event.currentTarget.currentTime = 0;
      }}
    />
  );
}

/** Tải về hoặc xóa một video. Xóa phải bấm hai lần vì không lấy lại được. */
export function TakeActions({ take, name, onDelete }: { take: Take; name: string; onDelete: () => void }) {
  const url = useBlobUrl(take.video);
  const [asking, setAsking] = useState(false);
  return (
    <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
      <a href={url || undefined} download={`${name}.${take.video.type.includes("mp4") ? "mp4" : "webm"}`} className={link}>
        Tải video về máy
      </a>
      {asking ? (
        <>
          <span>Xóa hẳn video này?</span>
          <button type="button" onClick={onDelete} className="font-semibold text-red-700 underline underline-offset-4">
            Xóa
          </button>
          <button type="button" onClick={() => setAsking(false)} className={link}>
            Giữ lại
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={link}>
          Xóa video
        </button>
      )}
    </p>
  );
}

type CheckProps = { value?: SelfCheck; before?: SelfCheck; compare?: boolean; onChange: (value: SelfCheck) => void };

/** Khách tự chấm ánh mắt, dáng ngồi, tốc độ nói. `compare`: hiện kèm điều đã chấm ở lần trước. */
export function SelfCheckForm({ value, before, compare = false, onChange }: CheckProps) {
  return (
    <div>
      {SELF_CHECK.map((item) => (
        <fieldset key={item.key} className={`border-t border-line py-3.5 ${compare ? "grid gap-x-8 gap-y-2 md:grid-cols-2" : ""}`}>
          <legend className="sr-only">{item.ask}</legend>
          {compare ? (
            <p className="self-center">
              <b>{item.label}</b>
              <span className="block text-muted">Lần trước: {before?.[item.key] === undefined ? "chưa tự chấm" : item.options[before[item.key]!].toLowerCase()}</span>
            </p>
          ) : (
            <b className="mb-2 block" aria-hidden>
              {item.ask}
            </b>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {item.options.map((option, index) => {
              const chosen = value?.[item.key] === index;
              const color = !chosen ? "border-line hover:border-brand-navy" : improved(item.key, before, value) ? "border-brand-green bg-brand-green text-white" : "border-brand-navy bg-brand-navy text-white";
              return (
                <label key={option} className={`cursor-pointer rounded-[10px] border-2 px-3.5 py-1.5 font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-navy ${color}`}>
                  <input type="radio" name={`${item.key}${compare ? "-moi" : ""}`} checked={chosen} onChange={() => onChange({ ...value, [item.key]: index })} className="sr-only" />
                  {option}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
