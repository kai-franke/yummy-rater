// The caller's JWT is verified by PostgREST and the live session by yummy_social.
// Never hand out a signed URL or accept a Storage path from the caller.
Deno.serve(async (req) => {
  const denied = () => new Response(null, { status: 403 });
  const authorization = req.headers.get('authorization');
  if (req.method !== 'GET' || !authorization?.startsWith('Bearer ')) return denied();
  const query = new URL(req.url).searchParams;
  const who = query.get('who');
  const owner = query.get('owner');
  const photo = query.get('photo');
  if (!owner || !/^[a-f0-9-]{36}$/.test(owner) || !photo || !/^pack-[a-z0-9-]+\.jpg$/.test(photo))
    return denied();
  const url = Deno.env.get('SUPABASE_URL');
  const view = await fetch(url + '/rest/v1/rpc/yummy_social', {
    method: 'POST',
    headers: { authorization, apikey: Deno.env.get('SUPABASE_ANON_KEY')!, 'content-type':'application/json' },
    body: JSON.stringify({who, op:'read', args:{}}),
  });
  if (!view.ok) return denied();
  const {incoming} = await view.json();
  if (!incoming.some((p: { owner: string; photo?: string }) => p.owner === owner && p.photo === photo))
    return denied();
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const image = await fetch(url + '/storage/v1/object/authenticated/yummy-photos/' + owner + '/' + photo,
    { headers: { authorization:'Bearer '+key, apikey:key }, redirect:'error' });
  if (!image.ok) return denied();
  return new Response(image.body, {headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});
});
