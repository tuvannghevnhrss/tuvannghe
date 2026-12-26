"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CameraFailed, CameraStage, WithSelfView } from "@/components/interview/Camera";
import FocusBar from "@/components/interview/FocusBar";
import { CameraIcon, link, MicIcon, RecordingView, Transcript } from "@/components/interview/Practice";
import { SelfCheckForm, TakePlayer } from "@/components/interview/Takes";
import { btn, Wrap } from "@/components/site/ui";
import { GUIDES, inWords } from "@/lib/interview/guides";
import { gainedParts, hasReview, isReady, missingParts, weakest } from "@/lib/interview/review";
import { firstFix, type SelfCheck } from "@/lib/interview/selfCheck";
import type { InterviewAnswerReview, InterviewResultPayload } from "@/lib/interview/types";
import { cameraAlreadyAllowed, useCamera } from "@/lib/interview/useCamera";
import { useRecorder, type Recording } from "@/lib/interview/useRecorder";
import { listTakes, saveTake, takesOf, updateTake, type Take } from "@/lib/interview/videos";

type View = "ready" | "working" | "failed" | "compare";
/** Một lần trả lời; `take` chỉ có khi lần đó có video trên máy này. */
type Attempt = { review: InterviewAnswerReview; take?: Take };

const heading = "text-balance text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]";
const NOTICES: Record<string, string> = {
  NO_MIC: "Trang chưa dùng được micro. Bạn cho phép micro trong trình duyệt rồi thử lại.",
  NO_SPEECH: "Chưa nghe rõ câu trả lời. Bạn thử nói gần micro hơn. Lần này không bị tính.",
  RETAKE_LIMIT: "Bạn đã dùng hết số lần trả lời lại của buổi này.",
  VIDEO_NOT_SAVED: "Video này chưa lưu được, có thể máy đã hết chỗ. Bạn vẫn xem được ở đây, nhưng sẽ mất khi rời trang.",
};

export default function RetakePage() {
  return (
    <Suspense>
      <Retake />
    </Suspense>
  );
}

function Retake() {
  const params = useSearchParams();
  const cau = params.get("cau") ?? "";
  // Sang câu khác là làm lại từ đầu, không giữ trạng thái của câu trước
  return <RetakeQuestion key={cau} index={Number(cau) - 1} startWithCompare={params.get("xem") === "so-sanh"} />;
}

