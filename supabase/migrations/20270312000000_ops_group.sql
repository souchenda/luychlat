-- «LCA Ops» (founder, 30/11/2026 — «split the bot? it looks messy, hard to follow»): the founder's private chat with the
-- bot mixed two kinds of message — the system's (deploy cards, the website card, function alerts, server health, the
-- nightly and end-of-day reports) and his own money (DL MEAT SUPPLY payments, bill reminders). A super admin sends
-- /setopsgroup inside a private Telegram group with Topics on: the bot opens one topic per kind (lib/ops-route.ts) and the
-- system messages go there; money never goes to a group and stays in the private chat. Unset: unchanged. Additive only.

alter table public.bot_config add column if not exists ops_chat_id bigint;
alter table public.bot_config add column if not exists ops_topics jsonb not null default '{}'::jsonb;

/** The ops group and its topics ({"deploy": 12, "alerts": 14, "reports": 16}), or null when not set. */
create or replace function public.bot_ops_route(p_key text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.bot_config;
begin
  perform public.require_bot(p_key);
  select * into c from public.bot_config where id = 1;
  if c.ops_chat_id is null then return null; end if;
  return jsonb_build_object('chat_id', c.ops_chat_id, 'topics', coalesce(c.ops_topics, '{}'::jsonb));
end;
$$;

/** /setopsgroup from inside a group: `p_actor` is the Telegram user who sent it — a super admin only. Audited. */
create or replace function public.bot_set_ops_chat(p_key text, p_chat_id bigint, p_actor bigint, p_topics jsonb)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
begin
  perform public.require_bot(p_key);
  if p_chat_id is null or p_chat_id >= 0 then raise exception 'a group chat id is negative' using errcode = '22023'; end if;
  if p_topics is null or jsonb_typeof(p_topics) <> 'object' or length(p_topics::text) > 500 then
    raise exception 'invalid topics' using errcode = '22023';
  end if;
  actor := public.tip_chat_super_admin(p_actor);
  if actor is null then raise exception 'super admin only' using errcode = '42501'; end if;
  update public.bot_config set ops_chat_id = p_chat_id, ops_topics = p_topics, updated_at = now() where id = 1;
  -- Never left by the «no pool linked» sweep.
  delete from public.telegram_groups where chat_id = p_chat_id;
  perform public.audit('OPS_GROUP_SET', actor, null, p_chat_id::text, actor);
  return p_chat_id;
end;
$$;

/** Is this super admin allowed (checked before the bot opens the topics). */
create or replace function public.bot_is_super_admin_tg(p_key text, p_actor bigint)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_bot(p_key);
  return public.tip_chat_super_admin(p_actor) is not null;
end;
$$;

-- The bot reaches the database as anon, its key checked inside (require_bot) — granted like every bot_* function.
revoke all on function public.bot_ops_route(text) from public;
revoke all on function public.bot_set_ops_chat(text, bigint, bigint, jsonb) from public;
revoke all on function public.bot_is_super_admin_tg(text, bigint) from public;
grant execute on function public.bot_ops_route(text) to anon, authenticated;
grant execute on function public.bot_set_ops_chat(text, bigint, bigint, jsonb) to anon, authenticated;
grant execute on function public.bot_is_super_admin_tg(text, bigint) to anon, authenticated;

select public.apply_security_gate();
