import base64 from 'base64-js';
import decodeJpeg from 'jpeg-js/lib/decoder.js';
import { gtin, seed } from './catalog.mjs';

const minute = 60000, day = 86400000;
const examples = new Set([...seed.map(p => gtin(p.code)), gtin('2000000000091')]);
const textFields = ['name', 'brand', 'description'];
const allowedImage =
  /^https:\/\/images\.openfoodfacts\.org\/images\/products\/(?:\d+\/)+front_[a-z]{2}\.\d+\.(?:100|200|400)\.jpg$/;
const headers = { 'User-Agent': 'YummyRater/0.8.3 (https://github.com/kai-franke/yummy-rater)' };

const barcode = code => typeof code === 'string' ? gtin(code) : null;
function missing(p, key) {
  if (p.manual?.[key]) return false;
  if (key === 'name' && (p.de || p.en)) return false;
  if (key === 'preview' && (p.photo != null || p.ownPhoto)) return false;
  return !p[key];
}
export const needsImage = p => missing(p, 'preview');
export const needsImageLookup = (p, now = Date.now()) => needsImage(p) && now >= (p.off?.imageUntil ?? 0);

export function needsLookup(p, now = Date.now()) {
  const key = barcode(p.code);
  return !!key && !examples.has(key) && (
    (now >= (p.off?.until ?? 0) && textFields.some(k => missing(p,k))) || needsImageLookup(p,now)
  );
}

export function queueLookup(p, enabled, offline) {
  const pending = enabled && p.saved && (p.pendingLookup ? needsLookup(p, Infinity) : offline && needsLookup(p));
  return pending ? { ...p, pendingLookup: true } : clearLookup(p);
}

export function clearLookup(p) {
  if (!p.pendingLookup) return p;
  const { pendingLookup, ...rest } = p;
  return rest;
}

// No defaults that expand consent. The pre-A18 key covers only explicit detail and queued lookups.
export function shelfLookupMode(p, consent, now = Date.now()) {
  if (!p.saved || !needsLookup(p, now)) return null;
  if (p.pendingLookup && consent?.detail === true) return 'pending';
  return consent?.shelf === true && needsImageLookup(p, now) ? 'image' : null;
}

export function shelfLookupKey(rows, consent, now = Date.now()) {
  return JSON.stringify(rows.flatMap(p => {
    const mode = shelfLookupMode(p, consent, now);
    return mode ? [[p.id, barcode(p.code), mode, needsImageLookup(p, now)]] : [];
  }));
}

// A shelf can stay open past a durable deadline, including across restart.
// Schedule permitted work even when nothing is currently due.
export function nextShelfWake(rows, consent, now = Date.now()) {
  let next = Infinity;
  for (const p of rows) {
    if (!p.saved || !needsLookup(p, Infinity)) continue;
    const queued = consent?.detail === true && p.pendingLookup;
    if (queued && textFields.some(k => missing(p,k)) && p.off?.until > now)
      next = Math.min(next, p.off.until);
    if ((queued || consent?.shelf === true) && needsImage(p) && p.off?.imageUntil > now)
      next = Math.min(next, p.off.imageUntil);
  }
  return Number.isFinite(next) ? next : null;
}

// Stop before starting another request after 64 KiB of preview strings, eight
// entries or 700 ms. One in-flight response can exceed the soft size/time budget.
export async function collectShelfLookups(rows, lang, client, current, consent, limit = 8) {
  const answers = new Map(), start = Date.now();
  let count = 0, previewChars = 0, retryAt = null, resumeAfter = null;
  for (const p of rows) {
    if (!current() || count >= limit || previewChars >= 65536 || (count && Date.now() - start >= 700)) break;
    const mode = shelfLookupMode(p, consent);
    if (!mode) continue;
    count++;
    const result = await client.lookup(p.code, lang, needsImageLookup(p), mode, current);
    if (!current()) break;
    previewChars += result.fields?.preview?.length || 0;
    if (result.fields || result.status === 'unknown' || result.invalidProduct)
      answers.set(p.id, { mode, result });
    if (result.retryAt || (result.status === 'unavailable' && !result.invalidProduct) || result.status === 'limited') {
      retryAt = result.retryAt || Date.now() + minute;
      resumeAfter = p.id;
      break;
    }
  }
  return { answers, retryAt, resumeAfter };
}

