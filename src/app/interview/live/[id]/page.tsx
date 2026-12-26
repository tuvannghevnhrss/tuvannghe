"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CameraSetup, WithSelfView } from "@/components/interview/Camera";
import FocusBar from "@/components/interview/FocusBar";
import { CameraIcon, link, MicIcon, RecordingView, TypingView } from "@/components/interview/Practice";
import { btn, Wrap } from "@/components/site/ui";
import { GUIDES } from "@/lib/interview/guides";
import { readLive, saveLive, type LiveSession, type LiveTurn } from "@/lib/interview/live";
import { cameraAlreadyAllowed, useCamera } from "@/lib/interview/useCamera";
import { useRecorder, type Recording } from "@/lib/interview/useRecorder";
import { saveTake } from "@/lib/interview/videos";

type View = "setup" | "ready" | "typing" | "working" | "failed" | "finishing" | "finish_failed";
type Answer = { text: string } | Recording;

const NO_MIC = "Trang chưa dùng được micro. Bạn cho phép micro trong trình duyệt, hoặc gõ câu trả lời.";
const NO_SPEECH = "Chưa nghe rõ câu trả lời. Bạn thử nói gần micro hơn, hoặc gõ câu trả lời.";
const VIDEO_NOT_SAVED = "Video của câu vừa rồi chưa lưu được, có thể máy đã hết chỗ. Buổi phỏng vấn vẫn tiếp tục bình thường.";
const CAMERA_LOST = "Máy ảnh đang tắt nên các câu tiếp theo chỉ ghi tiếng.";
const heading = "text-balance text-[27px] font-extrabold leading-tight tracking-tight sm:text-[38px]";

/** Đọc câu hỏi bằng giọng đã tạo, nếu không có thì dùng giọng tiếng Việt của thiết bị. */
function useQuestionVoice() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = useCallback(() => {
    audio.current?.pause();
    window.speechSynthesis?.cancel();
  }, []);
  const play = useCallback(
    (turn: LiveTurn) => {
      stop();
      const speak = () => {
        const voice = window.speechSynthesis?.getVoices().find((item) => item.lang.toLowerCase().startsWith("vi"));
        if (!voice) return;
        const words = new SpeechSynthesisUtterance(turn.question);
        words.voice = voice;
        words.lang = voice.lang;
        window.speechSynthesis.speak(words);
      };
      if (!turn.audio_base64) return speak();
      audio.current = new Audio(`data:${turn.audio_mime};base64,${turn.audio_base64}`);
      // Trình duyệt chặn tự phát thì người dùng bấm "Nghe lại câu hỏi"
      audio.current.play().catch((error) => console.warn("question audio blocked", error));
    },
    [stop]
  );
  useEffect(() => stop, [stop]);
  return { play, stop };
}

