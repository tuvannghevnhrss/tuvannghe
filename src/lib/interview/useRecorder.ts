"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Recording = { blob: Blob; seconds: number; url: string };

/** Tự dừng sau 3 phút: dài hơn mức nên nói, và giữ tệp đủ nhỏ để gửi. */
const MAX_SECONDS = 180;

/** Ghi âm một câu trả lời. `onDone` nhận bản ghi khi người dùng nói xong hoặc hết giờ. */
export function useRecorder(onDone: (recording: Recording) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const urls = useRef<string[]>([]);
  const startedAt = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;
  /** Tăng khi hủy, để bản ghi của lần trước không được gửi đi */
  const turn = useRef(0);

  const release = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
  }, []);

  const cancel = useCallback(() => {
    turn.current += 1;
    release();
    setRecording(false);
  }, [release]);

  const stop = useCallback(() => {
    release();
    setRecording(false);
  }, [release]);

  /** Trả về false nếu không dùng được micro. */
  const start = useCallback(async (): Promise<boolean> => {
    cancel();
    const mine = turn.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== turn.current) {
        stream.getTracks().forEach((track) => track.stop());
        return true;
      }
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const next = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48_000 });
      const chunks: Blob[] = [];
      next.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
      next.onstop = () => {
        if (mine !== turn.current) return;
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        done.current({ blob, url, seconds: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)) });
      };
      recorder.current = next;
      startedAt.current = Date.now();
      setSeconds(0);
      next.start();
      setRecording(true);
      return true;
    } catch (error) {
      console.error("microphone unavailable", error);
      return false;
    }
  }, [cancel]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS) stop();
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording, stop]);

  useEffect(
    () => () => {
      turn.current += 1;
      release();
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [release]
  );

  return { recording, seconds, start, stop, cancel };
}