function imageMetadata(old, result) {
  const off = { ...old, status: old?.status ?? result.status };
  if (!result.imageUntil) return off;
  off.imageUntil = result.imageUntil;
  if (result.retryImage) {
    const failures = Math.min(7, (Number.isSafeInteger(old?.imageFailures) ? old.imageFailures : 0) + 1);
    // 1m, 4m, 16m, 64m, 256m; then at most once per 6h.
    off.imageFailures = failures;
    off.imageUntil += minute * (Math.min(360, 4 ** (failures - 1)) - 1);
  } else {
    // Deleting a property is not a cache-field update in the sync protocol.
    // Send an explicit reset so another replica cannot revive the old backoff.
    off.imageFailures = 0;
  }
  return off;
}

// Apply only to the same current eligible row. A late reply cannot resurrect a
// deleted item, override a private photo/manual blank or merge into another barcode.
export function applyShelfLookups(rows, answers, consent) {
  let changed = false;
  const next = rows.map(p => {
    const answer = answers.get(p.id);
    if (!answer || shelfLookupMode(p, consent) !== answer.mode || answer.result.key !== barcode(p.code)) return p;
    const { mode, result } = answer;
    changed = true;
    if (mode === 'pending') return enrich(p, result);
    const enriched = { ...p, off: imageMetadata(p.off, result) };
    if (result.fields?.preview && needsImage(p)) enriched.preview = result.fields.preview;
    return enriched;
  });
  return changed ? next : rows;
}

export function enrich(p, result) {
  if (!result?.key || result.key !== barcode(p.code)) return p;
  if (!result.fields && result.status !== 'unknown' && !result.invalidProduct) return p;
  const source = needsImage(p) ? imageMetadata(p.off, result) : p.off;
  const off = { ...source, until: result.until, status: result.status };
  const waitingForImage = needsImage(p) && (result.retryImage || (!result.imageUntil && p.off?.imageFailures));
  const retryPending = result.invalidProduct || waitingForImage;
  const next = { ...(retryPending ? p : clearLookup(p)), off };
  for (const field of [...textFields, 'preview']) {
    if (missing(p, field) && result.fields?.[field]) next[field] = result.fields[field];
  }
  return next;
}

class InvalidProduct extends Error {}
function clean(value) { return typeof value === 'string' ? value.trim().slice(0,200) : ''; }
async function readBytes(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) throw new InvalidProduct('Too large');
  const reader = response.body.getReader(), buffer = new Uint8Array(limit);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return buffer.subarray(0, length);
    if (length + value.length > limit) { await reader.cancel(); throw new InvalidProduct('Too large'); }
    buffer.set(value, length);
    length += value.length;
  }
}
async function thumbnail(r) {
  if (r.status >= 500) throw Error('Provider unavailable');
  if (!r.ok || !/^image\/jpeg\b/i.test(r.headers.get('content-type'))) throw new InvalidProduct('Not JPEG');
  const bytes = await readBytes(r, 131072);
  if (bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) throw new InvalidProduct('Incomplete JPEG');
  try {
    const { width, height } = decodeJpeg(bytes, {
      useTArray: true, tolerantDecoding: false, maxResolutionInMP: 0.2, maxMemoryUsageInMB: 12,
    });
    if (!width || !height || width > 400 || height > 400) throw Error('Not a thumbnail');
  } catch { throw new InvalidProduct('Invalid JPEG'); }
  return 'data:image/jpeg;base64,' + base64.fromByteArray(bytes);
}

const providerClockKey = 'yummy-off-provider-not-before-v1';

