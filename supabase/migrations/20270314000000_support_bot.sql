-- «ក្រុមជំនួយ អេប លុយឆ្លាត» — the support team bot (founder, 3/12/2026 — lib/support-bot.ts). Additive.
--
-- 1. First steps: a member with no entry yet hears from the team once (a day after sign-up) and once more two days later
--    — the bot's private chat when Telegram is linked, else one note in the app's 🔔. support_nudges remembers each
--    stage, so nobody hears it twice; staff and paused accounts never do.
-- 2. Questions over the official bot: the reply to «💬 សួរក្រុមជំនួយ» becomes a support ticket.
-- 3. Tickets reach the founder through the official bot (the dispatcher), and the team's answer reaches the member's
--    private chat. Until now both went through the legacy per-user bot (telegram_settings), which no admin uses — so
--    an in-app question reached nobody. The legacy sends are removed; the dispatcher does both.

-- Has the member started? An entry, a debt or a bill in a workspace they own, or an entry they made in a shared one (some
-- bot paths leave created_by empty, so ownership counts too).
create or replace function public.member_has_entries(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.transactions t join public.workspaces w on w.id = t.workspace_id where w.user_id = p_user_id)
      or exists (select 1 from public.transactions t where t.created_by = p_user_id)
      or exists (select 1 from public.debts d join public.workspaces w on w.id = d.workspace_id where w.user_id = p_user_id)
      or exists (select 1 from public.recurring_bills b join public.workspaces w on w.id = b.workspace_id where w.user_id = p_user_id)
$$;
revoke all on function public.member_has_entries(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. First steps
-- ---------------------------------------------------------------------------
create table if not exists public.support_nudges (
  user_id uuid not null references auth.users (id) on delete cascade,
  stage   smallint not null check (stage in (1, 3)),
  channel text not null check (channel in ('telegram', 'app')),
  sent_at timestamptz not null default now(),
  primary key (user_id, stage)
);
alter table public.support_nudges enable row level security;
-- No policy: only the bot's security-definer functions read or write it.

-- The members due now, claimed in the same statement (a failed send is released with bot_first_steps_release, so the
-- next run catches it up). Members without Telegram get the 🔔 note here, for the first stage only.
create or replace function public.bot_first_steps_due(p_key text)
returns table (user_id uuid, chat_id bigint, language text, display_name text, stage smallint)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);

  -- Members who never recorded anything, between 1 and 150 days old (older ones belong to the dormancy notice).
  create temporary table if not exists pg_temp.fs_fresh (id uuid primary key, linked boolean) on commit drop;
  truncate pg_temp.fs_fresh;
  insert into pg_temp.fs_fresh (id, linked)
  select u.id, exists (select 1 from public.telegram_links l where l.user_id = u.id)
    from auth.users u
    join public.profiles p on p.id = u.id
   where p.account_status = 'ACTIVE'
     and not public.is_staff_user(u.id)
     and u.created_at <= now() - interval '1 day'
     and u.created_at > now() - interval '150 days'
     and not public.member_has_entries(u.id);

  -- Without Telegram: one note in the 🔔 of the member's own Personal workspace, once.
  with app as (
    insert into public.support_nudges (user_id, stage, channel)
    select f.id, 1, 'app' from pg_temp.fs_fresh f
     where not f.linked
       and exists (select 1 from public.workspaces w where w.user_id = f.id and w.type = 'PERSONAL')
    on conflict do nothing
    returning support_nudges.user_id
  )
  insert into public.notifications (workspace_id, title, message, type)
  select w.id,
         '👋 ក្រុមជំនួយ អេប លុយឆ្លាត',
         'ចាប់ផ្ដើមងាយណាស់៖ ចុច «កត់ត្រារហ័ស» លើទំព័រដើម ហើយកត់ចំណាយដំបូងរបស់បង ឧ. កាហ្វេ 8,000 ៛។ ភ្ជាប់ «តេលេក្រាមបត» ក្នុងការកំណត់ ដើម្បីកត់ដោយសំឡេង ឬថតបង្កាន់ដៃ។ មានសំណួរ? ចូល ម៉ឺនុយ › «ជំនួយ និងទំនាក់ទំនង»។',
         'SYSTEM'
    from app join public.workspaces w on w.user_id = app.user_id and w.type = 'PERSONAL';

  -- With Telegram: stage 1 a day after sign-up, stage 3 two days after stage 1.
  return query
    with due as (
      insert into public.support_nudges (user_id, stage, channel)
      select f.id, s.stage, 'telegram'
        from pg_temp.fs_fresh f
        cross join lateral (
          select 1::smallint as stage
           where not exists (select 1 from public.support_nudges n where n.user_id = f.id and n.stage = 1)
          union all
          select 3::smallint
           where exists (select 1 from public.support_nudges n where n.user_id = f.id and n.stage = 1 and n.channel = 'telegram' and n.sent_at <= now() - interval '2 days')
             and not exists (select 1 from public.support_nudges n where n.user_id = f.id and n.stage = 3)
        ) s
       where f.linked
      on conflict do nothing
      returning support_nudges.user_id, support_nudges.stage
    )
    select due.user_id, l.chat_id, l.language, p.display_name, due.stage
      from due
      join public.telegram_links l on l.user_id = due.user_id
      join public.profiles p on p.id = due.user_id;
