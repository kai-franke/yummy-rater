import base64 from 'base64-js';
import { gtin, seed } from './catalog.mjs';

const day = 86400000;
const examples = new Set([...seed.map((p) => gtin(p.code)), gtin('2000000000091')]);
const fields = ['name', 'brand', 'description', 'preview'];
const allowedImage =
  /^https:\/\/images\.openfoodfacts\.org\/images\/products\/(?:\d+\/)+front_[a-z]{2}\.\d+\.(?:100|200|400)\.jpg$/;
const headers = { 'User-Agent': 'YummyRater/0.8.2 (https://github.com/kai-franke/yummy-rater)' };

function missing(p, key) {
  if (p.manual?.[key]) return false;
  if (key === 'name' && (p.de || p.en)) return false;
  if (key === 'preview' && (p.photo != null || p.ownPhoto)) return false;
  return !p[key];
}

export function needsImage(p) {
  return missing(p, 'preview');
}

// Image-only attempts have their own refresh deadline in the existing source
// metadata. They must not prevent a later explicit detail view from filling
// missing text. An earlier full product lookup still throttles both kinds.
export function needsImageLookup(p, now = Date.now()) {
  return needsImage(p) && now >= Math.max(p.off?.until ?? 0, p.off?.imageUntil ?? 0);
}

export function needsLookup(p, now = Date.now()) {
  const key = gtin(p.code || '');
  return !!key && !examples.has(key) && (
    (now >= (p.off?.until ?? 0) && fields.slice(0, 3).some(field => missing(p, field))) ||
    needsImageLookup(p, now)
  );
}

// Preserve explicit offline-lookup intent. Shelf image retrieval is separately
// restricted to missing, non-manual images of saved own entries.
export function queueLookup(p, enabled, offline) {
  const pending = enabled && p.saved && (offline || p.pendingLookup) && needsLookup(p);
  if (pending) return { ...p, pendingLookup: true };
  return clearLookup(p);
}

export function clearLookup(p) {
  if (!p.pendingLookup) return p;
  const { pendingLookup, ...rest } = p;
  return rest;
}

// One pass per connection or visit to the shelf. Return answers, never a stale shelf.
export async function collectLookups(rows, lang, client, current) {
  const answers = new Map();
  for (const p of rows) {
    if (!current()) break;
    if (!p.saved || !p.pendingLookup || !needsLookup(p)) continue;
    const result = await client.lookup(p.code, lang, needsImageLookup(p));
    if (result.status === 'limited' || result.status === 'unavailable') break;
    if (result.fields || result.status === 'unknown') answers.set(p.id, result);
  }
  return answers;
}

// General metadata is still fetched automatically only for explicitly queued
// offline entries. The shelf may also hydrate a missing public preview, but
// never from a shared-only, demo, unidentifiable, private-photo or cleared row.
export function shelfLookupMode(p, now = Date.now()) {
  if (!p.saved || !needsLookup(p, now)) return null;
  if (p.pendingLookup) return 'pending';
  return needsImageLookup(p, now) ? 'image' : null;
}

export function shelfLookupKey(rows, now = Date.now()) {
  return JSON.stringify(rows.flatMap(p => {
    const mode = shelfLookupMode(p, now);
    return mode ? [[p.id, gtin(p.code), mode, needsImageLookup(p, now)]] : [];
  }));
}

// A small sequential batch bounds the size of one durable sync operation and
// makes successful thumbnails visible while the rest of the shelf is queued.
// A rate-limit pause from the local rolling window can resume in this visit;
// a service failure or upstream rate limit waits for the next visit/reconnect.
export async function collectShelfLookups(rows, lang, client, current, limit = 3) {
  const answers = new Map();
  let retryAt = null;
  let stopped = false;
  let count = 0;
  for (const p of rows) {
    if (!current() || count >= limit) break;
    const mode = shelfLookupMode(p);
    if (!mode) continue;
    count++;
    const result = await client.lookup(p.code, lang, needsImageLookup(p));
    if (!current()) break;
    if (result.status === 'limited' || result.status === 'unavailable') {
      retryAt = result.status === 'limited' ? result.retryAt ?? null : null;
      stopped = retryAt === null;
      break;
    }
    if (result.fields || result.status === 'unknown') answers.set(p.id, { mode, result });
  }
  return { answers, retryAt, stopped };
}

// Re-read the current row on the UI side. A deletion, change of barcode,
// manual removal or newly chosen private image wins over late public bytes.
// A confirmed miss or partial result is remembered durably to avoid a scan
// on every render/restart. Previously cached previews are never replaced.
export function applyShelfLookups(rows, answers) {
  let changed = false;
  const next = rows.map(p => {
    const answer = answers.get(p.id);
    if (!answer || shelfLookupMode(p) !== answer.mode ||
        answer.result.key !== gtin(p.code || '')) return p;
    const { mode, result } = answer;
    let enriched;
    if (mode === 'pending') {
      enriched = enrich(p, result);
      if (result.status === 'unknown' && result.until) {
        enriched = { ...enriched, off: { until: result.until, status: result.status } };
      }
    } else {
      // A regular shelf visit only obtains a preview; it does not fill or
      // overwrite text fields as a side effect of viewing the collection.
      enriched = { ...p, off: { ...p.off, imageUntil: result.until, status: p.off?.status ?? result.status } };
      if (result.fields?.preview && needsImage(p)) enriched.preview = result.fields.preview;
    }
    if (enriched !== p) changed = true;
    return enriched;
  });
  return changed ? next : rows;
}

