"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CameraIcon, PartIcon, PartList, Transcript } from "@/components/interview/Practice";
import { SelfCheckForm, TakeActions, TakePlayer } from "@/components/interview/Takes";
import { btn, Ticks, Wrap } from "@/components/site/ui";
import { commonMissing, hasReview, isReady, missingParts, weakest } from "@/lib/interview/review";
import { readLocalInterviewResult } from "@/lib/interview/storage";
import type { InterviewAnswerReview, InterviewResultPayload } from "@/lib/interview/types";
import { deleteTake, KEPT_SESSIONS, listTakes, takesOf, updateTake, type Take } from "@/lib/interview/videos";
import type { SelfCheck } from "@/lib/interview/selfCheck";

type State = "loading" | "ready" | "not_found" | "auth_required" | "error";
const action = "font-semibold text-brand-navy underline underline-offset-4";

const MESSAGES: Record<Exclude<State, "ready">, { title: string; text: string }> = {
  loading: { title: "Đang mở kết quả...", text: "" },
  not_found: { title: "Không tìm thấy kết quả", text: "Kết quả luyện thử chỉ xem được trên trình duyệt đã dùng để luyện." },
  auth_required: { title: "Đăng nhập để xem kết quả", text: "Kết quả này được lưu trong tài khoản của bạn." },
  error: { title: "Chưa mở được kết quả", text: "Bạn thử lại sau ít phút nhé." },
};

type RowProps = {
  answer: InterviewAnswerReview;
  /** Phỏng vấn thử có số câu, vì trang nhắc "câu 2" */
  number?: number;
  retryHref: string | null;
  /** Còn lần quay lại thì có đường dẫn */
  retakeHref?: string | null;
  takes?: Take[];
  startOpen?: boolean;
  onCheck: (take: Take, check: SelfCheck) => void;
  onDelete: (take: Take) => void;
};

