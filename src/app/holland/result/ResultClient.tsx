"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import HollandBars from "@/components/site/HollandBars";
import CareerGroups, { TRY_THIS_WEEK, TRY_WHEN_UNCLEAR } from "@/components/holland/CareerGroups";
import { btn, Wrap } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";
import { HOLLAND_MAX, HOLLAND_NAMES, interestLevel, readHolland, scoreAnswers, type HollandScore } from "@/lib/holland";
import { clearHollandAnswers, isHollandDone, readHollandAnswers } from "@/lib/hollandStorage";

const SAVE_RETURN = `/signup?redirectedFrom=${encodeURIComponent("/holland/result?luu=1")}`;

/** Kết quả đã lưu chỉ xem ở một nơi: hồ sơ. Trang này dành cho bài vừa làm, chưa lưu vào tài khoản. */
const PROFILE = "/profile?step=trait";

type Props = { loggedIn: boolean; hasSaved: boolean; autoSave: boolean };
type SaveState = "idle" | "saving" | "failed";

export default function ResultClient({ loggedIn, hasSaved, autoSave }: Props) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  /** Bài vừa làm trên trình duyệt này, chưa lưu vào tài khoản. */
  const [score, setScore] = useState<HollandScore | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const autoSaved = useRef(false);

  const save = useCallback(async (score: HollandScore) => {
    setSaveState("saving");
    try {
      const res = await fetch("/api/holland", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score }),
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      clearHollandAnswers();
      router.replace(PROFILE);
    } catch (error) {
      console.error("holland save failed", error);
      setSaveState("failed");
    }
  }, [router]);

  useEffect(() => {
    if (autoSaved.current) return;
    const answers = readHollandAnswers();
    const score = isHollandDone(answers) ? scoreAnswers(answers) : null;
    if (!score && hasSaved) {
      router.replace(PROFILE);
      return;
    }
    setScore(score);
    setReady(true);
    // Chỉ tự lưu khi người dùng vừa làm xong hoặc vừa bấm "Lưu kết quả", tránh lưu nhầm bài của người dùng chung máy
    // Bài mà việc nào cũng "không thích" thì không tự lưu, để khỏi ghi đè kết quả cũ
    if (score && loggedIn && autoSave && !readHolland(score).low) {
      autoSaved.current = true;
      void save(score);
    }
  }, [loggedIn, hasSaved, autoSave, save, router]);

  // Đang tự lưu thì chờ để sang thẳng hồ sơ, khỏi hiện kết quả hai lần
  if (!ready || saveState === "saving") return <div className="min-h-[70vh] bg-white" aria-busy="true" />;

  if (!score) {
    return (
      <Wrap className="py-20 text-center">
        <h1 className="text-3xl font-extrabold">Bạn chưa làm xong bài trắc nghiệm</h1>
        <p className="mb-7 mt-3 text-muted">Kết quả hiện ở đây sau khi bạn trả lời đủ 54 câu.</p>
        <Link href="/holland/quiz" className={btn.green}>
          Làm trắc nghiệm miễn phí
        </Link>
      </Wrap>
    );
  }

  const { ranked, top, tied, flat, low } = readHolland(score);
  /** Chưa đủ rõ để gợi ý nhóm nghề nào. */
  const unclear = low || flat;
  const topNames = top.map((type) => HOLLAND_NAMES[type]).join(", ");

  const retake = () => {
    clearHollandAnswers();
    router.push("/holland/quiz");
  };

  return (
    <div className="bg-white text-ink">
      <Wrap className="grid gap-9 py-11 md:grid-cols-2 md:gap-14 md:py-14">
        <div>
          <p className="font-semibold text-muted">Kết quả Holland của bạn</p>
          <h1 className="mt-2 text-balance text-[31px] font-extrabold leading-tight tracking-tight sm:text-[44px]">
            {low ? "Bài này chưa cho thấy bạn thích gì" : flat ? "Sở thích của bạn trải khá đều" : `Bạn nghiêng về nhóm ${topNames}`}
          </h1>
          <p className="mt-4 text-lg text-muted">
            {low
              ? "Bạn chọn “Không thích” hoặc “Rất không thích” ở hầu hết các câu, nên chưa có nhóm nghề nào để gợi ý. Hãy làm lại và so các việc với nhau: việc nào bạn thấy dễ chịu hơn thì chọn mức cao hơn."
              : flat
              ? "Điểm sáu nhóm gần bằng nhau, nên kết quả chưa đủ rõ để chọn hướng. Điều này bình thường, nhất là khi bạn chưa thử nhiều việc."
              : tied
                ? "Có các nhóm bằng điểm nhau ở vị trí thứ ba, nên tất cả đều được giữ lại."
                : "Đây là những nhóm việc bạn thích hơn cả. Hãy tìm hiểu nghề trong các nhóm này trước."}
          </p>

          <div className="mt-7 rounded-2xl bg-brand-green-soft p-5 sm:p-6">
            <h2 className="text-lg font-bold">Một việc nên làm trong tuần này</h2>
            <p className="mt-1.5">{unclear ? TRY_WHEN_UNCLEAR : TRY_THIS_WEEK[ranked[0].type]}</p>
          </div>

          {unclear && (
            <button type="button" onClick={retake} className={`${btn.green} mt-6 w-full sm:w-auto`}>
              Làm lại bài trắc nghiệm
            </button>
          )}

          {!low && <div className="mt-6" aria-live="polite">
            {!loggedIn && (
              <>
                <Link href={SAVE_RETURN} className={`${btn.outline} w-full sm:w-auto`}>
                  Đăng nhập để lưu kết quả
                </Link>
                <p className="mt-2.5 text-[15px] text-muted">Hiện kết quả chỉ nằm trên trình duyệt này.</p>
              </>
            )}
            {loggedIn && (
              <>
                {saveState === "failed" && <p className="mb-2.5 font-semibold text-red-700">Chưa lưu được kết quả. Bạn thử lại nhé.</p>}
                <button type="button" onClick={() => save(score)} className={btn.outline}>
                  Lưu vào hồ sơ của tôi
                </button>
              </>
            )}
          </div>}
        </div>

        <div className="self-start rounded-2xl border border-line p-5 sm:p-7">
          <h2 className="mb-4 text-xl font-bold">Mức độ thích của bạn</h2>
          <HollandBars
            bars={ranked.map(({ type, points }) => ({
              name: HOLLAND_NAMES[type],
              percent: (points / HOLLAND_MAX) * 100,
              label: interestLevel(points),
              top: !unclear && top.includes(type),
            }))}
          />
          <p className="mt-5 text-[15px] text-muted">Biểu đồ cho biết bạn thích đến đâu, không phải bạn giỏi hay kém.</p>
        </div>
      </Wrap>

      {!unclear && <section className="bg-[#f4f6f3] py-12 sm:py-16">
        <Wrap>
          <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[34px]">Nghề nên tìm hiểu trước</h2>
          <CareerGroups top={top} />
        </Wrap>
      </section>}

      <section className="py-12 sm:py-16">
        <Wrap className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-start rounded-2xl bg-brand-green p-6 text-white sm:p-8">
            <h2 className="text-2xl font-extrabold">Nên thử nghề nào trước?</h2>
            <p className="mb-6 mt-2.5">Làm rõ điều quan trọng với bạn, so sánh 3 nghề đang cân nhắc và lên lịch thử trong 30 ngày.</p>
            <Link href="/payment?product=knowdell" className={`${btn.yellow} mt-auto w-full sm:w-auto`}>
              Mua trọn bộ {dong(PRICES.knowdell)}
            </Link>
          </div>
          <div className="flex flex-col items-start rounded-2xl bg-brand-navy p-6 text-white sm:p-8">
            <h2 className="text-2xl font-extrabold">Vẫn phân vân?</h2>
            <p className="mb-6 mt-2.5">Mang kết quả này đến buổi tư vấn 1-1. Trao đổi 15 phút đầu miễn phí.</p>
            <Link href="/phongtran" className={`${btn.yellow} mt-auto w-full sm:w-auto`}>
              Xem tư vấn 1-1
            </Link>
          </div>
          {!unclear && <button type="button" onClick={retake} className="justify-self-start py-2 font-semibold text-brand-green underline underline-offset-4">
            Làm lại bài trắc nghiệm
          </button>}
        </Wrap>
      </section>
    </div>
  );
}
