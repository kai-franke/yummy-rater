-- Read-only administrator check, before the migration and on a disposable restore.
-- Returns only unresolved shelf UUIDs, never addresses or credentials. Empty = eligible.
with owners as (
  select s.identity_id as shelf, i.user_id, i.provider,
    count(*) over (partition by i.user_id) as shelf_count
  from yummy_private.shelves s left join auth.identities i on s.identity_id=i.id
)
select shelf, case when user_id is null then 'no authenticated owner'
  when provider not in ('email','google','apple','github') then 'unsupported provider'
  else 'multiple shelves for one user' end as reason
from owners where user_id is null or provider not in ('email','google','apple','github')
  or shelf_count>1 order by shelf;