end;
$$;
revoke all on function public.bot_first_steps_due(text) from public;
grant execute on function public.bot_first_steps_due(text) to anon, authenticated;

-- A send that did not arrive: released, so the next run tries again (a missed window is caught up, never skipped).
create or replace function public.bot_first_steps_release(p_key text, p_user_id uuid, p_stage smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  delete from public.support_nudges where user_id = p_user_id and stage = p_stage and channel = 'telegram';
end;
$$;
revoke all on function public.bot_first_steps_release(text, uuid, smallint) from public;
grant execute on function public.bot_first_steps_release(text, uuid, smallint) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Questions over the bot
-- ---------------------------------------------------------------------------
create table if not exists public.support_prompts (
  chat_id    bigint not null,
  message_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (chat_id, message_id)
);
alter table public.support_prompts enable row level security;

create or replace function public.bot_support_prompt(p_key text, p_chat_id bigint, p_message_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  delete from public.support_prompts where created_at < now() - interval '7 days';
  insert into public.support_prompts (chat_id, message_id) values (p_chat_id, p_message_id) on conflict do nothing;
end;
$$;
revoke all on function public.bot_support_prompt(text, bigint, bigint) from public;
grant execute on function public.bot_support_prompt(text, bigint, bigint) to anon, authenticated;

-- The reply to a prompt → a ticket for the linked member. Null when the message is not a reply to a prompt (or the
-- chat is not linked); else 'ok', 'short' (under 5 characters — the prompt stays) or 'limit' (the app's own limits).
create or replace function public.bot_support_from_reply(p_key text, p_chat_id bigint, p_message_id bigint, p_text text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
  body text := btrim(coalesce(p_text, ''));
begin
  perform public.require_bot(p_key);
  if not exists (select 1 from public.support_prompts where chat_id = p_chat_id and message_id = p_message_id) then
    return null;
  end if;
  select l.user_id into uid from public.telegram_links l where l.chat_id = p_chat_id;
  if uid is null then
    return null;
  end if;
  if char_length(body) < 5 then
    return 'short';
  end if;
  if (select count(*) from public.support_tickets where user_id = uid and created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.support_tickets where user_id = uid and status in ('OPEN', 'IN_PROGRESS')) >= 10 then
    return 'limit';
  end if;
  insert into public.support_tickets (user_id, category, message, context)
  values (uid, 'OTHER', left(body, 2000), jsonb_build_object('via', 'bot'));
  delete from public.support_prompts where chat_id = p_chat_id and message_id = p_message_id;
  return 'ok';
end;
$$;
revoke all on function public.bot_support_from_reply(text, bigint, bigint, text) from public;
grant execute on function public.bot_support_from_reply(text, bigint, bigint, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Tickets and answers through the official bot
-- ---------------------------------------------------------------------------
alter table public.support_tickets add column if not exists notified_at timestamptz;
alter table public.support_tickets add column if not exists reply_sent_at timestamptz;
-- What exists today is already known (or answered): nothing old is announced again.
update public.support_tickets set notified_at = coalesce(notified_at, created_at) where notified_at is null and created_at < now();
update public.support_tickets set reply_sent_at = coalesce(reply_sent_at, replied_at) where reply_sent_at is null and replied_at is not null;

-- New tickets for the founder, claimed in the same statement (the webhook and the dispatcher never both send one);
-- released with bot_support_release when no chat was reached, so it is tried again for 7 days.
create or replace function public.bot_support_pending(p_key text)
returns table (id uuid, category text, message text, via text, display_name text, email text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  return query
    with claimed as (
      update public.support_tickets s set notified_at = now()
       where s.id in (select x.id from public.support_tickets x
                       where x.notified_at is null and x.created_at > now() - interval '7 days'
                       order by x.created_at limit 20 for update skip locked)
      returning s.id, s.user_id, s.category, s.message, s.context
    )
    select c.id, c.category, c.message, coalesce(c.context ->> 'via', 'app'), p.display_name, u.email::text
      from claimed c
      join auth.users u on u.id = c.user_id
      left join public.profiles p on p.id = c.user_id;
end;
$$;
revoke all on function public.bot_support_pending(text) from public;
grant execute on function public.bot_support_pending(text) to anon, authenticated;

-- A claim that reached nobody: released, tried again on the next run. p_what: 'ticket' or 'reply'.
create or replace function public.bot_support_release(p_key text, p_id uuid, p_what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  if p_what = 'ticket' then
    update public.support_tickets set notified_at = null where id = p_id;
  elsif p_what = 'reply' then
    update public.support_tickets set reply_sent_at = null where id = p_id;
  end if;
end;
$$;
revoke all on function public.bot_support_release(text, uuid, text) from public;
grant execute on function public.bot_support_release(text, uuid, text) to anon, authenticated;

-- Answers waiting to reach a member with Telegram, claimed like the tickets (without Telegram, the member reads it on
-- the app's Help page).
create or replace function public.bot_support_replies_pending(p_key text)
returns table (id uuid, chat_id bigint, language text, reply text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  return query
    with claimed as (
      update public.support_tickets s set reply_sent_at = now()
       where s.id in (select x.id from public.support_tickets x
                       join public.telegram_links l on l.user_id = x.user_id
                       where x.admin_reply is not null and x.reply_sent_at is null
                         and x.replied_at > now() - interval '7 days'
                       order by x.replied_at limit 20 for update of x skip locked)
      returning s.id, s.user_id, s.admin_reply
    )
    select c.id, l.chat_id, l.language, c.admin_reply
      from claimed c join public.telegram_links l on l.user_id = c.user_id;
end;
$$;
revoke all on function public.bot_support_replies_pending(text) from public;
grant execute on function public.bot_support_replies_pending(text) to anon, authenticated;


-- The app's Help page: the same checks and limits as before, without the legacy per-user bot (the dispatcher now tells
-- the founder through the official bot — bot_support_pending).
create or replace function public.submit_support_ticket(p_category text, p_message text, p_contact text, p_context jsonb)
returns public.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  ticket public.support_tickets;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if (select count(*) from public.support_tickets where user_id = uid and created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.support_tickets where user_id = uid and status in ('OPEN', 'IN_PROGRESS')) >= 10 then
    raise exception 'too_many_tickets' using errcode = 'P0001';
  end if;
  insert into public.support_tickets (user_id, category, message, contact, context)
  values (
    uid, upper(p_category), btrim(p_message), left(nullif(btrim(p_contact), ''), 80),
    case when jsonb_typeof(p_context) = 'object' then p_context else '{}'::jsonb end
  )
  returning * into ticket;
  return ticket;
end;
$$;

-- Admin › Support: the answer is saved; the dispatcher delivers it to the member's private chat (reply_sent_at).
create or replace function public.admin_update_ticket(p_ticket_id uuid, p_status text, p_reply text)
returns public.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.support_tickets;
  reply text := left(nullif(btrim(p_reply), ''), 2000);
begin
  -- Any staff (support included), as re-scoped by 20261102000000_staff_roles — never back to admins only.
  perform public.require_staff();
  if p_status not in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update public.support_tickets
  set status = p_status,
      admin_reply = coalesce(reply, admin_reply),
      replied_at = case when reply is not null then now() else replied_at end,
      reply_sent_at = case when reply is not null then null else reply_sent_at end,
      updated_at = now()
  where id = p_ticket_id
  returning * into ticket;
  if not found then
    raise exception 'ticket not found' using errcode = 'P0002';
  end if;
  return ticket;
end;
$$;

-- The nightly report's 👥 line: how the members are getting started (counts only).
create or replace function public.bot_member_progress(p_key text, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t0 timestamptz := (p_day::timestamp at time zone 'Asia/Phnom_Penh');
  t1 timestamptz := ((p_day + 1)::timestamp at time zone 'Asia/Phnom_Penh');
begin
  perform public.require_bot(p_key);
  return jsonb_build_object(
    'members', (select count(*) from auth.users u where not public.is_staff_user(u.id)),
    'active_week', (select count(distinct w.user_id) from public.transactions t join public.workspaces w on w.id = t.workspace_id
                     where t.created_at > t1 - interval '7 days' and t.created_at < t1 and not public.is_staff_user(w.user_id)),
    'not_started', (select count(*) from auth.users u where not public.is_staff_user(u.id)
                     and not public.member_has_entries(u.id)),
    'helped_today', (select count(*) from public.support_nudges n where n.sent_at >= t0 and n.sent_at < t1),
    'open_questions', (select count(*) from public.support_tickets s where s.status in ('OPEN', 'IN_PROGRESS'))
  );
end;
$$;
revoke all on function public.bot_member_progress(text, date) from public;
grant execute on function public.bot_member_progress(text, date) to anon, authenticated;
