"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CameraIcon, link } from "@/components/interview/Practice";
import { btn } from "@/components/site/ui";
import type { useCamera } from "@/lib/interview/useCamera";

type Camera = ReturnType<typeof useCamera>;
const title = "text-balance text-[29px] font-extrabold leading-tight tracking-tight sm:text-[44px]";

/** Hình trực tiếp, lật như soi gương. `guide`: khung căn khuôn mặt, chỉ hiện trên trang chứ không có trong video. */
export function CameraPreview({ stream, guide = false, className = "" }: { stream: MediaStream | null; guide?: boolean; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current && video.current.srcObject !== stream) video.current.srcObject = stream;
  }, [stream]);
  return (
    <div className={`relative overflow-hidden rounded-xl bg-[#16201a] sm:rounded-2xl ${className}`}>
      <video ref={video} autoPlay muted playsInline aria-label="Hình của bạn" className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
      {guide && stream && (
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
          <path d="M320 34c-52 0-82 38-82 96 0 54 26 102 82 102s82-48 82-102c0-58-30-96-82-96z" stroke="#fff" strokeWidth="3.5" strokeDasharray="9 8" />
        </svg>
      )}
    </div>
  );
}

/** Ô máy ảnh khi chuẩn bị: hình trực tiếp nếu đã bật, còn không thì nút bật. */
export function CameraStage({ camera, className = "" }: { camera: Camera; className?: string }) {
  if (camera.state === "on")
    return (
      <div>
        <CameraPreview stream={camera.stream} guide className={className} />
        <p className="mt-3 text-muted">Căn khuôn mặt vào khung nét đứt. Khung này không có trong video.</p>
      </div>
    );
  return (
    <div className={`grid place-items-center rounded-xl border-2 border-dashed border-line bg-[#f1f3f1] p-6 text-center sm:rounded-2xl ${className}`}>
      <p className="max-w-xs text-muted" role="status">
        {camera.state === "opening" ? "Đang mở máy ảnh. Nếu trình duyệt hỏi, bạn chọn cho phép nhé." : "Hình của bạn sẽ hiện ở đây khi máy ảnh bật."}
      </p>
    </div>
  );
}

const TIPS = [
  { title: "Ánh sáng", text: "Ngồi quay mặt về phía cửa sổ hoặc đèn, đừng để đèn sau lưng." },
  { title: "Khung hình", text: "Đặt máy ngang tầm mắt, thấy từ ngực trở lên." },
  { title: "Chỗ nhìn", text: "Khi nói, nhìn vào ống kính chứ không nhìn hình mình." },
];

function Tips({ heading, items }: { heading: string; items: { title: string; text: string }[] }) {
  return (
    <aside className="self-start rounded-2xl bg-brand-navy-soft p-5 sm:p-7">
      <h2 className="text-xl font-bold sm:text-2xl">{heading}</h2>
      <ul className="mt-1 divide-y divide-[#c5cee6]">
        {items.map((item) => (
          <li key={item.title} className="py-3.5 last:pb-0">
            <b className="block">{item.title}</b>
            {item.text}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Trước buổi phỏng vấn thử: quay hình hay chỉ ghi tiếng. */
export function CameraSetup({ camera, onStart }: { camera: Camera; onStart: (withCamera: boolean) => void }) {
  if (camera.state === "failed") return <CameraFailed camera={camera} onSkip={() => onStart(false)} />;
  const on = camera.state === "on";
  return (
    <div>
      <h1 className={title}>Ghi hình buổi này để tự xem lại?</h1>
      <p className="mt-3 max-w-[640px] text-lg text-muted">Xem lại mình nói là cách nhanh nhất để thấy ánh mắt và dáng ngồi. Bạn cũng có thể chỉ ghi tiếng.</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px] lg:gap-12">
        <div>
          <CameraStage camera={camera} className="aspect-[4/3] sm:aspect-video" />
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => (on ? onStart(true) : void camera.open())} disabled={camera.state === "opening"} className={`${btn.navy} disabled:opacity-60`}>
              <CameraIcon />
              {on ? "Bắt đầu và quay" : "Bật máy ảnh"}
            </button>
            <button type="button" onClick={() => onStart(false)} className={btn.outline}>
              Chỉ ghi tiếng
            </button>
          </div>
        </div>
        <Tips heading="Trước khi bắt đầu" items={TIPS} />
      </div>
      <p className="mt-9 border-t border-line pt-5 text-muted">Video chỉ lưu trên máy của bạn, chúng tôi không nhận được. Chúng tôi chỉ nhận phần tiếng để AI góp ý nội dung.</p>
    </div>
  );
}

const CAMERA_FIXES = [
  { title: "Cho phép máy ảnh và micro", text: "Bấm biểu tượng cạnh địa chỉ trang, rồi chọn cho phép cả hai." },
  { title: "Đóng ứng dụng khác", text: "Zoom, Meet hoặc Teams có thể đang dùng máy ảnh." },
];

export function CameraFailed({ camera, onSkip }: { camera: Camera; onSkip: () => void }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_400px] lg:gap-12">
      <div>
        <h1 className={title}>Chưa bật được máy ảnh</h1>
        <p className="mt-3 max-w-[560px] text-lg text-muted">Bạn vẫn phỏng vấn được bình thường, nhưng sẽ không có video để xem lại.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={onSkip} className={btn.navy}>
            Tiếp tục, chỉ ghi tiếng
          </button>
          <button type="button" onClick={() => void camera.open()} className={btn.outline}>
            Thử bật lại
          </button>
        </div>
      </div>
      <Tips heading="Nếu muốn quay" items={CAMERA_FIXES} />
    </div>
  );
}

/** Câu hỏi bên trái, hình của khách bên phải. Không quay thì chỉ có cột nội dung. */
export function WithSelfView({ stream, filming, children }: { stream: MediaStream | null; filming: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  if (!stream) return <div className="mx-auto max-w-[820px]">{children}</div>;
  return (
    <div className="grid items-start gap-7 lg:grid-cols-[1fr_440px] lg:gap-14">
      <div className={filming ? "order-last lg:order-none" : ""}>{children}</div>
      <div>
        <div className="relative">
          <CameraPreview stream={stream} className={`aspect-[4/3] sm:aspect-video ${hidden ? "invisible" : ""}`} />
          {hidden && <p className="absolute inset-0 grid place-items-center rounded-2xl bg-[#f1f3f1] p-6 text-center text-muted">Đang ẩn hình. Máy ảnh vẫn quay khi bạn trả lời.</p>}
          {filming && <span className="absolute left-3.5 top-3.5 rounded-lg bg-red-700 px-3 py-1 text-[15px] font-bold text-white">Đang quay</span>}
        </div>
        <p className="mt-3 flex flex-wrap justify-between gap-x-5 gap-y-1 text-muted">
          Nhìn vào ống kính khi nói
          <button type="button" onClick={() => setHidden(!hidden)} className={link}>
            {hidden ? "Hiện hình của tôi" : "Ẩn hình của tôi"}
          </button>
        </p>
      </div>
    </div>
  );
}
