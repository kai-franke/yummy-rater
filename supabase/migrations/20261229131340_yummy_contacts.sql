-- An invitation creates two empty, independent grants. No public directory.
create table yummy_private.profiles (
  owner uuid primary key references yummy_private.shelves on delete cascade,
  label text not null check(length(label) between 1 and 48 and label !~ '[[:cntrl:]]')
);
create table yummy_private.invites (
  owner uuid primary key references yummy_private.profiles on delete cascade,
  digest bytea unique not null, expires timestamptz not null
);
create table yummy_private.contacts (
  owner uuid references yummy_private.profiles on delete cascade,
  peer uuid references yummy_private.profiles on delete cascade,
  everything boolean not null default false,
  stamp uuid not null default gen_random_uuid(),
  primary key(owner,peer), check (owner <> peer)
);
create index contacts_peer on yummy_private.contacts(peer);
create table yummy_private.permissions (
  owner uuid, peer uuid, item text,
  note boolean not null, photo boolean not null,
  primary key(owner,peer,item),
  foreign key(owner,peer) references yummy_private.contacts on delete cascade,
  foreign key(owner,item) references yummy_private.entries on delete cascade
);
create index permissions_item on yummy_private.permissions(owner,item);
alter table yummy_private.profiles enable row level security;
alter table yummy_private.invites enable row level security;
alter table yummy_private.contacts enable row level security;
alter table yummy_private.permissions enable row level security;
revoke all on all tables in schema yummy_private from public,anon,authenticated;

-- Never carry an individual permission across removal, unrating or a pack merge.
create function yummy_private.reset_permissions() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.payload->>'rating' is null or new.payload->'aliases' is distinct from old.payload->'aliases' then
    update yummy_private.contacts c set stamp=gen_random_uuid()
    where c.owner=new.shelf and exists(select from yummy_private.permissions p
      where p.owner=c.owner and p.peer=c.peer and p.item=new.entry_id);
    delete from yummy_private.permissions where owner=new.shelf and item=new.entry_id;
  end if;
  return new;
end $$;
create trigger reset_permissions after update of payload on yummy_private.entries
for each row execute function yummy_private.reset_permissions();

-- Only this projection crosses the account boundary. An object path grants no Storage access.
create function yummy_private.visible(recipient uuid) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('owner',c.owner,'name',pr.label,'item',e.entry_id,
      'code',e.payload->'code','aliases',coalesce(e.payload->'aliases','[]'),
      'product',coalesce(e.payload->>'name',''),'brand',e.payload->'brand',
      'rating',e.payload->'rating','again',e.payload->'again')
    || case when p.note then jsonb_build_object('note',e.payload->'note') else '{}' end
    || case when p.photo and e.payload->>'ownPhoto' is not null
            then jsonb_build_object('photo',e.payload->>'ownPhoto') else '{}' end
    order by c.owner,e.entry_id),'[]')
  from yummy_private.contacts c join yummy_private.profiles pr on pr.owner=c.owner
  join yummy_private.entries e on e.shelf=c.owner
  left join yummy_private.permissions p on p.owner=c.owner and p.peer=c.peer and p.item=e.entry_id
  where c.peer=recipient and e.payload->>'rating' is not null and (c.everything or p.item is not null)
$$;

create function yummy_private.social(who uuid, op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := yummy_private.current_identity();
  other uuid := (args->>'peer')::uuid;
  secret text; snapshot jsonb; fingerprint text; entry jsonb;
begin
  if me is null or me is distinct from who then raise insufficient_privilege using message='invalid session'; end if;
  if op='profile' then
    insert into yummy_private.shelves(identity_id) values(me) on conflict do nothing;
    insert into yummy_private.profiles values(me,btrim(args->>'name'))
      on conflict(owner) do update set label=excluded.label;
  elsif op='invite' then
    secret := gen_random_uuid()::text || gen_random_uuid()::text;
    insert into yummy_private.invites values(me,sha256(convert_to(secret,'UTF8')),now()+interval '24 hours')
      on conflict(owner) do update set digest=excluded.digest,expires=excluded.expires;
  elsif op='cancel' then
    delete from yummy_private.invites where owner=me;
  elsif op='accept' then
    delete from yummy_private.invites where digest=sha256(convert_to(args->>'token','UTF8'))
      and owner<>me and expires>now() returning owner into other;
    if not found then raise exception 'invalid invite'; end if;
    insert into yummy_private.contacts(owner,peer) values(me,other),(other,me) on conflict do nothing;
  elsif op='remove' then
    delete from yummy_private.contacts where (owner=me and peer=other) or (owner=other and peer=me);
  elsif op='grant' then
    perform 1 from yummy_private.shelves where identity_id=me and revision=(args->>'revision')::bigint for update;
    if not found then raise exception 'stale shelf'; end if;
    update yummy_private.contacts set everything=(args->>'all')::boolean,stamp=gen_random_uuid()
      where owner=me and peer=other and stamp=(args->>'stamp')::uuid;
    if not found or jsonb_typeof(args->'items') is distinct from 'array' then raise exception 'stale permission'; end if;
    delete from yummy_private.permissions where owner=me and peer=other;
    for entry in select value from jsonb_array_elements(args->'items') loop
      if not exists (select from yummy_private.entries where shelf=me and entry_id=entry->>'id'
          and payload->>'rating' is not null) then raise exception 'missing entry'; end if;
      insert into yummy_private.permissions values(me,other,entry->>'id',
        (entry->>'note')::boolean,(entry->>'photo')::boolean);
    end loop;
  elsif op is distinct from 'read' then raise exception 'unknown operation';
  end if;
  select jsonb_build_object(
    'name',(select label from yummy_private.profiles where owner=me),
    'invited',exists(select from yummy_private.invites where owner=me and expires>now()),
    'contacts',coalesce((select jsonb_agg(jsonb_build_object('peer',c.peer,'name',pr.label,
      'stamp',c.stamp,'all',c.everything,'items',coalesce((select jsonb_agg(
        jsonb_build_object('id',p.item,'note',p.note,'photo',p.photo) order by p.item)
        from yummy_private.permissions p where p.owner=me and p.peer=c.peer),'[]')) order by c.peer)
      from yummy_private.contacts c join yummy_private.profiles pr on pr.owner=c.peer
      where c.owner=me),'[]'),
    'incoming',yummy_private.visible(me)
  ) into snapshot;
  fingerprint := encode(sha256(convert_to(snapshot::text,'UTF8')),'hex');
  if op='read' and args->>'etag'=fingerprint then snapshot:='{}'; end if;
  return snapshot || jsonb_build_object('identity',me,'etag',fingerprint,'token',secret);
end $$;
create function public.yummy_social(who uuid,op text,args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select yummy_private.social(who,op,args)
$$;
revoke all on function yummy_private.reset_permissions(),yummy_private.visible(uuid),
  yummy_private.social(uuid,text,jsonb),public.yummy_social(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function yummy_private.social(uuid,text,jsonb),public.yummy_social(uuid,text,jsonb) to authenticated;
