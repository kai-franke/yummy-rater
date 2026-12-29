-- Non-provisioning check for controlled provider tests. Returns no addresses or tokens.
-- A stale session, ambiguous actor or missing shelf yields no observation.
create function yummy_private.access_status() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('subject',a.subject,'shelf',s.identity_id,'methods',a.methods)
  from yummy_private.shelf_actor() a join yummy_private.shelves s on s.auth_user_id=a.subject
$$;
create function public.yummy_access_status() returns jsonb language sql stable security invoker
set search_path='' as $$select yummy_private.access_status()$$;
revoke all on function yummy_private.access_status(),public.yummy_access_status() from public,anon;
grant execute on function yummy_private.access_status(),public.yummy_access_status() to authenticated;
