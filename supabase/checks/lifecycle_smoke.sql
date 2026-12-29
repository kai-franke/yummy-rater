begin;
do $test$
declare
  user_a uuid := gen_random_uuid(); user_b uuid := gen_random_uuid();
  account_a uuid := gen_random_uuid(); account_b uuid := gen_random_uuid();
  session_a uuid := gen_random_uuid(); session_b uuid := gen_random_uuid();
  d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid();
  item jsonb := '{"id":"00036000291452","code":"036000291452","saved":true,"rating":4,"wish":false,"again":null,"note":"Demo","brand":"","order":1}'::jsonb;
  command jsonb; updates jsonb; result jsonb;
begin
  insert into auth.users(id,email_confirmed_at) values(user_a,now()),(user_b,now());
  insert into auth.identities(id,provider_id,user_id,identity_data,provider)
    values(account_a,user_a::text,user_a,jsonb_build_object('sub',user_a),'email'),
          (account_b,user_b::text,user_b,jsonb_build_object('sub',user_b),'email');
  insert into auth.sessions(id,user_id) values(session_a,user_a),(session_b,user_b);
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_a,'session_id',session_a,'role','authenticated')::text,true);
  command := jsonb_build_object('device',d1,'sequence',1,'version',0,'id',d1::text||'-1',
    'changes',jsonb_build_array(jsonb_build_object('id',item->>'id','from',null,'to',item)));
  updates := jsonb_build_object(item->>'id',item);
  result := public.yummy_sync(account_a,d1,0,command,updates);
  if not (result @> '{"ack":true,"version":1,"skipped":false}') then raise exception 'write failed'; end if;
  result := public.yummy_sync(account_a,d1,0,command,null);
  if not (result @> '{"ack":true,"version":1}') or jsonb_array_length(result->'rows') <> 1 then raise exception 'retry failed'; end if;
  result := public.yummy_sync(account_a,d2,0,null,null);
  if result->'rows' is distinct from jsonb_build_array(item) then raise exception 'second read failed'; end if;
  begin
    perform 1 from yummy_private.entries;
    raise exception 'direct access unexpectedly permitted';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_b,'session_id',session_b,'role','authenticated')::text,true);
  begin
    perform public.yummy_sync(account_a,d2,0,null,null);
    raise exception 'incorrectly allowed other account';
  exception when insufficient_privilege then null; end;
  result := public.yummy_sync(account_b,d2,0,null,null);
  if result ? 'rows' or result->>'version' <> '0' then raise exception 'unexpected data'; end if;
  perform public.yummy_social(account_b,'profile','{"name":"B"}');
  result := public.yummy_social(account_b,'invite','{}');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_a,'session_id',session_a,'role','authenticated')::text,true);
  perform public.yummy_social(account_a,'profile','{"name":"A"}');
  result := public.yummy_social(account_a,'accept',jsonb_build_object('token',result->>'token'));
  perform public.yummy_social(account_a,'grant',(result->'contacts'->0)||'{"revision":1,"all":true}'::jsonb);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_b,'session_id',session_b,'role','authenticated')::text,true);
  result := public.yummy_social(account_b,'read','{}');
  if jsonb_array_length(result->'incoming')<>1 or (result->'incoming'->0) ? 'note' then raise exception 'wrong projection'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_a,'session_id',session_a,'role','authenticated')::text,true);
  result:=public.yummy_account(account_a,'inspect',null);
  if result->'objects'<>'[]' or result->>'receipt' is null then raise exception 'unexpected synthetic shelf'; end if;
  perform public.yummy_account(account_a,'close',(result->>'receipt')::uuid);
  perform public.yummy_account(account_a,'finish',(result->>'receipt')::uuid);
  if not public.yummy_erased((result->>'receipt')::uuid) then raise exception 'missing receipt'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',user_b,'session_id',session_b,'role','authenticated')::text,true);
  result:=public.yummy_social(account_b,'read','{}');
  if result->'contacts'<>'[]' or result->'incoming'<>'[]' then raise exception 'remaining grants'; end if;
  reset role;
  if exists(select from auth.users where id=user_a) or exists(select from yummy_private.shelves where identity_id=account_a)
    or not exists(select from auth.users where id=user_b) then raise exception 'wrong owner'; end if;
end $test$;
select 'pass' as lifecycle;
rollback;
