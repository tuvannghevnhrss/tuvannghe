"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import HollandBars from "@/components/site/HollandBars";
import { btn, Ticks, Wrap } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";
import { HOLLAND_MAX, HOLLAND_NAMES, interestLevel, readHolland, scoreAnswers, type HollandScore } from "@/lib/holland";
import { HOLLAND_MAP, type HollandType } from "@/lib/hollandDescriptions";
import { clearHollandAnswers, isHollandDone, readHollandAnswers } from "@/lib/hollandStorage";

/** Một việc nhỏ làm được trong tuần, theo nhóm đứng đầu. */
const TRY_THIS_WEEK: Record<HollandType, string> = {
  R: "Xin theo dõi một buổi làm việc ở xưởng, công trình hoặc nơi sửa chữa gần bạn, rồi ghi lại việc nào bạn muốn tự tay làm.",
  I: "Chọn một câu hỏi bạn thật sự tò mò, dành hai giờ tìm số liệu và viết câu trả lời dài nửa trang.",
  A: "Làm một sản phẩm nhỏ như poster, đoạn video hoặc bài viết, rồi gửi cho ba người xem và hỏi họ nhớ nhất điều gì.",
  S: "Kèm một người em hoặc bạn học trong một giờ, hoặc đăng ký một buổi tình nguyện. Để ý xem bạn thấy có thêm năng lượng hay thấy mệt.",
  E: "Nhận tổ chức một việc nhỏ có mục tiêu rõ, ví dụ bán thử một món hàng hoặc rủ năm người tham gia một hoạt động.",
  C: "Lập bảng theo dõi chi tiêu hoặc lịch học trong một tuần, rồi xem bạn có thích việc giữ mọi thứ ngăn nắp không.",
};

const TRY_WHEN_UNCLEAR =
  "Chọn ba việc khác hẳn nhau, ví dụ sửa một món đồ, dạy một người em và viết một bài ngắn. Làm mỗi việc một giờ rồi ghi lại việc nào bạn muốn làm tiếp.";

const SAVE_RETURN = `/signup?redirectedFrom=${encodeURIComponent("/holland/result?luu=1")}`;

type Props = { loggedIn: boolean; savedScore: HollandScore | null; hasBundle: boolean; autoSave: boolean };
type SaveState = "idle" | "saving" | "saved" | "failed";

export default function ResultClient({ loggedIn, savedScore, hasBundle, autoSave }: Props) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  /** Bài vừa làm trên trình duyệt này, chưa lưu vào tài khoản. */
  const [localScore, setLocalScore] = useState<HollandScore | null>(null);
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
      setSaveState("saved");
    } catch (error) {
      console.error("holland save failed", error);
      setSaveState("failed");
    }
  }, []);

  useEffect(() => {
    if (autoSaved.current) return;
    const answers = readHollandAnswers();
    const score = isHollandDone(answers) ? scoreAnswers(answers) : null;
    setLocalScore(score);
    setReady(true);
    // Chỉ tự lưu khi người dùng vừa làm xong hoặc vừa bấm "Lưu kết quả", tránh lưu nhầm bài của người dùng chung máy
    // Bài mà việc nào cũng "không thích" thì không tự lưu, để khỏi ghi đè kết quả cũ
    if (score && loggedIn && autoSave && !readHolland(score).low) {
      autoSaved.current = true;
      void save(score);
    }
  }, [loggedIn, autoSave, save]);

  if (!ready && !savedScore) return <div className="min-h-[70vh] bg-white" aria-busy="true" />;

  const score = localScore ?? savedScore;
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
  const unsaved = Boolean(localScore) && saveState !== "saved";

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
            {loggedIn && unsaved && saveState === "saving" && <p className="text-muted">Đang lưu kết quả...</p>}
            {loggedIn && unsaved && saveState !== "saving" && (
              <>
                {saveState === "failed" && <p className="mb-2.5 font-semibold text-red-700">Chưa lưu được kết quả. Bạn thử lại nhé.</p>}
                <button type="button" onClick={() => save(score)} className={btn.outline}>
                  Lưu vào tài khoản của tôi
                </button>
              </>
            )}
            {loggedIn && !unsaved && (
              <p>
                Kết quả đã lưu.{" "}
                <Link href="/profile?step=trait" className="font-semibold text-brand-green underline underline-offset-4">
                  Mở hồ sơ của tôi
                </Link>
              </p>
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
          <details className="mt-3 text-[15px]">
            <summary className="cursor-pointer font-semibold text-brand-green">Xem cách tính điểm</summary>
            <p className="mt-2">
              Mỗi nhóm có 9 câu. Mỗi câu từ 0 điểm (Rất không thích) đến 4 điểm (Rất thích), nên cao nhất là {HOLLAND_MAX} điểm.
            </p>
            <ul className="mt-2 space-y-1">
              {ranked.map(({ type, points }) => (
                <li key={type}>
                  {HOLLAND_NAMES[type]}: {points} trên {HOLLAND_MAX} điểm
                </li>
              ))}
            </ul>
          </details>
        </div>
      </Wrap>

      {!unclear && <section className="bg-[#f4f6f3] py-12 sm:py-16">
        <Wrap>
          <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[34px]">Nghề nên tìm hiểu trước</h2>
          <div className="mt-7 grid gap-8 md:grid-cols-3">
            {top.slice(0, 3).map((type) => (
              <div key={type} className="border-t-4 border-brand-green pt-5">
                <h3 className="text-xl font-bold">Nhóm {HOLLAND_NAMES[type]}</h3>
                <p className="mb-4 mt-1.5 text-muted">{HOLLAND_MAP[type].intro.replace(/^Nhóm [^:]*:\s*/, "")}</p>
                <Ticks items={HOLLAND_MAP[type].careers} />
              </div>
            ))}
          </div>
          {top.length > 3 && (
            <p className="mt-7">
              Các nhóm bằng điểm còn lại: <b>{top.slice(3).map((type) => HOLLAND_NAMES[type]).join(", ")}</b>.
            </p>
          )}
        </Wrap>
      </section>}

      <section className="py-12 sm:py-16">
        <Wrap className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-start rounded-2xl bg-brand-green p-6 text-white sm:p-8">
            <h2 className="text-2xl font-extrabold">{hasBundle ? "Bước tiếp theo trong trọn bộ" : "Nên thử nghề nào trước?"}</h2>
            <p className="mb-6 mt-2.5">Làm rõ điều quan trọng với bạn, so sánh 3 nghề đang cân nhắc và lên lịch thử trong 30 ngày.</p>
            <Link href={hasBundle ? "/profile?step=compare" : "/payment?product=knowdell"} className={`${btn.yellow} mt-auto w-full sm:w-auto`}>
              {hasBundle ? "So sánh 3 nghề" : `Mua trọn bộ ${dong(PRICES.knowdell)}`}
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
