-- Hoàn tác 20261226_interview_ai_trials.sql. Xóa số lượt thử đã đếm.
grant insert, update on table public.interview_sessions_v2 to authenticated;
grant insert on table public.interview_answers, public.interview_answer_takes to authenticated;

drop function if exists public.interview_trial_take(uuid, int, int);
drop function if exists public.interview_trial_refund(uuid, boolean);
drop table if exists public.interview_ai_trials;