function AnswerRow({ answer, number, retryHref, retakeHref, takes = [], startOpen = false, onCheck, onDelete }: RowProps) {
  const [open, setOpen] = useState(startOpen);
  const take = takes.at(-1);
  const reviewed = hasReview(answer);
  const ready = isReady(answer);
  const summary = answer.headline ?? (answer.transcript ? "Chưa có góp ý vì hệ thống gặp lỗi" : "Chưa có câu trả lời được góp ý");

  return (
    <li className="border-t border-line py-5">
      <div className="grid items-center gap-x-7 gap-y-2 md:grid-cols-[1fr_1.05fr_210px]">
        <div className="flex gap-3">
          <PartIcon ok={ready} />
          <b>
            {number && `${number}. `}
            {answer.question}
          </b>
        </div>
        <p className={reviewed ? "" : "text-muted"}>{summary}</p>
        <div className="flex gap-5 whitespace-nowrap md:justify-end">
          {answer.transcript && (
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={action}>
              {open ? "Thu gọn" : "Xem lại"}
            </button>
          )}
          {retryHref && !ready && (
            <Link href={retryHref} className={action}>
              Luyện câu này
            </Link>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-5 grid gap-7 lg:grid-cols-2 lg:gap-x-12">
          <div>
            {take && (
              <>
                <TakePlayer key={take.id} take={take} label={`Video câu ${number}`} className="aspect-video" />
                <TakeActions key={`tai-${take.id}`} take={take} name={`cau-${number}-lan-${takes.length}`} onDelete={() => onDelete(take)} />
                <h3 className="mb-2 mt-6 font-bold">Bạn đã nói</h3>
              </>
            )}
            <Transcript review={answer} />
            {answer.improvedAnswer && (
              <>
                <h3 className="mb-2 mt-5 font-bold">Thử nói phần này như sau</h3>
                <blockquote className="rounded-xl bg-brand-green-soft px-5 py-4">“{answer.improvedAnswer}”</blockquote>
              </>
            )}
          </div>
          <div>
            {take && answer.parts.length > 0 && <h3 className="mb-2 font-bold">AI góp ý nội dung</h3>}
            {answer.parts.length > 0 ? <PartList parts={answer.parts} /> : answer.tips.length > 0 && <Ticks items={answer.tips} />}
            {take && (
              <>
                <h3 className="mt-6 font-bold">Bạn tự xem tác phong</h3>
                <p className="mb-3 text-muted">Thử xem một lượt tắt tiếng, bạn sẽ dễ nhận ra hơn.</p>
                <SelfCheckForm value={take.check} onChange={(check) => onCheck(take, check)} />
              </>
            )}
          </div>
          {retakeHref && (
            <p className="flex flex-col items-start gap-x-6 gap-y-3 sm:flex-row sm:items-center lg:col-span-2">
              <Link href={retakeHref} className={ready ? btn.outline : btn.navy}>
                <CameraIcon />
                {take ? "Quay câu này lần nữa" : "Trả lời câu này lần nữa"}
              </Link>
              {takes.length > 1 && takes.at(-2)?.review && (
                <Link href={`${retakeHref}&xem=so-sanh`} className={action}>
                  So sánh với lần trước
                </Link>
              )}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export default function InterviewResultPage() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<InterviewResultPayload | null>(null);
  const [isLocal, setIsLocal] = useState(false);
  const [state, setState] = useState<State>("loading");

  const [takes, setTakes] = useState<Take[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    // Đọc video trước khi hiện trang, để mở sẵn đúng câu nên xem
    setTakes(await listTakes(id).catch(() => []));
    // Kết quả luyện thử và phỏng vấn như thật chỉ nằm trên trình duyệt này
    const local = readLocalInterviewResult(id);
    setIsLocal(Boolean(local));
    if (local) {
      setResult(local);
      return setState("ready");
    }
    if (id.startsWith("local-") || id.startsWith("rt-")) return setState("not_found");
    try {
      const res = await fetch(`/api/interview/results/${id}`, { cache: "no-store" });
      if (res.ok) {
        setResult(await res.json());
        return setState("ready");
      }
      setState(res.status === 401 ? "auth_required" : res.status === 404 ? "not_found" : "error");
    } catch (error) {
      console.error("load result failed", error);
      setState("error");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state !== "ready" || !result) {
    const { title, text } = MESSAGES[state === "ready" ? "error" : state];
    return (
      <Wrap className="py-16">
        <h1 className="text-[28px] font-extrabold sm:text-[40px]">{title}</h1>
        <p className="mb-7 mt-3 text-lg text-muted">{text}</p>
        {state === "error" && (
          <button type="button" onClick={load} className={btn.navy}>
            Thử lại
          </button>
        )}
        {state === "auth_required" && (
          <Link href={`/signup?redirectedFrom=${encodeURIComponent(`/interview/results/${id}`)}`} className={btn.navy}>
            Đăng nhập
          </Link>
        )}
        {state === "not_found" && (
          <Link href="/interview" className={btn.navy}>
            Mở buổi luyện mới
          </Link>
        )}
      </Wrap>
    );
  }

  const answers = result.answers ?? [];
  const reviewed = answers.filter(hasReview);
  const readyCount = answers.filter(isReady).length;
  const again = answers.map((answer, index) => ({ answer, index })).filter(({ answer }) => !isReady(answer));
  const missing = commonMissing(answers);
  const isMock = result.moduleId === "module-2";
  const retakes = result.retakesLeft ?? 0;
  const first = isMock && takes.length ? weakest(answers) : -1;
  const sessionHref = result.moduleId === "module-1" && result.sessionId ? `/interview/session/${result.sessionId}` : null;

  const title = !reviewed.length ? "Chưa có góp ý cho buổi này" : again.length ? `${readyCount} trong ${answers.length} câu đã sẵn sàng` : `Cả ${answers.length} câu đã sẵn sàng`;
  const lead = !reviewed.length
    ? "Hệ thống gặp lỗi khi góp ý. Lời bạn đã nói vẫn xem lại được bên dưới."
    : first >= 0
      ? `Nên sửa câu ${first + 1} trước, vì câu này còn thiếu ${missingParts(answers[first]).length} ý.`
      : missing
      ? `${missing.count} câu cùng thiếu một điều: ${missing.title.toLowerCase()}.`
      : again.length
        ? "Luyện lại các câu còn thiếu ý trước khi phỏng vấn thật."
        : "Bạn có thể thử cả buổi để quen với câu hỏi nối tiếp.";

  const check = (take: Take, value: SelfCheck) => {
    setTakes((all) => all.map((item) => (item.id === take.id ? { ...item, check: value } : item)));
    updateTake(take.id, { check: value }).catch((error) => console.warn("self check not saved", error));
  };
  const remove = async (take: Take) => {
    try {
      await deleteTake(take.id);
      setTakes((all) => all.filter((item) => item.id !== take.id));
    } catch (error) {
      console.error("delete video failed", error);
      window.alert("Chưa xóa được video. Bạn thử lại nhé.");
    }
  };

  const wholeInterview = (primary: boolean) => (
    <Link key="whole" href="/interview/module-2" className={primary ? btn.navy : btn.outline}>
      {result.moduleId === "module-1" ? "Phỏng vấn thử cả buổi" : "Phỏng vấn thử buổi nữa"}
    </Link>
  );

  return (
    <Wrap className="py-9 sm:py-14">
      <p className="text-muted">{[result.role, result.level].filter(Boolean).join(", ")}</p>
      <h1 className="mt-1.5 text-balance text-[29px] font-extrabold leading-tight tracking-tight sm:text-[44px]">{title}</h1>
      <p className="mt-3 max-w-[640px] text-lg text-muted">{lead}</p>

      <ul className="mt-8 border-b border-line">
        {answers.map((answer, index) => (
          <AnswerRow
            key={index}
            answer={answer}
            number={isMock ? index + 1 : undefined}
            retryHref={sessionHref && `${sessionHref}?cau=${index + 1}`}
            retakeHref={isMock && retakes > 0 && hasReview(answer) ? `/interview/live/${id}/retake?cau=${index + 1}` : null}
            takes={takesOf(takes, index)}
            startOpen={index === first}
            onCheck={check}
            onDelete={(take) => void remove(take)}
          />
        ))}
      </ul>
      {isMock && result.retakesLeft !== undefined && (
        <p className="mt-5 text-muted">
          {retakes > 0 ? `Bạn còn trả lời lại được ${retakes} lần trong buổi này, không trừ thêm lượt.` : "Bạn đã dùng hết số lần trả lời lại của buổi này."}
          {takes.length > 0 && ` Video chỉ nằm trên trình duyệt này, giữ của ${KEPT_SESSIONS} buổi gần nhất, và có thể mất khi bạn xóa dữ liệu duyệt web. Muốn giữ lâu, bạn hãy tải về máy.`}
        </p>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {sessionHref && again.length > 0 ? (
          <>
            <Link href={`${sessionHref}?cau=${again.map(({ index }) => index + 1).join(",")}`} className={btn.navy}>
              Luyện lại {again.length} câu này
            </Link>
            {wholeInterview(false)}
          </>
        ) : (
          <>
            {wholeInterview(true)}
            <Link href="/interview" className={btn.outline}>
              Luyện từng câu
            </Link>
          </>
        )}
      </div>

      {isLocal && (
        <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-2xl bg-brand-navy-soft p-5 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-xl font-bold sm:text-2xl">Kết quả này chỉ nằm trên trình duyệt này</h2>
            <p className="mt-1">
              {result.moduleId === "module-3" ? "Bạn đừng xóa dữ liệu trình duyệt nếu muốn xem lại." : "Khi có gói, các buổi luyện được lưu vào tài khoản để bạn xem lại trước ngày phỏng vấn."}
            </p>
          </div>
          {result.moduleId !== "module-3" && (
            <Link href="/pricing?nhu-cau=phong-van" className={`${btn.outline} shrink-0`}>
              Xem các gói
            </Link>
          )}
        </div>
      )}
    </Wrap>
  );
}
