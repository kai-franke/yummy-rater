create schema yummy_private;
revoke all on schema yummy_private from public, anon, authenticated;

create table yummy_private.shelves (
  identity_id uuid primary key references auth.identities(id) on delete cascade,
  revision bigint not null default 0
);
create table yummy_private.entries (
  shelf uuid references yummy_private.shelves on delete cascade,
  entry_id text not null,
  payload jsonb,
  deleted_at_revision bigint,
  deleted_by uuid,
  primary key (shelf, entry_id)
);
create table yummy_private.barcodes (
  shelf uuid,
  entry_id text,
  gtin text not null,
  primary key (shelf, gtin),
  foreign key (shelf, entry_id) references yummy_private.entries on delete cascade
);
create index barcodes_entry_idx on yummy_private.barcodes(shelf,entry_id);
create table yummy_private.receipts (
  shelf uuid references yummy_private.shelves on delete cascade,
  device uuid,
  seq bigint not null,
  fingerprint bytea not null,
  skipped boolean not null,
  primary key (shelf, device)
);
alter table yummy_private.shelves enable row level security;
alter table yummy_private.entries enable row level security;
alter table yummy_private.barcodes enable row level security;
alter table yummy_private.receipts enable row level security;
revoke all on all tables in schema yummy_private from public, anon, authenticated;

create function yummy_private.current_identity() returns uuid
language sql stable security definer set search_path = '' as $$
  select (array_agg(i.id))[1] from auth.identities i
  where i.user_id = auth.uid()
    and exists (select 1 from auth.sessions s where s.user_id = i.user_id
      and s.id = (auth.jwt()->>'session_id')::uuid
      and (s.not_after is null or s.not_after > now()))
  having count(*) = 1 and bool_and(i.provider in ('google','github','apple','email'))
$$;
revoke all on function yummy_private.current_identity() from public, anon;
grant usage on schema yummy_private to authenticated;
grant execute on function yummy_private.current_identity() to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('yummy-photos', 'yummy-photos', false, 10485760, array['image/jpeg']);
create policy yummy_read on storage.objects for select to authenticated using (
  bucket_id = 'yummy-photos' and split_part(name, '/', 1) = (select yummy_private.current_identity()::text)
);
create policy yummy_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'yummy-photos' and split_part(name, '/', 1) = (select yummy_private.current_identity()::text)
  and name ~ '^[0-9a-f-]{36}/pack-[a-z0-9-]+[.]jpg$'
);

create function yummy_private.gtin(code text) returns text
language plpgsql immutable set search_path = '' as $$
declare digits text := lpad(code, 14, '0'); total integer := 0;
begin
  if code is null or length(code) not in (8,12,13,14) or code !~ '^[0-9]+$'
    or digits = '00000000000000' then raise exception 'invalid barcode'; end if;
  for i in 1..14 loop
    total := total + substr(digits,i,1)::int * (case when i%2 = 1 then 3 else 1 end);
  end loop;
  if total % 10 <> 0 then raise exception 'invalid check digit'; end if;
  return digits;
end $$;

