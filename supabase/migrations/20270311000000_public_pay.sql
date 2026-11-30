-- luychlat.com/pay (founder, 30/11/2026 — src/app/api/pay/site/route.ts): the website shows the KHQR for PRO / ULTRA only
-- when the super admin ticked «បង្ហាញលើ luychlat.com/pay» in Admin › Payment details (payment_instructions.public_page);
-- until then the page explains how to pay inside the app. Only the QR image, the account name and the bank — never the
-- account number. Additive only.

create or replace function public.bot_public_pay(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  perform public.require_bot(p_key);
  select s.value into v from public.app_settings s where s.key = 'payment_instructions';
  if v is null or coalesce(v ->> 'public_page', 'false') <> 'true' or nullif(btrim(v ->> 'khqr_image_url'), '') is null then
    return null;
  end if;
  return jsonb_build_object('url', v ->> 'khqr_image_url', 'name', v ->> 'account_name', 'bank', v ->> 'bank');
end;
$$;
revoke all on function public.bot_public_pay(text) from public;
grant execute on function public.bot_public_pay(text) to anon, authenticated;

select public.apply_security_gate();
