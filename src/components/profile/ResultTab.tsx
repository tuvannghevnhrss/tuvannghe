import Link from "next/link";
import HollandBars from "@/components/site/HollandBars";
import CareerGroups, { TRY_THIS_WEEK } from "@/components/holland/CareerGroups";
import JobPicker from "@/components/profile/JobPicker";
import { btn, TextLink } from "@/components/site/ui";
import { PRICES } from "@/lib/constants";
import { dong } from "@/lib/formatVND";
import type { CompareData } from "@/lib/career/compare";
import { HOLLAND_MAX, HOLLAND_NAMES, interestLevel, readHolland, type HollandScore } from "@/lib/holland";
import { MBTI_MAP } from "@/lib/mbtiDescriptions";

type Props = {
  holland: HollandScore | null;
  values: string[];
  skills: string[];
  jobs: string[];
  compare: CompareData;
  hasBundle: boolean;
  mbti: string | null;
};

const TOP_VALUES = 3; // đúng ba điều được đưa vào bảng so sánh
const TOP_SKILLS = 5;
const h1 = "text-balance text-[30px] font-extrabold leading-tight tracking-tight sm:text-[42px]";
const h2 = "text-[26px] font-extrabold tracking-tight sm:text-[32px]";

/** Nối tên nhóm; dấu cách cứng giữ "Nghệ thuật" không bị ngắt dòng. */
const joinNames = (names: string[]) => {
  const items = names.map((name) => name.replace(/ /g, "\u00a0"));
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} và ${items[items.length - 1]}` : items[0];
};

export default function ResultTab({ holland, values, skills, jobs, compare, hasBundle, mbti }: Props) {
  const result = holland ? readHolland(holland) : null;
  const unclear = Boolean(result?.flat || result?.low);
  const hasChoices = values.length > 0 || skills.length > 0 || jobs.length > 0;
  const mbtiInfo = mbti ? MBTI_MAP[mbti] : null;

  return (
    <div className="space-y-10">
      {!result && (
        <section className="rounded-2xl bg-brand-green-soft p-6 sm:p-10">
          <h1 className={`max-w-2xl ${h1}`}>Bắt đầu bằng việc bạn thích làm</h1>
          <p className="mb-7 mt-4 max-w-xl text-lg">
            Trả lời 54 câu trong khoảng 10 phút, miễn phí. Kết quả cho biết nhóm nghề nên tìm hiểu trước và hiện ngay tại đây.
          </p>
          <Link href="/holland/quiz" className={`${btn.green} w-full sm:w-auto`}>
            Làm trắc nghiệm Holland
          </Link>
        </section>
      )}

      {result && (
        <section className="grid gap-8 md:grid-cols-2 md:gap-14">
          <div>
            <h1 className={h1}>
              {result.low
                ? "Bài này chưa cho thấy bạn thích gì"
                : result.flat
                  ? "Sở thích của bạn trải khá đều"
                  : `Bạn nghiêng về nhóm ${joinNames(result.top.map((type) => HOLLAND_NAMES[type]))}`}
            </h1>
            <p className="mt-4 text-lg text-muted">
              {result.low
                ? "Bạn chọn “Không thích” ở hầu hết các câu, nên chưa có nhóm nghề nào để gợi ý. Khi làm lại, hãy so các việc với nhau: việc nào dễ chịu hơn thì chọn mức cao hơn."
                : result.flat
                  ? "Điểm sáu nhóm gần bằng nhau, nên chưa đủ rõ để chọn hướng. Điều này bình thường, nhất là khi bạn chưa thử nhiều việc."
                  : result.tied
                    ? "Các nhóm bằng điểm nhau đều được giữ lại. Kết quả nói về sở thích, không đo bạn giỏi hay kém."
                    : "Đây là những nhóm việc bạn thích hơn cả. Kết quả nói về sở thích, không đo bạn giỏi hay kém."}
            </p>
            {!unclear && (
              <div className="mt-7 rounded-2xl bg-brand-green-soft p-5 sm:p-6">
                <h2 className="text-lg font-bold">Một việc nên làm trong tuần này</h2>
                <p className="mt-1.5">{TRY_THIS_WEEK[result.ranked[0].type]}</p>
              </div>
            )}
          </div>
          <div className="self-start rounded-2xl border border-line p-5 sm:p-7">
            <h2 className="mb-4 text-xl font-bold">Mức độ thích của bạn</h2>
            <HollandBars
              bars={result.ranked.map(({ type, points }) => ({
                name: HOLLAND_NAMES[type],
                percent: (points / HOLLAND_MAX) * 100,
                label: interestLevel(points),
                top: !unclear && result.top.includes(type),
              }))}
            />
          </div>
        </section>
      )}

      {result && !unclear && !hasChoices && (
        <section>
          <h2 className={h2}>Nghề nên tìm hiểu trước</h2>
          <CareerGroups top={result.top} />
        </section>
      )}

      {result && unclear && (
        <section className="rounded-2xl bg-brand-green-soft p-6 sm:p-9">
          <h2 className={h2}>Thử ba việc khác hẳn nhau trong tuần này</h2>
          <p className="mb-6 mt-2 max-w-3xl text-lg">
            Ví dụ sửa một món đồ, dạy một người em và viết một bài ngắn. Làm mỗi việc một giờ, ghi lại việc nào bạn muốn làm tiếp, rồi làm lại bài trắc nghiệm.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/holland/quiz" className={`${btn.green} w-full sm:w-auto`}>
              Làm lại bài trắc nghiệm
            </Link>
            <TextLink href="/phongtran">Trao đổi 15 phút miễn phí</TextLink>
          </div>
        </section>
      )}

      {/* Đã có danh sách nghề của riêng mình thì phần này thu gọn, mở ra ngay tại chỗ */}
      {result && !unclear && hasChoices && (
        <details>
          <summary className="cursor-pointer text-lg font-semibold text-brand-green">Xem nghề trong từng nhóm</summary>
          <CareerGroups top={result.top} />
        </details>
      )}

      {hasChoices && (
        <section className="grid gap-8 border-t border-line pt-9 md:grid-cols-2 md:gap-14">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">Điều bạn cần ở công việc</h2>
            <ol className="mt-4 space-y-2.5 text-lg font-bold">
              {values.slice(0, TOP_VALUES).map((value, index) => (
                <li key={value} className="flex gap-3">
                  <span className="text-brand-green">{index + 1}</span>
                  {value}
                </li>
              ))}
            </ol>
            <More items={values.slice(TOP_VALUES)} noun="điều" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">Kỹ năng bạn thích dùng</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {skills.slice(0, TOP_SKILLS).map((skill) => (
                <li key={skill} className="rounded-lg bg-brand-green-soft px-3 py-1.5 font-semibold">
                  {skill}
                </li>
              ))}
            </ul>
            <More items={skills.slice(TOP_SKILLS)} noun="kỹ năng" />
          </div>
          {hasBundle && (
            <p className="md:col-span-2">
              <TextLink href="/knowdell/quiz">Sửa lựa chọn của tôi</TextLink>
            </p>
          )}
        </section>
      )}

      {hasBundle && jobs.length > 0 && <JobPicker jobs={jobs} compare={compare} />}

      {hasBundle && !hasChoices && (
        <NextCard
          title="Điều gì quan trọng với bạn khi chọn việc?"
          text="Chọn 10 giá trị, 10 kỹ năng và 10 nghề bạn quan tâm. Các bước sau đều dùng những lựa chọn này."
          href="/knowdell/quiz"
          label="Bắt đầu chọn"
        />
      )}

      {result && !unclear && !hasBundle && (
        <NextCard
          title="Trong các nhóm này, nghề nào hợp với bạn?"
          text="Trọn bộ hướng nghiệp giúp bạn chọn ra điều mình cần ở công việc, so sánh 3 nghề và lên lịch thử một nghề trong 30 ngày."
          href="/pricing"
          label={`Xem trọn bộ ${dong(PRICES.knowdell)}`}
        />
      )}

      {(result || mbti) && (
        <div className="space-y-3 border-t border-line pt-6 text-muted">
          {result && !unclear && (
            <p>
              Thấy kết quả chưa đúng với mình? <TextLink href="/holland/quiz">Làm lại trắc nghiệm Holland</TextLink>
            </p>
          )}
          {mbti ? (
            <p>
              <b className="text-ink">Bài thêm, MBTI: {mbti}.</b> {mbtiInfo?.intro} <TextLink href="/mbti/result">Xem kết quả MBTI</TextLink>
            </p>
          ) : (
            <p>
              Muốn tìm hiểu thêm về tính cách? <TextLink href="/mbti">Làm bài MBTI miễn phí</TextLink>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function NextCard({ title, text, href, label }: { title: string; text: string; href: string; label: string }) {
  return (
    <section className="rounded-2xl bg-brand-navy p-6 text-white sm:p-9">
      <h2 className={h2}>{title}</h2>
      <p className="mb-6 mt-2 max-w-3xl text-lg">{text}</p>
      <Link href={href} className={`${btn.yellow} w-full sm:w-auto`}>
        {label}
      </Link>
    </section>
  );
}

function More({ items, noun }: { items: string[]; noun: string }) {
  if (!items.length) return null;
  return (
    <details className="mt-4">
      <summary className="cursor-pointer font-semibold text-brand-green">
        Xem {items.length} {noun} còn lại
      </summary>
      <p className="mt-2">{items.join(", ")}</p>
    </details>
  );
}
