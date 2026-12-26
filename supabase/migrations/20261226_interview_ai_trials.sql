-- Lượt AI góp ý thử của phân hệ luyện phỏng vấn, và khóa quyền tự ghi vào các bảng tính lượt.
-- Chạy TRƯỚC khi triển khai mã mới: thiếu các hàm này, trang báo "chưa góp ý được" thay vì gọi AI miễn phí.
-- An toàn khi chạy lại. Hoàn tác: supabase/rollbacks/20261226_interview_ai_trials_down.sql

-- used  : số lượt đã dùng, là lượt có góp ý
-- calls : số lần đã gọi AI, kể cả bản ghi không nghe rõ; chặn việc gửi bản ghi trống mãi
create table if not exists public.interview_ai_trials (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  used       integer not null default 0 check (used >= 0),
  calls      integer not null default 0 check (calls >= 0),
  updated_at timestamptz not null default now()
);

-- Không có policy nào: người dùng không đọc hay sửa được, chỉ máy chủ (service role) gọi hàm bên dưới.
alter table public.interview_ai_trials enable row level security;
revoke all on table public.interview_ai_trials from anon, authenticated;

-- Trừ một lượt trong một câu lệnh, nên hai yêu cầu cùng lúc không dùng chung một lượt.
-- Trả về số lượt còn lại, hoặc null nếu đã hết.
create or replace function public.interview_trial_take(p_user uuid, p_limit int, p_max_calls int)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  now_used int;
begin
  insert into public.interview_ai_trials (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.interview_ai_trials
     set used = used + 1, calls = calls + 1, updated_at = now()
   where user_id = p_user and used < p_limit and calls < p_max_calls
  returning used into now_used;
  return p_limit - now_used;
end;
$$;

-- Trả lại lượt. p_keep_call = true khi AI đã chạy nhưng không nghe được lời nào.
create or replace function public.interview_trial_refund(p_user uuid, p_keep_call boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.interview_ai_trials
     set used = greatest(0, used - 1),
         calls = case when p_keep_call then calls else greatest(0, calls - 1) end,
         updated_at = now()
   where user_id = p_user;
$$;

revoke all on function public.interview_trial_take(uuid, int, int) from public, anon, authenticated;
revoke all on function public.interview_trial_refund(uuid, boolean) from public, anon, authenticated;
grant execute on function public.interview_trial_take(uuid, int, int) to service_role;
grant execute on function public.interview_trial_refund(uuid, boolean) to service_role;
grant select on table public.interview_ai_trials to service_role;

-- Số buổi đã dùng được đếm từ interview_sessions_v2. Trang web chỉ ghi các bảng này qua máy chủ,
-- nên người dùng chỉ cần quyền đọc dữ liệu của mình.
revoke insert, update, delete on table
  public.interview_sessions_v2,
  public.interview_answers,
  public.interview_answer_takes
from anon, authenticated;
