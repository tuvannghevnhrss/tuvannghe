"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "off" | "opening" | "on" | "failed";

/** Mở máy ảnh kèm micro một lần và giữ suốt buổi, để không phải xin quyền ở mỗi câu. */
export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("off");
  const current = useRef<MediaStream | null>(null);
  /** Tăng khi tắt hoặc mở lại, để luồng mở xong muộn không bị bỏ quên khi đang bật */
  const turn = useRef(0);

  const release = useCallback(() => {
    turn.current += 1;
    current.current?.getTracks().forEach((track) => track.stop());
    current.current = null;
  }, []);

  const close = useCallback(() => {
    release();
    setStream(null);
    setState("off");
  }, [release]);

  const open = useCallback(async (): Promise<boolean> => {
    release();
    const mine = turn.current;
    setState("opening");
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } });
      if (mine !== turn.current) {
        next.getTracks().forEach((track) => track.stop());
        return false;
      }
      // Rút máy ảnh, thu hồi quyền hoặc ứng dụng khác chiếm mất
      next.getTracks().forEach((track) =>
        track.addEventListener("ended", () => {
          if (current.current !== next) return;
          release();
          setStream(null);
          setState("failed");
        })
      );
      current.current = next;
      setStream(next);
      setState("on");
      return true;
    } catch (error) {
      if (mine !== turn.current) return false;
      console.warn("camera unavailable", error);
      setStream(null);
      setState("failed");
      return false;
    }
  }, [release]);

  useEffect(() => release, [release]);

  return { stream, state, open, close };
}

/** Khách đã cho phép máy ảnh từ trước thì mở luôn được, không hiện hộp hỏi quyền. */
export async function cameraAlreadyAllowed(): Promise<boolean> {
  try {
    const names = ["camera", "microphone"] as unknown as PermissionName[];
    const answers = await Promise.all(names.map((name) => navigator.permissions.query({ name })));
    return answers.every((answer) => answer.state === "granted");
  } catch {
    return false; // trình duyệt không cho hỏi trước
  }
}
