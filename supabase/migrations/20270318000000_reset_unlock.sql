-- «✅ គឺខ្ញុំ — ផ្ញើកូដថ្មី» (founder, 31/12/2026 — independent review of 20270316000000): 10 wrong reset codes lock an
-- account's password reset for 24 hours, so anyone who knows a member's number could lock them out on purpose, every
-- day. The lock alert in the owner's own Telegram chat now carries a button: the chat linked to the account proves the
-- owner, so a tap lifts the lock and sends a fresh code there. Wrong codes before the tap no longer count; a new lock
-- after it alerts the owner again.

-- When the owner last lifted the lock from their chat.
create table if not exists public.reset_unlocks (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  unlocked_at timestamptz not null default now()
);
alter table public.reset_unlocks enable row level security;
revoke all on public.reset_unlocks from anon, authenticated;

-- The button's one-time key, made when the alert is claimed for sending.
alter table public.reset_lock_alerts add column if not exists unlock_token text;
create unique index if not exists reset_lock_alerts_unlock_token_idx on public.reset_lock_alerts (unlock_token);

-- Wrong codes in the last 24 hours, counted only after the owner's last unlock.
create or replace function public.reset_wrong_24h(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(r.attempts), 0)::integer from public.password_resets r
  where r.user_id = p_user
    and r.created_at > greatest(
      now() - interval '24 hours',
      coalesce((select u.unlocked_at from public.reset_unlocks u where u.user_id = p_user), '-infinity'::timestamptz)
    );
$$;
revoke all on function public.reset_wrong_24h(uuid) from public, anon, authenticated;

-- Bot (server): the owners to tell, claimed once, now with the button's key. The return shape changes → drop first.
drop function if exists public.bot_reset_lock_alerts_pending(text);
create function public.bot_reset_lock_alerts_pending(p_key text)
returns table (user_id uuid, chat_id bigint, language text, unlock_token text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  return query
    with due as (
      select a.user_id, a.day from public.reset_lock_alerts a
      where a.sent_at is null and a.created_at > now() - interval '2 days'
      order by a.created_at limit 20
      for update skip locked
    ), claimed as (
      update public.reset_lock_alerts a
      set sent_at = now(), unlock_token = coalesce(a.unlock_token, encode(extensions.gen_random_bytes(16), 'hex'))
      from due where a.user_id = due.user_id and a.day = due.day
      returning a.user_id, a.unlock_token
    )
    select c.user_id, l.chat_id, l.language::text, c.unlock_token
    from claimed c join public.telegram_links l on l.user_id = c.user_id;
end;
$$;
revoke all on function public.bot_reset_lock_alerts_pending(text) from public;
grant execute on function public.bot_reset_lock_alerts_pending(text) to anon, authenticated;

-- Bot (server): the owner tapped the button in a private chat. Only the chat linked to the account, only within a day of
-- the alert, only once (the alert row goes, so a later lock alerts again). Lifts the lock and issues a fresh 10-minute
-- code for that chat.
create or replace function public.bot_reset_unlock(p_key text, p_chat_id bigint, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.reset_lock_alerts;
  link record;
  code text;
begin
  perform public.require_bot(p_key);
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('status', 'gone');
  end if;
  select * into a from public.reset_lock_alerts
  where unlock_token = p_token and sent_at > now() - interval '24 hours'
  for update;
  if not found then
    return jsonb_build_object('status', 'gone');
  end if;
  select l.chat_id, l.language::text as language into link from public.telegram_links l where l.user_id = a.user_id;
  if link.chat_id is null or link.chat_id <> p_chat_id then
    return jsonb_build_object('status', 'gone');
  end if;
  insert into public.reset_unlocks (user_id, unlocked_at) values (a.user_id, now())
  on conflict (user_id) do update set unlocked_at = excluded.unlocked_at;
  delete from public.reset_lock_alerts where user_id = a.user_id and day = a.day;
  -- Any code still open was voided by the lock; the fresh one goes to this chat only.
  update public.password_resets set code_hash = null where user_id = a.user_id and used_at is null;
  code := public.reset_new_code();
  insert into public.password_resets (user_id, link_token, chat_id, code_hash, code_expires_at)
  values (a.user_id, encode(extensions.gen_random_bytes(16), 'hex'), p_chat_id, public.reset_hash(code), now() + interval '10 minutes');
  return jsonb_build_object('status', 'ok', 'code', code, 'language', link.language);
end;
$$;
revoke all on function public.bot_reset_unlock(text, bigint, text) from public;
grant execute on function public.bot_reset_unlock(text, bigint, text) to anon, authenticated;
