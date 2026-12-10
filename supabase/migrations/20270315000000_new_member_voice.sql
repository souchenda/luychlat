-- The founder's app SAYS when a new member signs up (founder, 10/12/2026 — «និយាយដូចសូមស្វាគមន៍ពេលបើកអេប»): his phone,
-- while App Luy Chlat is open, speaks «បង មានសមាជិកថ្មី …» in its Khmer voice (components/admin/new-member-voice.tsx).
-- Super admins only; the name the member typed (never their phone or email) and the server's clock as the next mark.
create or replace function public.admin_new_members_since(p_since timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then raise exception 'super admin only'; end if;
  return jsonb_build_object(
    'now', now(),
    'members', case when p_since is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('at', m.created_at, 'name', m.display_name) order by m.created_at)
      from (
        select u.created_at, pr.display_name
        from auth.users u
        left join public.profiles pr on pr.id = u.id
        where u.created_at > p_since and u.created_at <= now()
        order by u.created_at
        limit 20
      ) m
    ), '[]'::jsonb) end
  );
end;
$$;
revoke all on function public.admin_new_members_since(timestamptz) from public, anon;
grant execute on function public.admin_new_members_since(timestamptz) to authenticated;
