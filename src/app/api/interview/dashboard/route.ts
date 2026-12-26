import { NextResponse } from "next/server";
import { commonMissing, hasReview, isReady, missingParts } from "@/lib/interview/review";
import type { InterviewAnswerReview, ProgressPayload } from "@/lib/interview/types";
import { moduleIdFromDb } from "../_lib/access";
import { requireInterviewUser } from "../_lib/auth";
import { loadReviews } from "../_lib/reviews";
import { createInterviewSupabaseClient } from "../_lib/supabase";

const RECENT_SESSIONS = 10;

export async function GET() {
  try {
    const user = await requireInterviewUser();
    const db = createInterviewSupabaseClient();
    const { data: rows, error } = await db
      .from("interview_sessions_v2")
      .select("id, module_type, status, started_at, config")
      .eq("user_id", user.id)
      .neq("status", "draft") // chưa trả lời câu nào
      .order("started_at", { ascending: false })
      .limit(RECENT_SESSIONS);
    if (error) throw error;

    const sessions = rows ?? [];
    const bySession = await loadReviews(db, sessions.map((session) => session.id));

    /* Mới nhất trước: lần gặp đầu tiên của một câu là lần luyện gần nhất */
    const reviewed: InterviewAnswerReview[] = [];
    const questions = new Map<string, ProgressPayload["questions"][number]>();
    for (const session of sessions) {
      for (const { review } of bySession.get(session.id) ?? []) {
        if (!hasReview(review)) continue;
        reviewed.push(review);
        const seen = questions.get(review.question);
        if (seen) seen.times += 1;
        else questions.set(review.question, { question: review.question, times: 1, ready: isReady(review), missing: missingParts(review)[0]?.title ?? null });
      }
    }
    const missing = commonMissing(reviewed);

    const payload: ProgressPayload = {
      missing: missing && { ...missing, total: reviewed.length },
      questions: [...questions.values()],
      sessions: sessions.map((session) => {
        const answers = (bySession.get(session.id) ?? []).filter(({ review }) => review.transcript);
        const meta = session.config?.session_meta ?? {};
        return {
          id: session.id,
          moduleId: moduleIdFromDb(session.module_type),
          role: meta.roleName ?? "",
          level: meta.experienceLevelName ?? "",
          createdAt: session.started_at,
          done: session.status === "completed",
          answered: answers.length,
          ready: answers.filter(({ review }) => isReady(review)).length,
          weak: answers.filter(({ review }) => hasReview(review) && !isReady(review)).map(({ index }) => index),
        };
      }),
    };
    return NextResponse.json(payload);
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    console.error("GET /api/interview/dashboard:", error);
    return NextResponse.json({ error: "DASHBOARD_LOAD_FAILED" }, { status: 500 });
  }
}
