"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { btn, Ticks } from "@/components/site/ui";
import { pickFocus } from "@/lib/interview/review";
import { readLocalInterviewResult } from "@/lib/interview/storage";
import type { InterviewResultPayload } from "@/lib/interview/types";

const moduleLabel: Record<string, string> = {
  "module-1": "Luyện từng câu",
  "module-2": "Phỏng vấn thử với AI",
  "module-3": "Phỏng vấn như thật",
};

const nextModule: Record<string, { href: string; id: string }> = {
  "module-1": { href: "/interview/module-2", id: "module-2" },
  "module-2": { href: "/interview/module-3", id: "module-3" },
};

type LoadState = "loading" | "ready" | "not_found" | "auth_required" | "error";

export default function InterviewResultPage() {
  const params = useParams<{ id: string }>();
  const [result, setResult] = useState<InterviewResultPayload | null>(null);
  const [state, setState] = useState<LoadState>("loading");

  const load = () => {
    setState("loading");

    (async () => {
      // Buổi luyện thử chỉ có trên trình duyệt này; hỏi server sẽ bị đòi đăng nhập.
      const trialResult = params.id.startsWith("local-") ? readLocalInterviewResult(params.id) : null;
      if (trialResult) {
        setResult(trialResult);
        setState("ready");
        return;
      }

      // Nguồn chính LUÔN là dữ liệu thật từ server. localStorage chỉ dùng cho
      // kết quả tạo ở chế độ local (khi DB lỗi lúc phân tích) — thử SAU CÙNG,
      // không bao giờ thay thế dữ liệu thật.
      try {
        const res = await fetch(`/api/interview/results/${params.id}`, { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as InterviewResultPayload;
          setResult(json);
          setState("ready");
          return;
        }

        const json = await res.json().catch(() => ({}));
        if (json?.error === "AUTH_REQUIRED") {
          setState("auth_required");
          return;
        }
        if (res.status !== 404) {
          setState("error");
          return;
        }
        // 404 từ server thật — thử kết quả local trước khi báo "không tìm thấy"
      } catch (fetchError) {
        console.error("load result failed", fetchError);
        setState("error");
        return;
      }

      const localResult = readLocalInterviewResult(params.id);
      if (localResult) {
        setResult(localResult);
        setState("ready");
        return;
      }

      setState("not_found");
    })();
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  if (state === "loading") {
    return (
      <div className="space-y-6" aria-busy="true" aria-live="polite">
        <div className="h-28 animate-pulse rounded-[28px] border border-white/70 bg-white/60" />
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[24px] border border-white/70 bg-white/60" />
          ))}
        </div>
        <span className="sr-only">Đang tải kết quả...</span>
      </div>
    );
  }

  if (state === "auth_required") {
    return (
      <ResultMessage
        icon="🔒"
        title="Phiên đăng nhập đã hết hạn"
        description="Vui lòng đăng nhập lại để xem kết quả buổi phỏng vấn này."
        actionHref={`/signup?redirectedFrom=${encodeURIComponent(`/interview/results/${params.id}`)}`}
        actionLabel="Đăng nhập lại"
      />
    );
  }

  if (state === "not_found") {
    return (
      <ResultMessage
        icon="🔍"
        title="Không tìm thấy kết quả"
        description="Kết quả của buổi luyện này chưa có hoặc bạn không có quyền xem. Nếu bạn vừa hoàn thành buổi luyện, hãy thử lại sau ít phút."
        actionHref="/interview/dashboard"
        actionLabel="Về Tiến độ"
      />
    );
  }

  if (state === "error" || !result) {
    return (
      <ResultMessage
        icon="⚠️"
        title="Không thể tải kết quả"
        description="Đã xảy ra lỗi khi tải dữ liệu. Vui lòng thử lại."
        onRetry={load}
        retryLabel="Thử lại"
      />
    );
  }

  const next = nextModule[result.moduleId];

  const focus = pickFocus(result.answers);
  const others = (result.answers ?? []).filter((item) => item !== focus);
  const mainFix = focus?.weaknesses[0] ?? result.weaknesses[0] ?? result.suggestions[0];
  const strengths = focus?.strengths.length ? focus.strengths : result.strengths;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white text-ink">
      <div className="px-5 py-8 sm:px-10 sm:py-11">
        <p className="text-muted">
          {result.role}, {result.level}
        </p>
        <h1 className="mt-2 text-balance text-[28px] font-extrabold leading-tight tracking-tight sm:text-[40px]">
          {mainFix ? "Sửa một điều này trước" : "Bạn đã xong buổi luyện"}
        </h1>
        {mainFix && <p className="mt-3 max-w-[680px] text-lg">{mainFix}</p>}

        {focus && (
          <section className="mt-9">
            <h2 className="text-xl font-bold">Câu cần luyện lại nhất</h2>
            <p className="mb-5 mt-1">“{focus.question}”</p>
            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <p className="mb-2 font-bold">Bạn đã nói</p>
                <blockquote className="whitespace-pre-line rounded-xl bg-[#f1f3f1] px-4 py-3.5">“{focus.transcript}”</blockquote>
              </div>
              <div>
                <p className="mb-2 font-bold">{focus.improvedAnswer ? "Thử nói lại" : "Cách sửa"}</p>
                {focus.improvedAnswer ? (
                  <>
                    <blockquote className="whitespace-pre-line rounded-xl bg-brand-green-soft px-4 py-3.5">“{focus.improvedAnswer}”</blockquote>
                    <p className="mt-2.5 text-[15px] text-muted">Hãy thay phần trong ngoặc vuông bằng chi tiết thật của bạn.</p>
                  </>
                ) : (
                  <div className="rounded-xl bg-brand-green-soft px-4 py-3.5">
                    <Ticks items={focus.tips} />
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/interview/${result.moduleId}`} className={btn.navy}>
            Luyện thêm một buổi
          </Link>
          {next && (
            <Link href={next.href} className={btn.outline}>
              {moduleLabel[next.id]}
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-9 bg-brand-navy-soft px-5 py-8 sm:px-10 sm:py-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-xl font-bold">Bạn đang làm tốt</h2>
          {strengths.length ? <Ticks items={strengths} /> : <p>Chưa có nhận xét cho phần này.</p>}
        </section>
        <section>
          {others.length > 0 ? (
            <>
              <h2 className="mb-3 text-xl font-bold">Các câu khác</h2>
              <ul className="space-y-3">
                {others.map((item, index) => (
                  <li key={index}>
                    <p>{item.question}</p>
                    <p className="font-bold">{item.weaknesses[0] ?? "Chưa có góp ý"}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            result.suggestions.length > 0 && (
              <>
                <h2 className="mb-3 text-xl font-bold">Gợi ý luyện tiếp</h2>
                <Ticks items={result.suggestions} />
              </>
            )
          )}
        </section>
      </div>

      <details className="px-5 py-6 sm:px-10">
        <summary className="cursor-pointer font-bold text-brand-navy">Xem điểm chi tiết và bản ghi lời nói</summary>
        <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: "Điểm chung", value: result.overallScore },
            { label: "Giao tiếp", value: result.communicationScore },
            { label: "Nội dung", value: result.contentScore },
            { label: "Sự tự tin", value: result.confidenceScore },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-muted">{item.label}</dt>
              <dd className="text-2xl font-extrabold">{item.value}/100</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[15px] text-muted">Điểm do AI ước lượng, dùng để so sánh các buổi luyện của chính bạn.</p>
        {result.transcriptPreview && (
          <p className="mt-5 whitespace-pre-wrap rounded-xl bg-[#f1f3f1] p-4">{result.transcriptPreview}</p>
        )}
        <Link href="/interview/dashboard" className="mt-5 inline-block font-semibold text-brand-navy underline underline-offset-4">
          Xem tiến độ của tôi
        </Link>
      </details>
    </div>
  );
}

function ResultMessage({
  icon,
  title,
  description,
  actionHref,
  actionLabel,
  onRetry,
  retryLabel,
}: {
  icon: string;
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[28px] border border-white/70 bg-white/85 px-8 py-16 text-center shadow-[0_18px_60px_rgba(15,23,42,0.08)]">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">
        <span className="text-2xl" aria-hidden>
          {icon}
        </span>
      </div>
      <h1 className="text-xl font-semibold text-slate-950">{title}</h1>
      <p className="max-w-sm text-sm leading-6 text-slate-500">{description}</p>
      {actionHref && actionLabel && (
        <Link
          href={actionHref}
          className="mt-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          {actionLabel}
        </Link>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
