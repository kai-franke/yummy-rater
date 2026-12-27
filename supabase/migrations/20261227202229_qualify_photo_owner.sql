create or replace function yummy_private.validate_entry(owner_id uuid, entry_key text, p jsonb)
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
          and name = $1::text || '/' || image)))
    then raise exception 'invalid entry'; end if;
end $$;

