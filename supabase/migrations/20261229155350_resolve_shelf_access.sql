-- Server-side rollout gate. Clients cannot turn provider linking on.
create table yummy_private.shelf_policy(
  singleton boolean primary key default true check(singleton),
  allow_linked boolean not null default false
);
insert into yummy_private.shelf_policy default values;
alter table yummy_private.shelf_policy enable row level security;
revoke all on yummy_private.shelf_policy from public,anon,authenticated;

-- The verified session and immutable auth user are the authority, never the email address.
-- Provider data may narrow access, but cannot assign ownership. Refuse missing evidence.
create function yummy_private.shelf_actor() returns table(subject uuid, ids uuid[], methods text[])
language sql stable security definer set search_path='' as $$
  with verified as (
    select u.id,array_agg(i.id order by i.provider) as ids,array_agg(i.provider::text order by i.provider) as methods
    from auth.users u join auth.identities i on i.user_id=u.id
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and exists(select from auth.sessions s where s.user_id=u.id
        and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now()))
    group by u.id
    having count(*)=count(distinct i.provider)
      and bool_and(i.provider in ('email','google','apple','github'))
      and (count(*)=1 or (
        (select allow_linked from yummy_private.shelf_policy where singleton)
        and bool_and(coalesce(i.identity_data->>'email_verified','')='true')))
  )
  select v.id,v.ids,v.methods from verified v where not exists(
    select from yummy_private.shelves s where s.auth_user_id<>v.id
      and (s.identity_id=any(v.ids) or s.local_identity=any(v.ids)))
$$;
revoke all on function yummy_private.shelf_actor() from public,anon,authenticated;

-- All earlier sync, lifecycle, social and storage boundaries use this same resolver.
-- Only 0.8 callers relying on the single-provider legacy first-sync path get the fallback.
create or replace function yummy_private.current_identity() returns uuid
language sql stable security definer set search_path='' as $$
  select coalesce(s.identity_id, case when cardinality(a.ids)=1 then a.ids[1] end)
  from yummy_private.shelf_actor() a left join yummy_private.shelves s on s.auth_user_id=a.subject
$$;

create function yummy_private.resolve_shelf() returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; target yummy_private.shelves%rowtype;
begin
  -- Serialize first opens for this user; there can be no second empty shelf.
  perform 1 from auth.users where id=auth.uid() for update;
  select * into a from yummy_private.shelf_actor();
  if not found then raise insufficient_privilege using message='invalid session'; end if;
  select * into target from yummy_private.shelves where auth_user_id=a.subject;
  if not found then
    if cardinality(a.ids)<>1 then raise insufficient_privilege using message='ambiguous shelf'; end if;
    insert into yummy_private.shelves(identity_id,auth_user_id,local_identity,local_provider)
    values(gen_random_uuid(),a.subject,a.ids[1],a.methods[1]) on conflict(auth_user_id) do nothing;
    select * into strict target from yummy_private.shelves where auth_user_id=a.subject;
  end if;
  return jsonb_build_object('subject',a.subject,'shelf',target.identity_id,
    'local_identity',target.local_identity,'local_provider',target.local_provider,'methods',a.methods);
end $$;
create function public.yummy_shelf_context() returns jsonb language sql security invoker
set search_path='' as $$select yummy_private.resolve_shelf()$$;
revoke all on function yummy_private.resolve_shelf(),public.yummy_shelf_context() from public,anon;
grant execute on function yummy_private.resolve_shelf(),public.yummy_shelf_context() to authenticated;
