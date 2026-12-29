-- A random, account-local receipt lets a previously offline device distinguish
-- deletion from an expired session. Completed receipts contain no account ID.
create table yummy_private.lifecycle (
  owner uuid primary key references yummy_private.shelves on delete cascade,
  receipt uuid unique not null default gen_random_uuid(),
  closing boolean not null default false
);
create table yummy_private.erased (receipt uuid primary key);
alter table yummy_private.lifecycle enable row level security;
alter table yummy_private.erased enable row level security;
revoke all on yummy_private.lifecycle,yummy_private.erased from public,anon,authenticated;

create function yummy_private.erasure_status(ticket uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from yummy_private.erased where receipt=ticket)
$$;
create function public.yummy_erased(ticket uuid) returns boolean
language sql security invoker set search_path='' as $$select yummy_private.erasure_status(ticket)$$;
grant usage on schema yummy_private to anon;
revoke all on function yummy_private.erasure_status(uuid),public.yummy_erased(uuid) from public;
grant execute on function yummy_private.erasure_status(uuid),public.yummy_erased(uuid) to anon,authenticated;

create function yummy_private.active_shelf(account uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if account is null or account is distinct from yummy_private.current_identity() then return false; end if;
  perform 1 from yummy_private.shelves where identity_id=account for update;
  return found and not exists(select from yummy_private.lifecycle where owner=account and closing);
end $$;
create function yummy_private.stop_writes() returns trigger
language plpgsql set search_path='' as $$
begin
  if not yummy_private.active_shelf((to_jsonb(new)->>tg_argv[0])::uuid) then raise exception 'account closed'; end if;
  return new;
end $$;
create trigger stop_entry before insert or update on yummy_private.entries
for each row execute function yummy_private.stop_writes('shelf');
create trigger stop_profile before insert or update on yummy_private.profiles
for each row execute function yummy_private.stop_writes('owner');
create policy yummy_active_upload on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'yummy-photos' or yummy_private.active_shelf(yummy_private.current_identity()));

-- The Storage API is the only writer of physical deletes. Recheck under the
-- same shelf lock as sync, even for an old cleanup list or a forged request.
create function yummy_private.removable(path text) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid := yummy_private.current_identity();
begin
  if me is null or split_part(path,'/',1)<>me::text then return false; end if;
  perform 1 from yummy_private.shelves where identity_id=me for update;
  return exists(select from yummy_private.lifecycle where owner=me and closing)
    or (exists(select from storage.objects where bucket_id='yummy-photos' and name=path
        and created_at<now()-interval '48 hours')
      and not exists(select from yummy_private.entries e where e.shelf=me
        and e.payload->>'ownPhoto'=split_part(path,'/',2)));
end $$;
create policy yummy_delete on storage.objects for delete to authenticated
using (bucket_id='yummy-photos' and yummy_private.removable(name));

create function yummy_private.account(who uuid, op text, confirmation uuid) returns jsonb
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
    if not found or exists(select from auth.identities where id=me) then raise exception 'delete failed'; end if;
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
create function public.yummy_account(who uuid,op text,confirmation uuid) returns jsonb
language sql security invoker set search_path='' as $$select yummy_private.account(who,op,confirmation)$$;
revoke all on function yummy_private.account(uuid,text,uuid),public.yummy_account(uuid,text,uuid),
  yummy_private.stop_writes(),yummy_private.active_shelf(uuid),yummy_private.removable(text) from public,anon,authenticated;
grant execute on function yummy_private.account(uuid,text,uuid),public.yummy_account(uuid,text,uuid),
  yummy_private.active_shelf(uuid),yummy_private.removable(text) to authenticated;
