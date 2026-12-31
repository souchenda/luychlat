-- A held KHQR sale is asked about again, once a day, until a wallet is picked (money audit, 31/12/2026: one sale had
-- waited 13 days — the owner was asked once, on the day it arrived). The bot claims what is due (09:00, 12:00, 18:00
-- Cambodia time — at most one reminder a day per payment) and gives a claim back when the reminder reached no chat, so
-- the next slot tries again. Nothing is ever booked here: the owner still taps the wallet (bot_held_book).
alter table public.bot_held_payments add column if not exists reminded_at timestamptz;

create or replace function public.bot_held_remind_claim(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  got jsonb;
begin
  perform public.require_bot(p_key);
  with due as (
    select h.id from public.bot_held_payments h
     where h.kind = 'KHQR' and h.booked_at is null and h.workspace_id is not null
       and h.created_at < now() - interval '20 hours'
       and coalesce(h.reminded_at, h.created_at) < now() - interval '20 hours'
     order by h.created_at
     limit 20
     for update skip locked
  ), claimed as (
    update public.bot_held_payments h set reminded_at = now()
      from due where h.id = due.id
    returning h.id, h.workspace_id, h.payload, h.choices, h.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'held_id', c.id, 'workspace_id', c.workspace_id, 'choices', c.choices,
           'workspace', (select w.name from public.workspaces w where w.id = c.workspace_id),
           'amount', (c.payload ->> 'amount')::numeric, 'currency', upper(c.payload ->> 'currency'),
           'bank', c.payload ->> 'bank', 'payer', nullif(btrim(coalesce(c.payload ->> 'payer', '')), ''),
           'since', (c.created_at at time zone 'Asia/Phnom_Penh')::date)), '[]'::jsonb)
    into got
    from claimed c;
  return got;
end;
$$;
revoke all on function public.bot_held_remind_claim(text) from public, anon, authenticated;
grant execute on function public.bot_held_remind_claim(text) to anon, authenticated;

-- Reached no chat: the next slot of the day tries again (CLAUDE.md › a missed window is caught up, not skipped).
create or replace function public.bot_held_remind_release(p_key text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_bot(p_key);
  update public.bot_held_payments set reminded_at = now() - interval '21 hours' where id = p_id and booked_at is null;
end;
$$;
revoke all on function public.bot_held_remind_release(text, uuid) from public, anon, authenticated;
grant execute on function public.bot_held_remind_release(text, uuid) to anon, authenticated;