create function yummy_private.validate_entry(owner_id uuid, entry_key text, p jsonb)
returns void language plpgsql set search_path = '' as $$
declare image text := p->>'ownPhoto';
begin
  if jsonb_typeof(p) <> 'object' or p->'id' is distinct from to_jsonb(entry_key)
    or p - array['id','code','aliases','saved','rating','wish','again','note','name',
                  'brand','description','manual','off','preview','ownPhoto','order'] <> '{}'
    or not (p ?& array['code','saved','rating','wish','again','note','brand','order'])
    or p->'saved' <> 'true' or jsonb_typeof(p->'wish') <> 'boolean'
    or p->'rating' not in ('null','1','2','3','4','5')
    or (p->'wish' = 'true' and p->'rating' <> 'null')
    or p->'again' not in ('null','"yes"','"maybe"','"no"')
    or jsonb_typeof(p->'order') <> 'number'
    or exists (select from jsonb_each(p) where key in ('name','brand','description','note','code')
               and jsonb_typeof(value) <> 'string')
    or (p->>'code' = '' and (coalesce(btrim(p->>'name'),'') = '' or entry_key !~ '^local-[a-z0-9-]+$'))
    or (p->>'code' <> '' and entry_key <> yummy_private.gtin(p->>'code'))
    or (p ? 'aliases' and (jsonb_typeof(p->'aliases') <> 'array' or p->>'code' = ''))
    or (p ? 'manual' and (jsonb_typeof(p->'manual') <> 'object' or
        (p->'manual') - array['name','brand','description','preview'] <> '{}'))
    or (p ? 'aliases' and exists (select from jsonb_array_elements(p->'aliases')
        where jsonb_typeof(value) <> 'string'))
    or (p ? 'off' and jsonb_typeof(p->'off') <> 'object')
    or (p->>'preview' is not null and p->>'preview' !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')
    or (image is not null and (image !~ '^pack-[a-z0-9-]+[.]jpg$' or not exists (
        select from storage.objects where bucket_id = 'yummy-photos'
          and name = owner_id::text || '/' || image)))
    then raise exception 'invalid entry'; end if;
end $$;

create function yummy_private.sync(p_identity uuid, p_device uuid, p_version bigint,
                                 p_command jsonb, p_updates jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := yummy_private.current_identity();
  rev bigint;
  prior yummy_private.receipts%rowtype;
  seq_no bigint;
  fingerprint bytea;
  ack boolean := false;
  skipped boolean := false;
  change jsonb;
  k text;
  p jsonb;
  answer jsonb;
begin
  if owner_id is null or owner_id is distinct from p_identity or p_device is null then
    raise insufficient_privilege using message = 'invalid session';
  end if;
  insert into yummy_private.shelves(identity_id) values(owner_id) on conflict do nothing;
  select revision into rev from yummy_private.shelves where identity_id = owner_id for update;
  if p_version is null or p_version < 0 or p_version > rev then raise exception 'invalid version'; end if;
  if p_command is not null then
    seq_no := (p_command->>'sequence')::bigint;
    if seq_no is null or p_command->>'device' is distinct from p_device::text
      or p_command->>'id' is null or p_command->>'id' not in
        (p_device::text || '-' || seq_no, p_device::text || '-' || seq_no || '-choice')
      or (p_command->>'version')::bigint is null or (p_command->>'version')::bigint > rev
      or jsonb_typeof(p_command->'changes') is distinct from 'array'
      or jsonb_array_length(p_command->'changes') = 0
      or jsonb_array_length(p_command->'changes') <> (select count(distinct value->>'id')
        from jsonb_array_elements(p_command->'changes')) then raise exception 'invalid command'; end if;
    fingerprint := sha256(convert_to(p_command::text, 'UTF8'));
    select * into prior from yummy_private.receipts where shelf = owner_id and device = p_device;
    if prior.seq = seq_no then
      if prior.fingerprint <> fingerprint then raise exception 'reused operation'; end if;
      ack := true;
      skipped := prior.skipped;
    elsif seq_no <> coalesce(prior.seq, 0) + 1 then
      raise exception 'out of order';
    elsif p_updates is not null and p_version = rev then
      select exists (
        select from jsonb_array_elements(p_command->'changes') c
        left join yummy_private.entries e on e.shelf = owner_id and e.entry_id = c->>'id'
        where (e.deleted_at_revision > (p_command->>'version')::bigint and e.deleted_by <> p_device)
           or (c->'from' <> 'null' and e.payload is null)
      ) into skipped;
      if not skipped then
        if jsonb_typeof(p_updates) <> 'object' or
          (select count(*) from jsonb_object_keys(p_updates)) <> jsonb_array_length(p_command->'changes')
          then raise exception 'invalid updates'; end if;
        delete from yummy_private.barcodes where shelf = owner_id and p_updates ? entry_id;
        for change in select value from jsonb_array_elements(p_command->'changes') loop
          k := change->>'id';
          p := p_updates->k;
          if k is null or p is null or (p = 'null') is distinct from (change->'to' = 'null')
            then raise exception 'wrong entry'; end if;
          if p = 'null' then
            insert into yummy_private.entries values (owner_id,k,null,rev+1,p_device)
              on conflict (shelf,entry_id) do update set payload=null, deleted_at_revision=rev+1, deleted_by=p_device;
          else
            perform yummy_private.validate_entry(owner_id,k,p);
            insert into yummy_private.entries(shelf,entry_id,payload) values (owner_id,k,p)
              on conflict (shelf,entry_id) do update set payload=excluded.payload;
            if p->>'code' <> '' then
              insert into yummy_private.barcodes
                select owner_id,k,yummy_private.gtin(value) from jsonb_array_elements_text(
                  jsonb_build_array(p->'code') || coalesce(p->'aliases','[]'));
            end if;
          end if;
        end loop;
        rev := rev + 1;
        update yummy_private.shelves set revision=rev where identity_id=owner_id;
      end if;
      insert into yummy_private.receipts values(owner_id,p_device,seq_no,fingerprint,skipped)
        on conflict (shelf,device) do update set seq=excluded.seq,
          fingerprint=excluded.fingerprint,skipped=excluded.skipped;
      ack := true;
    end if;
  end if;
  answer := jsonb_build_object('identity',owner_id,'version',rev,'ack',ack,'skipped',skipped,
                               'device',p_device,'operation',p_command->>'id');
  if p_command is null and rev = p_version then return answer; end if;
  return answer || (select jsonb_build_object(
    'rows',coalesce(jsonb_agg(payload order by entry_id) filter (where payload is not null),'[]'),
    'deleted',coalesce(jsonb_object_agg(entry_id, jsonb_build_object(
      'version',deleted_at_revision,'device',deleted_by)) filter (where deleted_by is not null),'{}'))
    from yummy_private.entries where shelf = owner_id);
end $$;

create function public.yummy_sync(p_identity uuid, p_device uuid, p_version bigint,
                                 p_command jsonb, p_updates jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select yummy_private.sync(p_identity,p_device,p_version,p_command,p_updates)
$$;
revoke all on all functions in schema yummy_private from public, anon, authenticated;
grant execute on function yummy_private.current_identity() to authenticated;
grant execute on function yummy_private.sync(uuid,uuid,bigint,jsonb,jsonb) to authenticated;
revoke all on function public.yummy_sync(uuid,uuid,bigint,jsonb,jsonb) from public, anon;
grant execute on function public.yummy_sync(uuid,uuid,bigint,jsonb,jsonb) to authenticated;