function RetakeQuestion({ index, startWithCompare }: { index: number; startWithCompare: boolean }) {
  const { id } = useParams<{ id: string }>();
  const resultHref = `/interview/results/${id}`;

  const [result, setResult] = useState<InterviewResultPayload | null>(null);
  const [loadError, setLoadError] = useState("");
  const [left, setLeft] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [view, setView] = useState<View>("ready");
  const [notice, setNotice] = useState("");
  const [audioOnly, setAudioOnly] = useState(false);
  const pending = useRef<Recording | null>(null);
  const camera = useCamera();
  const { open: openCamera } = camera;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await fetch(`/api/interview/results/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      const loaded = json as InterviewResultPayload;
      const answer = loaded.answers?.[index];
      if (loaded.retakesLeft === undefined || !answer || !hasReview(answer)) throw new Error("RESULT_NOT_FOUND");
      const takes = takesOf(await listTakes(id).catch(() => []), index);
      const allowed = await cameraAlreadyAllowed();
      if (!alive) return;

      const newest = takes.at(-1);
      const before = takes.at(-2);
      const comparing = startWithCompare && newest && before?.review;
      setAttempts([...(comparing ? [{ review: before.review!, take: before }] : []), { review: answer, take: newest }]);
      setLeft(loaded.retakesLeft);
      setResult(loaded);
      if (comparing) setView("compare");
      else if (allowed && loaded.retakesLeft > 0) void openCamera();
    };
    load().catch((error) => {
      console.error("open retake failed", error);
      if (alive) setLoadError(error instanceof Error && error.message ? error.message : "FAILED");
    });
    return () => {
      alive = false;
    };
  }, [id, index, startWithCompare, openCamera]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  const latest = attempts.at(-1);
  const previous = attempts.at(-2);

  const send = async (recording: Recording) => {
    if (!latest) return;
    pending.current = recording;
    setNotice("");
    setView("working");
    try {
      const form = new FormData();
      form.append("answer_index", String(index));
      form.append("audio", recording.blob, recording.blob.type.includes("mp4") ? "answer.mp4" : "answer.webm");
      form.append("duration_seconds", String(recording.seconds));
      const res = await fetch(`/api/interview/live/${id}/retake`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      pending.current = null;
      const review = json.review as InterviewAnswerReview;
      setLeft(json.retakes_left);

      let take: Take | undefined;
      if (recording.video) {
        const unsaved = { sessionId: id, index, seconds: recording.seconds, video: recording.video, review };
        try {
          // Máy chủ chỉ giữ góp ý mới nhất, nên ghi góp ý cũ cạnh video cũ để còn so sánh
          if (latest.take) await updateTake(latest.take.id, { review: latest.review });
          take = await saveTake(unsaved);
        } catch (error) {
          console.warn("video not saved", error);
          setNotice("VIDEO_NOT_SAVED");
          take = { ...unsaved, id: -1 };
        }
      }
      setResult((now) => now && { ...now, answers: now.answers?.map((answer, at) => (at === index ? review : answer)) });
      setAttempts([latest, { review, take }]);
      camera.close();
      setView("compare");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "NO_SPEECH" || code === "RETAKE_LIMIT") {
        pending.current = null;
        if (code === "RETAKE_LIMIT") setLeft(0);
        setNotice(code);
        return setView("ready");
      }
      console.error("retake failed", error);
      setView("failed");
    }
  };

  const recorder = useRecorder((recording) => void send(recording));
  const record = async () => {
    setNotice("");
    if (!(await recorder.start(camera.stream))) setNotice("NO_MIC");
  };

  const again = () => {
    setAttempts((all) => all.slice(-1));
    setNotice("");
    setView("ready");
    if (!audioOnly) void openCamera();
  };

  const check = (take: Take, value: SelfCheck) => {
    setAttempts((all) => all.map((attempt) => (attempt.take?.id === take.id ? { ...attempt, take: { ...attempt.take, check: value } } : attempt)));
    if (take.id > 0) updateTake(take.id, { check: value }).catch((error) => console.warn("self check not saved", error));
  };

  const bar = (
    <FocusBar step={0} total={0} done={[]}>
      <Link href={resultHref} className={link}>
        Về kết quả
      </Link>
    </FocusBar>
  );

  if (loadError) {
    const login = loadError === "AUTH_REQUIRED";
    return (
      <>
        {bar}
        <Wrap className="py-16">
          <h1 className={heading}>{login ? "Đăng nhập để trả lời lại" : "Chưa mở được câu này"}</h1>
          <p className="mb-7 mt-3 text-lg text-muted">{login ? "Buổi phỏng vấn được lưu trong tài khoản của bạn." : "Bạn về trang kết quả rồi chọn lại câu nhé."}</p>
          <Link href={login ? `/signup?redirectedFrom=${encodeURIComponent(resultHref)}` : resultHref} className={btn.navy}>
            {login ? "Đăng nhập" : "Về kết quả"}
          </Link>
        </Wrap>
      </>
    );
  }
  if (!result || !latest)
    return (
      <Wrap className="py-16">
        <p role="status" className="text-lg text-muted">
          Đang mở câu hỏi...
        </p>
      </Wrap>
    );

  const alert = notice && (
    <p role="alert" className="mb-6 rounded-xl bg-[#fff4cf] px-5 py-3.5 font-semibold">
      {NOTICES[notice]}
    </p>
  );
  const page = (children: React.ReactNode) => (
    <>
      {bar}
      <Wrap className="py-8 sm:py-12">
        {alert}
        {children}
      </Wrap>
    </>
  );

  if (view === "working")
    return page(
      <div role="status" className="py-10">
        <h1 className={heading}>Đang xem câu trả lời mới của bạn</h1>
        <p className="mt-3 text-lg text-muted">Thường mất khoảng 10 đến 20 giây.</p>
        <div className="mt-7 h-2 max-w-md animate-pulse rounded-full bg-brand-navy" aria-hidden />
      </div>
    );

  if (view === "failed")
    return page(
      <>
        <h1 className={heading}>Chưa góp ý được lần này</h1>
        <p className="mt-3 max-w-[640px] text-lg text-muted">Hệ thống đang gặp lỗi, không phải do bạn. Lần này không bị tính, và câu trả lời vẫn còn ở trang này.</p>
        {pending.current && <audio controls src={pending.current.url} className="mt-6 h-11 w-full max-w-[480px]" />}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={() => pending.current && void send(pending.current)} className={btn.navy}>
            Gửi lại
          </button>
          <button type="button" onClick={() => setView("ready")} className={btn.outline}>
            Trả lời lại từ đầu
          </button>
        </div>
      </>
    );

  if (view === "compare" && previous) {
    const others = (result.answers ?? []).map((answer, at) => (at === index ? { ...answer, parts: [] } : answer));
    return page(<Compare question={`Câu ${index + 1}. ${latest.review.question}`} before={previous} after={latest} left={left} next={left > 0 ? weakest(others) : -1} resultHref={resultHref} retakeHref={`/interview/live/${id}/retake`} onAgain={again} onCheck={check} />);
  }

  if (left < 1)
    return page(
      <>
        <h1 className={heading}>Bạn đã dùng hết số lần trả lời lại</h1>
        <p className="mb-7 mt-3 text-lg text-muted">Bạn mở buổi phỏng vấn thử mới để luyện tiếp nhé.</p>
        <Link href={resultHref} className={btn.navy}>
          Về kết quả
        </Link>
      </>
    );

  if (camera.state === "failed" && !audioOnly && !recorder.recording) return page(<CameraFailed camera={camera} onSkip={() => setAudioOnly(true)} />);

  const { question } = latest.review;
  const filming = recorder.recording && Boolean(camera.stream);
  if (recorder.recording)
    return page(
      <WithSelfView stream={camera.stream} filming={filming}>
        <h1 className="text-xl font-bold sm:text-2xl">{question}</h1>
        <RecordingView seconds={recorder.seconds} target={GUIDES.general.target} filming={filming} onStop={recorder.stop} onRestart={record} />
      </WithSelfView>
    );

  const fix = firstFix(latest.take?.check);
  const reminders = [...missingParts(latest.review).slice(0, fix ? 2 : 3).map((part) => ({ title: part.title, note: part.note })), ...(fix ? [fix] : [])];
  const cameraOn = camera.state === "on";
  return page(
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_480px] lg:gap-14">
      <div>
        <p className="text-muted">Câu {index + 1}, trả lời lại</p>
        <h1 className="mt-1.5 text-balance text-[27px] font-extrabold leading-tight tracking-tight sm:text-[36px]">{question}</h1>
        {reminders.length > 0 && (
          <>
            <h2 className="mb-2 mt-7 text-lg font-bold">Lần này chỉ cần nhớ {inWords(reminders.length)} điều</h2>
            <ol>
              {reminders.map((item, at) => (
                <li key={item.title} className="flex gap-4 border-t border-line py-3">
                  <b className="w-3 shrink-0 text-brand-navy">{at + 1}</b>
                  <div>
                    <b>{item.title}</b>
                    {item.note && <p className="text-muted">{item.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          {cameraOn || audioOnly ? (
            <button type="button" onClick={record} className={btn.navy}>
              {cameraOn ? <CameraIcon /> : <MicIcon />}
              {cameraOn ? "Bắt đầu quay" : "Bắt đầu trả lời"}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => void openCamera()} disabled={camera.state === "opening"} className={`${btn.navy} disabled:opacity-60`}>
                <CameraIcon />
                Bật máy ảnh
              </button>
              <button type="button" onClick={() => setAudioOnly(true)} className={btn.outline}>
                Chỉ ghi tiếng
              </button>
            </>
          )}
        </div>
        <p className="mt-3.5 text-[15px] text-muted">Bạn còn {left} lần trong buổi này. Bản cũ vẫn giữ để so sánh nếu có video.</p>
      </div>
      {(cameraOn || !audioOnly) && <CameraStage camera={camera} className="aspect-[4/3] sm:aspect-video" />}
    </div>
  );
}

type CompareProps = {
  question: string;
  before: Attempt;
  after: Attempt;
  left: number;
  /** Câu yếu tiếp theo, -1 nếu không còn */
  next: number;
  resultHref: string;
  retakeHref: string;
  onAgain: () => void;
  onCheck: (take: Take, value: SelfCheck) => void;
};

function Compare({ question, before, after, left, next, resultHref, retakeHref, onAgain, onCheck }: CompareProps) {
  const ready = isReady(after.review);
  const gained = gainedParts(before.review, after.review);
  const moveOn = (style: string) => (
    <Link key="next" href={next >= 0 ? `${retakeHref}?cau=${next + 1}` : resultHref} className={style}>
      {next >= 0 ? `Sang câu ${next + 1}, câu yếu tiếp theo` : "Về kết quả"}
    </Link>
  );
  const again = (style: string) => (
    <button key="again" type="button" onClick={onAgain} className={style}>
      {after.take ? "Quay thêm lần nữa" : "Trả lời thêm lần nữa"}
    </button>
  );
  const attempts = [
    { name: "Lần trước", ...before },
    { name: "Lần này", ...after },
  ];

  return (
    <div>
      <p className="text-muted">{question}</p>
      <h1 className={`mt-1.5 ${heading}`}>{gained.length ? `Lần này đã có: ${gained.join(", ").toLowerCase()}` : after.review.headline}</h1>
      {gained.length > 0 && after.review.headline && <p className="mt-3 max-w-[680px] text-lg text-muted">{after.review.headline}</p>}

      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-7">
        {attempts.map(({ name, take }) => (
          <section key={name}>
            <h2 className="mb-2.5 text-lg font-bold sm:text-xl">{name}</h2>
            {take ? (
              <TakePlayer take={take} label={`Video ${name.toLowerCase()}`} className="aspect-[3/4] sm:aspect-video" />
            ) : (
              <p className="grid aspect-[3/4] place-items-center rounded-xl bg-[#f1f3f1] p-4 text-center text-muted sm:aspect-video sm:rounded-2xl">Lần này không có video trên máy này.</p>
            )}
          </section>
        ))}
      </div>

      <h2 className="mb-2.5 mt-8 text-lg font-bold">AI góp ý nội dung</h2>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-7">
        {attempts.map(({ name, review }) => {
          const has = review.parts.filter((part) => part.ok).length;
          const full = has === review.parts.length;
          return (
            <div key={name}>
              <Transcript review={review} good={name === "Lần này" && ready} />
              <p className={`mt-2.5 ${full ? "font-bold text-brand-green" : ""}`}>
                {name} {full ? `đủ ${has} ý` : `có ${has} trong ${review.parts.length} ý`}
              </p>
            </div>
          );
        })}
      </div>

      {after.take && (
        <>
          <h2 className="mt-8 text-lg font-bold">Bạn tự xem tác phong</h2>
          <p className="mb-3 text-muted">Xem lại hai video rồi tự chấm lần này.</p>
          <SelfCheckForm compare value={after.take.check} before={before.take?.check} onChange={(value) => after.take && onCheck(after.take, value)} />
        </>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">{left < 1 ? moveOn(btn.navy) : ready ? [moveOn(btn.navy), again(btn.outline)] : [again(btn.navy), moveOn(btn.outline)]}</div>
      <p className="mt-3.5 text-[15px] text-muted">{left > 0 ? `Bạn còn ${left} lần trả lời lại trong buổi này.` : "Bạn đã dùng hết số lần trả lời lại của buổi này."}</p>
    </div>
  );
}