export default function LiveInterviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [session, setSession] = useState<LiveSession | null>(null);
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState<View>("ready");
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef<Answer | null>(null);
  const { play, stop } = useQuestionVoice();
  const camera = useCamera();
  const { open: openCamera } = camera;

  useEffect(() => {
    const saved = readLive(id);
    if (!saved) return setMissing(true);
    setSession(saved);
    if (!saved.turn) return setView("finish_failed");
    if (saved.camera === undefined && !saved.answers.length) {
      setView("setup");
      void cameraAlreadyAllowed().then((allowed) => allowed && openCamera());
    } else if (saved.camera) {
      void openCamera(); // tải lại trang giữa buổi
    }
  }, [id, openCamera]);

  const turn = session?.turn ?? null;
  const asked = view !== "setup";
  useEffect(() => {
    if (turn && asked) play(turn);
  }, [turn, asked, play]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [turn, view]);

  const update = (next: LiveSession) => {
    saveLive(id, next);
    setSession(next);
  };

  const begin = (withCamera: boolean) => {
    if (!session) return;
    if (!withCamera) camera.close();
    update({ ...session, camera: withCamera });
    setView("ready");
  };

  const finish = async (current: LiveSession) => {
    recorder.cancel();
    camera.close();
    stop();
    if (!current.answers.length) return router.push("/interview/module-2");
    setNotice("");
    setView("finishing");
    try {
      const res = await fetch(`/api/interview/live/${id}/complete`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      router.push(`/interview/results/${json.result_id}`);
    } catch (error) {
      console.error("mock interview review failed", error);
      setView("finish_failed");
    }
  };

  const send = async (answer: Answer) => {
    if (!session?.turn) return;
    pending.current = answer;
    setNotice("");
    setView("working");
    try {
      const form = new FormData();
      form.append("turn_order", String(session.turn.order));
      if ("text" in answer) {
        form.append("answer_text", answer.text);
      } else {
        form.append("audio", answer.blob, answer.blob.type.includes("mp4") ? "answer.mp4" : "answer.webm");
        form.append("duration_seconds", String(answer.seconds));
      }
      const res = await fetch(`/api/interview/live/${id}/turn`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);

      pending.current = null;
      setDraft("");
      if ("video" in answer && answer.video) {
        const take = { sessionId: id, index: session.turn.order, seconds: answer.seconds, video: answer.video };
        await saveTake(take).catch((error) => {
          console.warn("video not saved", error);
          setNotice(VIDEO_NOT_SAVED);
        });
      }
      const next: LiveSession = {
        ...session,
        turn: json.next_turn,
        answers: [...session.answers, { question: session.turn.question, transcript: json.transcript, seconds: "text" in answer ? null : answer.seconds }],
      };
      update(next);
      if (json.session_complete) return void finish(next);
      setView("ready");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "QUOTA_EXCEEDED") return router.push("/pricing?reason=quota");
      if (code === "NO_SPEECH") {
        setNotice(NO_SPEECH);
        setView("text" in answer ? "typing" : "ready");
        return;
      }
      console.error("mock interview turn failed", error);
      setView("failed");
    }
  };

  const recorder = useRecorder((recording) => void send(recording));

  const record = async () => {
    stop();
    setNotice("");
    setView("ready");
    if (!(await recorder.start(camera.stream))) setNotice(NO_MIC);
  };

  /** AI chưa góp ý được: vẫn cho xem lại lời đã nói. */
  const openAnswers = () => {
    router.push(`/interview/results/${id}`);
  };

  if (missing)
    return (
      <Wrap className="py-16">
        <h1 className={heading}>Không mở lại được buổi này</h1>
        <p className="mb-7 mt-3 text-lg text-muted">Buổi phỏng vấn thử chỉ tiếp tục được trên trình duyệt đã bắt đầu.</p>
        <Link href="/interview/module-2" className={btn.navy}>
          Mở buổi mới
        </Link>
      </Wrap>
    );
  if (!session)
    return (
      <Wrap className="py-16">
        <p role="status" className="text-lg text-muted">
          Đang mở buổi phỏng vấn...
        </p>
      </Wrap>
    );

  const { answers, totalTurns } = session;
  const last = answers[answers.length - 1];
  const step = Math.min(answers.length + 1, totalTurns);
  const waiting = view === "working" || view === "finishing";

  if (view === "setup")
    return (
      <>
        <FocusBar step={0} total={0} done={[]}>
          <Link href="/interview/module-2" className={link}>
            Thoát
          </Link>
        </FocusBar>
        <Wrap className="py-8 sm:py-12">
          <CameraSetup camera={camera} onStart={begin} />
        </Wrap>
      </>
    );

  const filming = recorder.recording && Boolean(camera.stream);
  const answering = Boolean(turn) && (view === "ready" || view === "typing");

  return (
    <>
      <FocusBar step={step} total={totalTurns} done={answers.map(() => true)}>
        <button type="button" onClick={() => void finish(session)} disabled={waiting} className={`${link} whitespace-nowrap text-[15px] disabled:opacity-50 sm:text-base`}>
          Kết thúc sớm
        </button>
      </FocusBar>
      <Wrap className="py-8 sm:py-12">
        <WithSelfView stream={answering ? camera.stream : null} filming={filming}>
          {answering && session.camera && camera.state === "failed" && (
            <p role="alert" className="mb-6 rounded-xl bg-[#fff4cf] px-5 py-3.5 font-semibold">
              {CAMERA_LOST}{" "}
              <button type="button" onClick={() => void openCamera()} disabled={recorder.recording} className={link}>
                Bật lại
              </button>
            </p>
          )}
          {notice && (
            <p role="alert" className="mb-6 rounded-xl bg-[#fff4cf] px-5 py-3.5 font-semibold">
              {notice}
            </p>
          )}

          {waiting && (
            <div role="status" className="py-10">
              <h1 className={heading}>{view === "finishing" ? "Đang gom góp ý cho cả buổi" : "Người phỏng vấn đang nghe câu trả lời"}</h1>
              <p className="mt-3 text-lg text-muted">Thường mất khoảng 10 đến 20 giây.</p>
              <div className="mt-7 h-2 max-w-md animate-pulse rounded-full bg-brand-navy" aria-hidden />
            </div>
          )}

          {view === "finish_failed" && (
            <div>
              <h1 className={heading}>Chưa góp ý được buổi này</h1>
              <p className="mt-3 text-lg text-muted">Hệ thống đang gặp lỗi, không phải do bạn. Các câu trả lời vẫn còn, bạn thử lại sau ít phút nhé.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => void finish(session)} className={btn.navy}>
                  Thử lại
                </button>
                <button type="button" onClick={openAnswers} className={btn.outline}>
                  Xem lại câu trả lời
                </button>
              </div>
            </div>
          )}

          {view === "failed" && (
            <div>
              <h1 className={heading}>Chưa gửi được câu trả lời</h1>
              <p className="mt-3 text-lg text-muted">Hệ thống đang gặp lỗi, không phải do bạn. Câu trả lời vẫn còn ở trang này.</p>
              {pending.current && "url" in pending.current && <audio controls src={pending.current.url} className="mt-6 h-11 w-full max-w-[480px]" />}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => pending.current && void send(pending.current)} className={btn.navy}>
                  Gửi lại
                </button>
                <button type="button" onClick={() => setView("ready")} className={btn.outline}>
                  Trả lời lại câu này
                </button>
              </div>
            </div>
          )}

          {turn && (view === "ready" || view === "typing") && (
            <>
              {last && !recorder.recording && (
                <section className="mb-9">
                  <h2 className="text-muted">Bạn vừa trả lời</h2>
                  <blockquote className="mt-2 rounded-xl bg-[#f1f3f1] px-5 py-4">“{last.transcript}”</blockquote>
                </section>
              )}
              <p className="font-bold text-brand-navy">{last ? "Người phỏng vấn hỏi tiếp" : "Người phỏng vấn mở đầu"}</p>
              <h1 className={`mt-2 ${recorder.recording ? "text-xl font-bold sm:text-2xl" : heading}`}>{turn.question}</h1>
              {recorder.recording ? (
                <RecordingView seconds={recorder.seconds} target={GUIDES.general.target} filming={filming} onStop={recorder.stop} onRestart={record} />
              ) : view === "typing" ? (
                <TypingView submit="Gửi câu trả lời" value={draft} onChange={setDraft} onSend={() => void send({ text: draft })} onCancel={() => setView("ready")} />
              ) : (
                <>
                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <button type="button" onClick={record} className={btn.navy}>
                      {camera.stream ? <CameraIcon /> : <MicIcon />}
                      Trả lời
                    </button>
                    <button type="button" onClick={() => play(turn)} className={btn.outline}>
                      Nghe lại câu hỏi
                    </button>
                  </div>
                  <button type="button" onClick={() => setView("typing")} className={`${link} mt-5`}>
                    Gõ câu trả lời
                  </button>
                </>
              )}
              <p className="mt-9 border-t border-line pt-5 text-muted">Góp ý được gom lại ở cuối buổi, để bạn giữ mạch nói như khi phỏng vấn thật.</p>
            </>
          )}
        </WithSelfView>
      </Wrap>
    </>
  );
}
