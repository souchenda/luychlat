-- Security hardening (founder, 30/12/2026 — the security-auditor's findings; read-only audit, fixes here).
--
-- 1. Password reset: at most 10 wrong codes per account in 24 hours, across every code (before: 3 codes per 15 minutes
--    × 5 tries ≈ 1,440 guesses a day at a 6-digit code). Then no new code and no check for the rest of the 24 hours,
--    and the owner is told on Telegram once (reset_lock_alerts → lib/server/reset-alerts.ts). A new password needs 8
--    characters (was 6).
-- 2. admin_set_bot (the bot key's hash every bot_* function trusts) → super admin only.
-- 3. A goal's cover photo must be the member's own upload (like receipts and debt photos).
-- 4. pg_net: noted below — not revocable from here.

-- 1. ---------------------------------------------------------------------------------------------------------------
create or replace function public.reset_wrong_24h(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(r.attempts), 0)::integer from public.password_resets r
  where r.user_id = p_user and r.created_at > now() - interval '24 hours';
$$;
revoke all on function public.reset_wrong_24h(uuid) from public, anon, authenticated;

-- Wrong codes allowed per account per 24 hours.
create or replace function public.reset_wrong_cap()
returns integer language sql immutable set search_path = '' as $$ select 10 $$;
revoke all on function public.reset_wrong_cap() from public, anon, authenticated;

create table if not exists public.reset_lock_alerts (
  user_id    uuid not null references auth.users (id) on delete cascade,
  day        date not null default (now() at time zone 'Asia/Phnom_Penh')::date,
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  primary key (user_id, day)
);
alter table public.reset_lock_alerts enable row level security;
revoke all on public.reset_lock_alerts from anon, authenticated;

create or replace function public.bot_reset_start(p_key text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
  link record;
  token text := encode(extensions.gen_random_bytes(16), 'hex');
  code text;
  recent integer;
begin
  perform public.require_bot(p_key);
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is not null then
    select count(*) into recent from public.password_resets where user_id = uid and created_at > now() - interval '15 minutes';
    if recent >= 3 or public.reset_wrong_24h(uid) >= public.reset_wrong_cap() then
      return jsonb_build_object('status', 'rate_limited');
    end if;
    select l.chat_id, l.language into link from public.telegram_links l where l.user_id = uid;
  end if;
  if uid is not null and link.chat_id is not null then
    code := public.reset_new_code();
    insert into public.password_resets (user_id, link_token, chat_id, code_hash, code_expires_at)
    values (uid, token, link.chat_id, public.reset_hash(code), now() + interval '10 minutes');
    return jsonb_build_object('status', 'ok', 'link_token', token, 'chat_id', link.chat_id, 'language', link.language, 'code', code);
  end if;
  insert into public.password_resets (user_id, link_token) values (uid, token);
  return jsonb_build_object('status', 'ok', 'link_token', token);
end;
$$;

-- App (anyone): the code typed in → a 10-minute grant. 5 tries per code, 10 wrong per account per 24 hours. Null for
-- every failure (no exception: it would roll back the counted try).
create or replace function public.reset_verify_code(p_email text, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
  r public.password_resets;
  grant_token text;
begin
  if p_code is null or p_code !~ '^[0-9]{6}$' then
    return null;
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    return null;
  end if;
  -- Locked for the rest of the 24 hours: not even the right code opens it.
  if public.reset_wrong_24h(uid) >= public.reset_wrong_cap() then
    return null;
  end if;
  select * into r from public.password_resets
  where user_id = uid and code_hash is not null and used_at is null and code_expires_at > now()
  order by created_at desc limit 1
  for update;
  if not found then
    return null;
  end if;
  if r.attempts >= 5 then
    update public.password_resets set code_hash = null where id = r.id;
    return null;
  end if;
  if r.code_hash <> public.reset_hash(p_code) then
    update public.password_resets set attempts = attempts + 1 where id = r.id;
    if public.reset_wrong_24h(uid) >= public.reset_wrong_cap() then
      -- The owner hears it once a day; every open code of the account stops working.
      update public.password_resets set code_hash = null where user_id = uid and used_at is null;
      insert into public.reset_lock_alerts (user_id) values (uid) on conflict do nothing;
    end if;
    return null;
  end if;
  grant_token := encode(extensions.gen_random_bytes(24), 'hex');
  update public.password_resets
  set code_hash = null, grant_hash = public.reset_hash(grant_token), grant_expires_at = now() + interval '10 minutes'
  where id = r.id;
  return grant_token;
end;
$$;

-- App (anyone holding a grant): the new password, at least 8 characters. Every session of the account ends.
create or replace function public.reset_set_password(p_grant text, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.password_resets;
begin
  if coalesce(length(p_password), 0) < 8 or length(p_password) > 72 then
    raise exception 'weak_password' using errcode = '22023';
  end if;
  select * into r from public.password_resets
  where grant_hash = public.reset_hash(coalesce(p_grant, '')) and used_at is null and grant_expires_at > now()
  for update;
  if not found then
    raise exception 'invalid_grant' using errcode = '22023';
  end if;
  update auth.users
  set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
  where id = r.user_id;
  delete from auth.sessions where user_id = r.user_id;
  update public.password_resets set used_at = now(), grant_hash = null where id = r.id;
  update public.password_resets set used_at = now() where user_id = r.user_id and used_at is null;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.bot_reset_start(text, text)',
    'public.reset_verify_code(text, text)',
    'public.reset_set_password(text, text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- Bot (server): the owners to tell, claimed once (sent_at set before sending; released if no chat was reached).
create or replace function public.bot_reset_lock_alerts_pending(p_key text)
returns table (user_id uuid, chat_id bigint, language text)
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
      update public.reset_lock_alerts a set sent_at = now()
      from due where a.user_id = due.user_id and a.day = due.day
      returning a.user_id
    )
    select c.user_id, l.chat_id, l.language::text
    from claimed c join public.telegram_links l on l.user_id = c.user_id;
end;
$$;
revoke all on function public.bot_reset_lock_alerts_pending(text) from public;
grant execute on function public.bot_reset_lock_alerts_pending(text) to anon, authenticated;

create or replace function public.bot_reset_lock_alert_release(p_key text, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  update public.reset_lock_alerts set sent_at = null where user_id = p_user and sent_at > now() - interval '10 minutes';
end;
$$;
revoke all on function public.bot_reset_lock_alert_release(text, uuid) from public;
grant execute on function public.bot_reset_lock_alert_release(text, uuid) to anon, authenticated;

-- 2. ---------------------------------------------------------------------------------------------------------------
create or replace function public.admin_set_bot(p_key_hash text, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_super_admin();
  insert into public.bot_config (id, key_hash, username, updated_at) values (1, lower(p_key_hash), p_username, now())
  on conflict (id) do update set key_hash = excluded.key_hash, username = excluded.username, updated_at = now();
  insert into public.app_settings (key, value, updated_at) values ('telegram_bot', jsonb_build_object('username', p_username), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;
revoke all on function public.admin_set_bot(text, text) from public, anon;
grant execute on function public.admin_set_bot(text, text) to authenticated;

-- 3. ---------------------------------------------------------------------------------------------------------------
create or replace function public.guard_goal_cover()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  -- The server and the bot (no user) are trusted, as for receipts and debt photos; removing a cover is always allowed.
  if uid is null or new.cover_path is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.cover_path is not distinct from old.cover_path then
    return new;
  end if;
  -- goal-covers/<uploader>/<file>: only your own upload can be a cover.
  if split_part(new.cover_path, '/', 1) <> uid::text then
    raise exception 'cover must be your own upload' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_goal_cover() from public, anon, authenticated;
drop trigger if exists wallets_accounts_guard_cover on public.wallets_accounts;
create trigger wallets_accounts_guard_cover
  before insert or update of cover_path on public.wallets_accounts
  for each row execute function public.guard_goal_cover();

-- 4. pg_net: its EXECUTE grants belong to supabase_admin, so this role cannot revoke them (a dry run on 30/12 changed
--    nothing). The `net` schema is not among the API's exposed schemas by default, so the app's users cannot reach it
--    over PostgREST; checking that setting is the founder's, in the Supabase dashboard (API › Exposed schemas).

select public.apply_security_gate();