// Only fill gaps. In particular never spread an API response over a personal entry.
export function enrich(p, result) {
  if (!result?.key || result.key !== gtin(p.code || '')) return p;
  if (result.status === 'unknown') return clearLookup(p);
  if (!result.fields) return p;
  const next = { ...clearLookup(p), off: { ...p.off, until: result.until, status: result.status } };
  for (const field of fields) {
    if (missing(p, field) && result.fields[field]) next[field] = result.fields[field];
  }
  return next;
}

function clean(value) {
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
}

async function readBytes(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) throw Error('Too large');
  const reader = response.body.getReader();
  const buffer = new Uint8Array(limit);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return buffer.subarray(0, length);
    if (length + value.length > limit) {
      await reader.cancel();
      throw Error('Too large');
    }
    buffer.set(value, length);
    length += value.length;
  }
}

export function foodClient(request, now = Date.now) {
  const pending = new Map();
  const cache = new Map();
  const active = new Set();
  const times = [];
  let blockedUntil = 0;
  let generation = 0;

  async function get(url, read) {
    if (now() < blockedUntil) throw Error('Paused');
    const controller = new AbortController();
    active.add(controller);
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await request(url, {
        headers,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      if (response.status === 429) {
        const retry = response.headers.get('retry-after');
        const date = /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry);
        blockedUntil = Math.max(blockedUntil, now() + 60000, date || 0);
        throw Error('Paused');
      }
      return await read(response);
    } finally {
      active.delete(controller);
      clearTimeout(timeout);
    }
  }

  async function lookup(code, lang, withImage = true) {
    const key = gtin(code || '');
    if (!key || examples.has(key)) return { status: 'skipped' };
    const locale = lang === 'de' ? 'de' : 'en';
    const id = key + locale + withImage;
    if (pending.has(id)) return pending.get(id);
    const hit = cache.get(id);
    if (hit && hit.until > now()) return hit;
    while (times.length && times[0] <= now() - 60000) times.shift();
    if (now() < blockedUntil) return { status: 'limited' };
    if (times.length >= 30) return { status: 'limited', retryAt: times[0] + 60000 };
    times.push(now());
    const task = download(code, key, locale, withImage, generation);
    pending.set(id, task);
    try {
      const result = await task;
      if (result.until && pending.get(id) === task) {
        cache.set(id, result);
        if (cache.size > 24) cache.delete(cache.keys().next().value);
      }
      return result;
    } finally {
      if (pending.get(id) === task) pending.delete(id);
    }
  }

  async function download(code, key, locale, withImage, started) {
    const select = [
      'code',
      'product_name_' + locale,
      'product_name',
      'brands',
      'generic_name_' + locale,
      'generic_name',
    ];
    if (withImage) select.push('image_front_small_url', 'image_front_thumb_url');
    const url =
      'https://world.openfoodfacts.org/api/v2/product/' +
      code.replace(/[ -]/g, '') +
      '.json?fields=' +
      select.join(',');
    try {
      const data = await get(url, async (r) => {
        if (r.status === 404) return { status: 0 };
        if (!r.ok) throw Error('Unavailable');
        return JSON.parse(new TextDecoder().decode(await readBytes(r, 65536)));
      });
      if (generation !== started) return { status: 'skipped' };
      if (data.status === 0) return { status: 'unknown', until: now() + day, key };
      const p = data.product;
      if (data.status !== 1 || !p || gtin(String(p.code ?? data.code ?? '')) !== key)
        throw Error('Invalid response');
      const fields = {
        name: clean(p['product_name_' + locale]) || clean(p.product_name),
        description: clean(p['generic_name_' + locale]) || clean(p.generic_name),
        brand: clean(p.brands),
      };
      const image = [p.image_front_small_url, p.image_front_thumb_url].find(
        (value) => typeof value === 'string' && allowedImage.test(value),
      );
      let until = now() + 7 * day;
      if (image && withImage) {
        try {
          fields.preview = await get(image, async (r) => {
            if (!r.ok || !/^image\/jpeg\b/i.test(r.headers.get('content-type')))
              throw Error('Image unavailable');
            const bytes = await readBytes(r, 131072);
            if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw Error('Not JPEG');
            return 'data:image/jpeg;base64,' + base64.fromByteArray(bytes);
          });
        } catch {
          until = now() + 60000;
        }
      }
      const status =
        fields.name && fields.brand && (!withImage || fields.preview) ? 'found' : 'partial';
      return { key, fields, status, until };
    } catch {
      return { status: now() < blockedUntil ? 'limited' : 'unavailable' };
    }
  }
  function disable() {
    generation++;
    for (const controller of active) controller.abort();
    pending.clear();
    cache.clear();
  }
  return { lookup, disable };
}
