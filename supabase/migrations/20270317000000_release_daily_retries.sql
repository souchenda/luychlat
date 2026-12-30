-- A job that reached no one, or whose source was down, is tried again (founder, 30/12/2026 — the ops sweep):
--   integrity-nbc / integrity-gold  the «source late» note to the founder reached 0 chats (10:15 on 30/12) and was never
--                                   sent again — released (bot_release_daily), the next slot of the day sends it;
--   atm-sync / islamic-places-sync  the Sunday OpenStreetMap refresh failed 3 Sundays of 4 (6–20/12) and waited a week —
--                                   a failure writes «<job>-retry» for the next day, and that day tries once more
--                                   (bot_daily_ran reads it), until a try succeeds: one try a day, never every minute.
-- Still the bot's key only, and a fixed list of jobs.
create or replace function public.bot_release_daily(p_key text, p_job text, p_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  if p_job !~ '^(poster-[a-z]+|integrity-(nbc|gold))$' then
    raise exception 'invalid job' using errcode = '22023';
  end if;
  delete from public.bot_daily_runs where job = p_job and day = p_day;
end;
$$;
revoke all on function public.bot_release_daily(text, text, date) from public;
grant execute on function public.bot_release_daily(text, text, date) to anon, authenticated;

-- Read only: was this job claimed (or this retry written) for that day?
create or replace function public.bot_daily_ran(p_key text, p_job text, p_day date)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  return exists (select 1 from public.bot_daily_runs where job = p_job and day = p_day);
end;
$$;
revoke all on function public.bot_daily_ran(text, text, date) from public;
grant execute on function public.bot_daily_ran(text, text, date) to anon, authenticated;

select public.apply_security_gate();
