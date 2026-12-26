import { TRIAL_REVIEWS } from "@/lib/interview/trial";
import { NoSpeechError } from "./ai";
import { createInterviewSupabaseClient } from "./supabase";

/** Tính cả những lần không nghe rõ, để không gửi bản ghi trống mãi được. */
const MAX_CALLS = TRIAL_REVIEWS * 4;

export class TrialUsedError extends Error {
  constructor() {
    super("TRIAL_USED");
  }
}

/** Số lượt góp ý thử còn lại của tài khoản. */
export async function trialLeft(userId: string): Promise<number> {
  const { data, error } = await createInterviewSupabaseClient().from("interview_ai_trials").select("used, calls").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) return TRIAL_REVIEWS;
  return data.calls >= MAX_CALLS ? 0 : Math.max(0, TRIAL_REVIEWS - data.used);
}

/** Trừ một lượt rồi mới gọi AI. AI lỗi hoặc không nghe được lời thì trả lại lượt. */
export async function withTrial<T>(userId: string, run: () => Promise<T>): Promise<{ value: T; left: number }> {
  const db = createInterviewSupabaseClient();
  const { data: left, error } = await db.rpc("interview_trial_take", { p_user: userId, p_limit: TRIAL_REVIEWS, p_max_calls: MAX_CALLS });
  if (error) throw error;
  if (left === null) throw new TrialUsedError();
  try {
    return { value: await run(), left };
  } catch (runError) {
    const { error: refundError } = await db.rpc("interview_trial_refund", { p_user: userId, p_keep_call: runError instanceof NoSpeechError });
    if (refundError) console.error("trial refund failed:", refundError.message);
    throw runError;
  }
}
