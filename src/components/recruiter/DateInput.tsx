"use client";

/**
 * Ô nhập ngày và giờ hiển thị cố định dd/mm/yyyy và HH:mm (24 giờ), không theo ngôn ngữ trình duyệt.
 * Giá trị vào/ra là YYYY-MM-DD và HH:mm. Đây là nơi duy nhất trong phân hệ được dùng input type="date".
 */
import { CalendarDaysIcon } from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import { formatDateInput, formatTimeInput, parseDateInput, parseTimeInput, type Parsed } from "@/lib/recruiter/dateInput";
import { inputClass } from "./ui";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/** Gõ tới đâu báo giá trị hợp lệ tới đó; chỉ báo lỗi khi rời ô. */
function useTypedValue(value: string, onChange: (v: string) => void, parse: (t: string) => Parsed, format: (v: string) => string) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [touched, setTouched] = useState(false);

  const parsed = parse(text);
  return {
    shown: typing ? text : format(value),
    error: typing && touched && !parsed.ok && parsed.reason === "invalid",
    change(next: string) {
      setText(next);
      setTyping(true);
      setTouched(false);
      const result = parse(next);
      if (result.ok) onChange(result.value);
      else if (result.reason === "empty") onChange("");
    },
    stop() {
      setTyping(false);
    },
    blur() {
      setTouched(true);
      // hợp lệ hoặc để trống thì về dạng chuẩn; sai thì giữ nguyên chữ đã gõ kèm báo lỗi
      if (parsed.ok || parsed.reason === "empty") setTyping(false);
    },
  };
}

export function DateInput({ value, onChange, placeholder = "dd/mm/yyyy" }: Props) {
  const field = useTypedValue(value, onChange, parseDateInput, formatDateInput);
  const picker = useRef<HTMLInputElement>(null);

  function openPicker() {
    const el = picker.current;
    if (!el) return;
    if (typeof el.showPicker === "function") el.showPicker();
    else el.click();
  }

  return (
    <>
      <span className="relative block">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          className={`${inputClass} pr-9`}
          value={field.shown}
          aria-invalid={field.error}
          onChange={(e) => field.change(e.target.value)}
          onBlur={field.blur}
        />
        <button
          type="button"
          aria-label="Chọn ngày từ lịch"
          onClick={openPicker}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-blue-700"
        >
          <CalendarDaysIcon className="h-5 w-5" aria-hidden />
        </button>
        {/* chỉ để mở lịch của trình duyệt; giá trị hiển thị luôn lấy từ ô chữ ở trên */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            field.stop();
          }}
        />
      </span>
      {field.error && <span role="alert" className="text-red-700">Ngày không hợp lệ (gõ dd/mm/yyyy, ví dụ 08/12/2026).</span>}
    </>
  );
}

export function TimeInput({ value, onChange, placeholder = "HH:mm" }: Props) {
  const field = useTypedValue(value, onChange, parseTimeInput, formatTimeInput);
  return (
    <>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        className={inputClass}
        value={field.shown}
        aria-invalid={field.error}
        onChange={(e) => field.change(e.target.value)}
        onBlur={field.blur}
      />
      {field.error && <span role="alert" className="text-red-700">Giờ không hợp lệ (24 giờ, ví dụ 14:30).</span>}
    </>
  );
}
