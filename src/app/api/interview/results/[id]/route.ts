import { NextResponse } from "next/server";
import { toAnswerReview } from "@/lib/interview/review";
import type { InterviewResultPayload } from "@/lib/interview/types";
import { moduleIdFromDb } from "../../_lib/access";
import { requireInterviewUser } from "../../_lib/auth";
import { retakesLeft } from "../../_lib/retakes";
import { loadReviews } from "../../_lib/reviews";
import { sessionQuestions } from "../../_lib/sessionQuestions";
import { createInterviewSupabaseClient } from "../../_lib/supabase";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const user = await requireInterviewUser();
    const db = createInterviewSupabaseClient();
    const { data: session, error } = await db
      .from("interview_sessions_v2")
      .select("id, module_type, status, started_at, config")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return NextResponse.json({ error: "RESULT_NOT_FOUND" }, { status: 404 });

    const moduleId = moduleIdFromDb(session.module_type);
    const saved = (await loadReviews(db, [id])).get(id) ?? [];
    const meta = session.config?.session_meta ?? {};
    // Luyện từng câu: hiện cả câu chưa trả lời, đúng vị trí trong buổi, để quay lại luyện được
    const answers =
      moduleId === "module-1"
        ? sessionQuestions(session.config).map((question, index) => saved.find((item) => item.index === index)?.review ?? toAnswerReview(question.content, ""))
        : saved.map((item) => item.review).filter((review) => review.transcript);

    const result: InterviewResultPayload = {
      id,
      sessionId: moduleId === "module-1" ? id : undefined,
      moduleId,
      role: meta.roleName ?? "",
      level: meta.experienceLevelName ?? "",
      createdAt: session.started_at,
      answers,
      retakesLeft: moduleId === "module-2" && session.status === "completed" ? retakesLeft(session.config) : undefined,
    };
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    console.error("GET /api/interview/results/[id]:", error);
    return NextResponse.json({ error: "RESULT_LOAD_FAILED" }, { status: 500 });
  }
}
