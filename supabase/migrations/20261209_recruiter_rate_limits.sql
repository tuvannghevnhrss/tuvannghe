-- Giới hạn lượt gọi API của phân hệ Nhà tuyển dụng (/api/nhatuyendung/*).
-- Chỉ lưu SỐ LƯỢT theo người dùng và khung giờ/ngày; tuyệt đối không lưu nội dung request.
-- An toàn khi chạy lại. Hoàn tác: supabase/rollbacks/20261209_recruiter_rate_limits_down.sql

create table if not exists public.recruiter_rate_limits (
  user_id      uuid        not null,
  bucket       text        not null,
  window_start timestamptz not null,
  count        integer     not null default 0,
  primary key (user_id, bucket, window_start)
);

-- Bật RLS và KHÔNG tạo policy nào: client (anon, authenticated) không đọc/ghi trực tiếp được.
-- Chỉ hàm security definer bên dưới (và service role) chạm vào bảng.
alter table public.recruiter_rate_limits enable row level security;
revoke all on table public.recruiter_rate_limits from anon, authenticated;

-- Ghi nhận một lượt gọi và cho biết có được phép không.
--   p_bucket : extract | analyze | rewrite | test
--   p_limit  : số lượt tối đa trong khung
--   p_window : 'hour' (mặc định) hoặc 'day'; khung làm tròn theo giờ Việt Nam (ngày bắt đầu lúc 00:00 giờ VN)
-- Lượt bị từ chối vẫn được đếm, nên gọi dồn dập không làm khung mau trống hơn.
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
  if p_bucket not in ('extract', 'analyze', 'rewrite', 'test') then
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

-- Xóa bản ghi cũ hơn 2 ngày; trả về số dòng đã xóa. Chỉ chủ sở hữu/service role gọi được.
create or replace function public.recruiter_rate_limits_cleanup()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  removed int;
begin
  delete from public.recruiter_rate_limits where window_start < now() - interval '2 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.recruiter_hit(text, int, text) from public, anon;
grant execute on function public.recruiter_hit(text, int, text) to authenticated;
revoke all on function public.recruiter_rate_limits_cleanup() from public, anon, authenticated;

-- Tùy chọn: dọn mỗi giờ bằng pg_cron (bật extension pg_cron trong Supabase trước):
--   select cron.schedule('recruiter-rate-limits-cleanup', '17 * * * *', $$select public.recruiter_rate_limits_cleanup()$$);
