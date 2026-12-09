-- Hoàn tác 20261209_recruiter_rate_limits.sql. Giới hạn lượt sẽ quay về chế độ dự phòng trong bộ nhớ.
drop function if exists public.recruiter_hit(text, int, text);
drop function if exists public.recruiter_rate_limits_cleanup();
drop table if exists public.recruiter_rate_limits;
