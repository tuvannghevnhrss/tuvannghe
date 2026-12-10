-- Thêm loại giới hạn "jd" (AI soạn JD, /api/nhatuyendung/ai/jd) vào hàm recruiter_hit.
-- Chạy SAU 20261209_recruiter_rate_limits.sql. Chỉ đổi danh sách tên bucket được chấp nhận; không đổi bảng hay quyền.
-- An toàn khi chạy lại. Hoàn tác: supabase/rollbacks/20261210_recruiter_rate_limits_jd_down.sql

create or replace function public.recruiter_hit(p_bucket text, p_limit int, p_window text default 'hour')
returns table (allowed boolean, retry_after_seconds int)
language plpgsql
security definer
set search_path = public
as $$
declare
  uid       uuid := auth.uid();
  win_start timestamptz;
  win_len   interval;
  used      int;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  -- chỉ nhận tên bucket/khung đã biết để người dùng không tự tạo vô hạn dòng
  if p_bucket not in ('extract', 'analyze', 'rewrite', 'jd', 'test') then
    raise exception 'unknown bucket' using errcode = '22023';
  end if;
  if p_window not in ('hour', 'day') then
    raise exception 'unknown window' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 then
    raise exception 'invalid limit' using errcode = '22023';
  end if;

  win_start := date_trunc(p_window, now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh';
  win_len   := case p_window when 'hour' then interval '1 hour' else interval '1 day' end;

  insert into public.recruiter_rate_limits as r (user_id, bucket, window_start, count)
  values (uid, p_bucket, win_start, 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning r.count into used;

  -- thỉnh thoảng dọn bản ghi cũ (xem thêm lịch pg_cron bên dưới)
  if random() < 0.01 then
    perform public.recruiter_rate_limits_cleanup();
  end if;

  allowed := used <= p_limit;
  retry_after_seconds := case
    when allowed then 0
    else greatest(1, ceil(extract(epoch from (win_start + win_len - now())))::int)
  end;
  return next;
end;
$$;

-- create or replace giữ nguyên quyền đã cấp, nhưng khai báo lại cho chắc.
revoke all on function public.recruiter_hit(text, int, text) from public, anon;
grant execute on function public.recruiter_hit(text, int, text) to authenticated;