export function foodClient(request, now = Date.now, foreground = () => true, clockStore) {
  const pending = new Map(), cache = new Map(), active = new Set(), times = [];
  let blockedUntil = 0, autoPausedUntil = 0, outages = 0, generation = 0;
  // Share only the absolute provider deadline across launches/accounts.
  // Never store a barcode, URL, header, language, account or grant here.
  function readProviderDeadline() {
    const saved = Number(clockStore?.getItem(providerClockKey));
    if (Number.isSafeInteger(saved) && saved > blockedUntil) blockedUntil = saved;
    return blockedUntil;
  }
  function providerPause() {
    autoPausedUntil = Math.max(now() + minute * Math.min(15, 2 ** Math.min(outages++, 4)), blockedUntil);
    return autoPausedUntil;
  }
  async function get(url, read) {
    if (now() < readProviderDeadline()) throw Error('Paused');
    const controller = new AbortController();
    active.add(controller);
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await request(url, {
        headers, credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
      });
      if (response.status === 429) {
        const retry = response.headers.get('retry-after');
        const date = /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry);
        blockedUntil = Math.max(blockedUntil, now() + minute, Math.min(Number.MAX_SAFE_INTEGER,date || 0));
        // Preserve a longer deadline learned by another tab during this fetch.
        // On write failure always retain the in-process deadline.
        readProviderDeadline();
        clockStore?.setItem(providerClockKey, String(blockedUntil));
        throw Error('Paused');
      }
      return await read(response);
    } catch (error) {
      controller.abort();
      throw error;
    } finally { active.delete(controller); clearTimeout(timeout); }
  }
  async function lookup(code, lang, withImage = true, mode = 'detail', current = () => true) {
    const key = barcode(code);
    if (!foreground() || !current() || !key || examples.has(key)) return { status:'skipped' };
    const locale = lang === 'de' ? 'de' : 'en';
    const id = key + locale + withImage + (mode === 'image' ? 'image' : 'details');
    if (pending.has(id)) return pending.get(id);
    const hit = cache.get(id);
    if (hit && Math.min(hit.until, hit.imageUntil ?? Infinity) > now()) return hit;
    while (times.length && times[0] <= now() - minute) times.shift();
    try { readProviderDeadline(); }
    catch { return { status:'unavailable', retryAt:now() + minute }; }
    if (now() < blockedUntil) return { status:'limited', retryAt:blockedUntil };
    if (mode !== 'detail' && now() < autoPausedUntil) return { status:'unavailable', retryAt:autoPausedUntil };
    if (times.length >= 30) return { status:'limited', retryAt:times[0] + minute };
    times.push(now());
    const started = generation;
    const live = () => started === generation && foreground() && current();
    const task = download(code, key, locale, withImage, live, mode);
    pending.set(id,task);
    try {
      const result = await task;
      if (result.until && pending.get(id) === task) {
        cache.set(id,result);
        if (cache.size > 24) cache.delete(cache.keys().next().value);
      }
      return result;
    } finally { if (pending.get(id) === task) pending.delete(id); }
  }
  async function download(code, key, locale, withImage, live, mode) {
    const select = mode === 'image' ? ['code'] : ['code','product_name_'+locale,'product_name','brands','generic_name_'+locale,'generic_name'];
    if (withImage) select.push('image_front_small_url','image_front_thumb_url');
    const url = 'https://world.openfoodfacts.org/api/v2/product/'+code.replace(/[ -]/g,'')+'.json?fields='+select.join(',');
    try {
      const data = await get(url, async r => {
        if (r.status === 404) return { status:0 };
        if (r.status === 400 || r.status === 422) throw new InvalidProduct('Invalid product');
        if (!r.ok) throw Error('Unavailable');
        return JSON.parse(new TextDecoder().decode(await readBytes(r,65536)));
      });
      if (!live()) return { status:'skipped' };
      if (data?.status === 0) {
        outages = 0;
        const until = now() + day;
        return { key, status:'unknown', until, ...(withImage && {imageUntil:until}) };
      }
      const p = data?.product;
      if (data?.status !== 1 || !p || barcode(String(p.code ?? data.code ?? '')) !== key) throw new InvalidProduct('Invalid response');
      const fields = {
        name:clean(p['product_name_'+locale]) || clean(p.product_name),
        description:clean(p['generic_name_'+locale]) || clean(p.generic_name),
        brand:clean(p.brands),
      };
      const image = [p.image_front_small_url,p.image_front_thumb_url].find(v => typeof v === 'string' && allowedImage.test(v));
      const until = now() + 7 * day;
      let imageUntil = withImage ? until : undefined, retryImage = false, retryAt;
      if (image && withImage) {
        try { fields.preview = await get(image,thumbnail); }
        catch (error) {
          if (!live()) return { status:'skipped' };
          retryImage = true;
          if (!(error instanceof InvalidProduct)) retryAt = providerPause();
          imageUntil = Math.max(now() + minute, retryAt || 0);
        }
      }
      if (!live()) return { status:'skipped' };
      if (!retryAt) outages = 0;
      const status = (mode === 'image' ? fields.preview : fields.name && fields.brand && (!withImage || fields.preview)) ? 'found' : 'partial';
      return { key, fields, status, until, imageUntil, retryImage, retryAt };
    } catch (error) {
      if (!live()) return { status:'skipped' };
      if (error instanceof SyntaxError || error instanceof InvalidProduct) {
        const until = now() + 15 * minute;
        return { key, status:'unavailable', invalidProduct:true, until, ...(withImage && {imageUntil:until}) };
      }
      return { status:now() < blockedUntil ? 'limited' : 'unavailable', retryAt:providerPause() };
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
