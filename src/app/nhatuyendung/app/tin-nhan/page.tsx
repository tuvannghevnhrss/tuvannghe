"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import MessageComposer from "@/components/recruiter/MessageComposer";
import { Card } from "@/components/recruiter/ui";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

function Messages() {
  const { data } = useRecruiterData();
  const candidateId = useSearchParams().get("uv") ?? "";
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (!data.candidates.length) {
    return (
      <Card>
        <p className="text-sm text-slate-500">
          Chưa có ứng viên để nhắn tin. <Link className="font-medium text-blue-700 underline" href="/nhatuyendung/app/phan-tich-cv">Tải CV để phân tích</Link> trước.
        </p>
      </Card>
    );
  }
  // key: mở "Soạn tin" cho người khác thì chọn lại đúng người đó
  return <MessageComposer key={candidateId} data={data} initialCandidateId={candidateId} />;
}

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <Messages />
    </Suspense>
  );
}
