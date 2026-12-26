"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** `video` chỉ có khi quay bằng máy ảnh, và không gửi lên máy chủ. */
export type Recording = { blob: Blob; seconds: number; url: string; video?: Blob };

/** Tự dừng sau 3 phút: dài hơn mức nên nói, và giữ tệp đủ nhỏ để gửi. */
const MAX_SECONDS = 180;

const AUDIO_TYPES = ["audio/webm", "audio/mp4"];
/** mp4 trước, vì tải về thì máy nào cũng mở được */
const VIDEO_TYPES = ["video/mp4;codecs=avc1.64001F,mp4a.40.2", "video/mp4;codecs=avc1.64001F,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];

const supported = (types: string[]) => types.find((type) => MediaRecorder.isTypeSupported(type));

/** Bắt đầu ghi một luồng; `file` xong khi máy ghi dừng. */
function capture(stream: MediaStream, types: string[], options: MediaRecorderOptions) {
  const mimeType = supported(types);
  const recorder = new MediaRecorder(stream, { ...options, mimeType });
  const chunks: Blob[] = [];
  const file = new Promise<Blob>((resolve) => {
    recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
    recorder.onstop = () => resolve(new Blob(chunks, { type: (recorder.mimeType || mimeType || "").split(";")[0] }));
  });
  recorder.start();
  return { recorder, file };
}

/** Quay hình không được thì vẫn ghi tiếng như thường. */
function captureVideo(stream: MediaStream) {
  try {
    return capture(stream, VIDEO_TYPES, { videoBitsPerSecond: 1_000_000, audioBitsPerSecond: 64_000 });
  } catch (error) {
    console.warn("video recording unavailable", error);
    return null;
  }
}

/** Ghi âm một câu trả lời. `onDone` nhận bản ghi khi người dùng nói xong hoặc hết giờ. */
export function useRecorder(onDone: (recording: Recording) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorders = useRef<MediaRecorder[]>([]);
  /** Micro mở riêng cho lần ghi này; máy ảnh thì do useCamera giữ và tắt */
  const microphone = useRef<MediaStream | null>(null);
  const urls = useRef<string[]>([]);
  const startedAt = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;
  /** Tăng khi hủy, để bản ghi của lần trước không được gửi đi */
  const turn = useRef(0);

  const release = useCallback(() => {
    recorders.current.forEach((item) => item.state !== "inactive" && item.stop());
    recorders.current = [];
    microphone.current?.getTracks().forEach((track) => track.stop());
    microphone.current = null;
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

  /** `camera` là luồng máy ảnh kèm micro đang mở, nếu muốn quay. Trả về false nếu không dùng được micro. */
  const start = useCallback(async (camera?: MediaStream | null): Promise<boolean> => {
    cancel();
    const mine = turn.current;
    try {
      const stream = camera ?? (await navigator.mediaDevices.getUserMedia({ audio: true }));
      if (mine !== turn.current) {
        if (!camera) stream.getTracks().forEach((track) => track.stop());
        return true;
      }
      if (!camera) microphone.current = stream;
      // Máy chủ chỉ nhận tệp tiếng, nên ghi tiếng và hình thành hai tệp riêng
      const audio = capture(new MediaStream(stream.getAudioTracks()), AUDIO_TYPES, { audioBitsPerSecond: 48_000 });
      recorders.current = [audio.recorder];
      const video = camera ? captureVideo(camera) : null;
      if (video) recorders.current.push(video.recorder);
      startedAt.current = Date.now();
      audio.recorder.addEventListener("stop", () => {
        // Micro hoặc máy ảnh bị ngắt giữa chừng: dừng hẳn và gửi phần đã nói
        if (mine === turn.current) stop();
        const seconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        void Promise.all([audio.file, video?.file]).then(([blob, picture]) => {
          if (mine !== turn.current) return;
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          done.current({ blob, url, seconds, video: picture?.size ? picture : undefined });
        });
      });
      setSeconds(0);
      setRecording(true);
      return true;
    } catch (error) {
      console.error("microphone unavailable", error);
      return false;
    }
  }, [cancel, stop]);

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
