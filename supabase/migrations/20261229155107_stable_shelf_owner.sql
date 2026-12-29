-- Additive ownership cutover. Run as one transaction, after the read-only preflight.
-- Keep shelf PKs, storage paths, operation receipts and device-local namespace unchanged.
lock table auth.identities in share mode;
lock table yummy_private.shelves in access exclusive mode;
do $$
begin
  if exists (
    select from yummy_private.shelves s left join auth.identities i on i.id=s.identity_id
    where i.user_id is null or i.provider not in ('email','google','apple','github')
  ) or exists (
    select from yummy_private.shelves s join auth.identities i on i.id=s.identity_id
    group by i.user_id having count(*)>1
  ) then raise exception 'ambiguous shelf ownership: stop and run shelf_owner_preflight';
  end if;
end $$;

alter table yummy_private.shelves add column auth_user_id uuid,
  add column local_identity uuid, add column local_provider text;
update yummy_private.shelves s set auth_user_id=i.user_id, local_identity=i.id, local_provider=i.provider
from auth.identities i where i.id=s.identity_id;
alter table yummy_private.shelves
  alter column auth_user_id set not null, alter column auth_user_id set default auth.uid(),
  alter column local_identity set not null, alter column local_provider set not null,
  add constraint shelves_owner_unique unique(auth_user_id),
  add constraint shelves_local_unique unique(local_identity),
  add constraint shelves_provider_known check(local_provider in ('email','google','apple','github')),
  add constraint shelves_owner_fk foreign key(auth_user_id) references auth.users(id) on delete cascade;
-- Only now remove the destructive provider FK. Actual account deletion still cascades via auth.users.
alter table yummy_private.shelves drop constraint shelves_identity_id_fkey;

-- Old RPCs insert the owner row idempotently. Keep their shape compatible;
-- the frozen local namespace is only for device files, never authorization.
create function yummy_private.shelf_namespace() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.local_identity is null and new.local_provider is null then
    select s.local_identity,s.local_provider into new.local_identity,new.local_provider
      from yummy_private.shelves s where s.identity_id=new.identity_id and s.auth_user_id=new.auth_user_id;
    if not found then
      select i.id,i.provider into new.local_identity,new.local_provider from auth.identities i
        where i.id=new.identity_id and i.user_id=new.auth_user_id;
    end if;
  end if;
  return new;
end $$;
revoke all on function yummy_private.shelf_namespace() from public,anon,authenticated;
create trigger fill_shelf_namespace before insert on yummy_private.shelves
  for each row execute function yummy_private.shelf_namespace();

-- This first cutover deliberately keeps multi-provider access closed until the
-- separate client and provider checks. A rotated sole provider is not a new shelf.
create or replace function yummy_private.current_identity() returns uuid
language sql stable security definer set search_path='' as $$
  with proof as (
    select i.user_id,(array_agg(i.id))[1] as only_identity from auth.identities i
    where i.user_id=auth.uid() and exists(select from auth.sessions s where s.user_id=i.user_id
      and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now()))
    group by i.user_id having count(*)=1 and bool_and(i.provider in ('email','google','apple','github'))
  )
  select coalesce(s.identity_id,p.only_identity) from proof p
    left join yummy_private.shelves s on s.auth_user_id=p.user_id
    where not exists(select from yummy_private.shelves other where other.auth_user_id<>p.user_id
      and (other.identity_id=p.only_identity or other.local_identity=p.only_identity))
$$;


-- Check the actual shelf cascade, not the presence of a retired provider ID.
create or replace function yummy_private.account(who uuid, op text, confirmation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=yummy_private.current_identity(); state yummy_private.lifecycle%rowtype;
  objects jsonb;
begin
  if me is null or me is distinct from who then raise insufficient_privilege using message='invalid session'; end if;
  insert into yummy_private.shelves(identity_id) values(me) on conflict do nothing;
  perform 1 from yummy_private.shelves where identity_id=me for update;
  insert into yummy_private.lifecycle(owner) values(me) on conflict do nothing;
  select * into state from yummy_private.lifecycle where owner=me;
  if op='close' and confirmation=state.receipt then
    update yummy_private.lifecycle set closing=true where owner=me;
    delete from yummy_private.profiles where owner=me;
    state.closing:=true;
  elsif op='finish' and state.closing and confirmation=state.receipt then
    if exists(select from storage.objects where bucket_id='yummy-photos'
      and split_part(name,'/',1)=me::text) then raise exception 'storage pending'; end if;
    insert into yummy_private.erased values(state.receipt);
    delete from auth.users where id=auth.uid() and me=yummy_private.current_identity();
    if not found or exists(select from yummy_private.shelves where identity_id=me) then raise exception 'delete failed'; end if;
    return jsonb_build_object('erased',true);
  elsif op is distinct from 'inspect' then raise exception 'confirmation required';
  end if;
  select coalesce(jsonb_agg(name),'[]') into objects from (
    select name from storage.objects o where bucket_id='yummy-photos'
      and split_part(name,'/',1)=me::text and (state.closing or (
        created_at<now()-interval '48 hours' and not exists(
         select from yummy_private.entries e where e.shelf=me and e.payload->>'ownPhoto'=split_part(o.name,'/',2))))
    order by name limit 100
  ) files;
  return jsonb_build_object('receipt',state.receipt,'closing',state.closing,'objects',objects);
end $$;
