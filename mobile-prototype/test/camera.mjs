import assert from 'node:assert/strict';
import { syntheticJpeg } from './fixtures/synthetic-jpeg.mjs';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, before, after } from 'node:test';
import puppeteer from 'puppeteer-core';
import { assertGalleryRoundTrip } from './gallery-roundtrip.mjs';
import { lookup } from '../catalog.mjs';

// Serve the standalone export alone. No asset endpoint, dev server or remote decoder.
const html = readFileSync('dist/Yummy-Rater.html');
const server = createServer((request, response) => {
  if (request.url !== '/') return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
});
let origin;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

// The three printed barcodes are 187 pt apart. At 144 dpi each crop is 640 × 320.
// Chromium takes YUV4MPEG2 video. A grey frame has neutral chroma on both planes.
function videoFromSheet(index, filename) {
  const image = execFileSync('pdftoppm', [
    '-gray',
    '-singlefile',
    '-r',
    '144',
    '-x',
    '276',
    '-y',
    String(372 + index * 374),
    '-W',
    '640',
    '-H',
    '320',
    '../docs/Scantest.pdf',
  ]);
  const header = Buffer.from('P5\n640 320\n255\n');
  assert.deepEqual(image.subarray(0, header.length), header);
  const pixels = image.subarray(header.length);
  assert.equal(pixels.length, 640 * 320);
  const frame = Buffer.concat([
    Buffer.from('FRAME\n'),
    pixels,
    Buffer.alloc(pixels.length / 2, 128),
  ]);
  writeFileSync(
    filename,
    Buffer.concat([
      Buffer.from('YUV4MPEG2 W640 H320 F10:1 Ip A1:1 C420jpeg\n'),
      frame,
      frame,
      frame,
    ]),
  );
}

for (const { index, code, product, denied } of [
  { index: 0, code: '2000000000008', product: 'Haferdrink Barista' },
  { index: 1, code: '2000000000077', product: 'Mangosaft' },
  { index: 2, code: '2000000000091' },
  { denied: true, code: '2000000000008', product: 'Haferdrink Barista' },
]) {
  test(
    denied ? 'Manual entry offline after camera denial' : 'Offline camera reads ' + code,
    async (t) => {
      const args = ['--use-fake-device-for-media-stream'];
      if (!denied) {
        const dir = mkdtempSync(join(tmpdir(), 'yummy-camera-'));
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        const filename = join(dir, 'barcode.y4m');
        videoFromSheet(index, filename);
        args.push(
          '--use-fake-ui-for-media-stream',
          '--use-file-for-fake-video-capture=' + filename,
        );
      }
      const browser = await puppeteer.launch({
        executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
        headless: true,
        args,
      });
      try {
        if (denied) await browser.defaultBrowserContext().overridePermissions(origin, []);
        const page = await browser.newPage();
        page.setDefaultTimeout(10000);
        await page.setViewport({ width: 390, height: 844 });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.setRequestInterception(true);
        page.on('request', (request) => {
          const url = request.url();
          if (/^https?:/.test(url) && url !== origin + '/') {
            errors.push(url);
            return request.abort();
          }
          return request.continue();
        });
        const visible = (text) =>
          page.waitForFunction((expected) => document.body.innerText.includes(expected), {}, text);
        const press = (label) =>
          page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
        async function openShelf(firstUse = false) {
          // Only the same local HTML file is available between sessions.
          await page.setOfflineMode(false);
          await page.goto(origin);
          if (firstUse) {
            await press('Mit Google anmelden');
            await press('Keine Detailabrufe');
          }
          await visible('Meine Sammlung');
          await page.setOfflineMode(true);
        }
        async function scan() {
          await press('Scannen');
          await press('Kamera starten');
        }
        await openShelf(true);
        await scan();
        if (denied) {
          await visible('Kamera nicht verfügbar');
          await page.type('input', code);
          await press('Öffnen');
        }
        await visible('Deine Bewertung');
        await visible(code);
        if (product) await visible(product);
        else await page.waitForSelector('input[aria-label="Produktname"]');
        assert.equal(await page.$('video'), null);
        if (product === 'Mangosaft') {
          await visible('Nicht in deiner Sammlung');
          await press('5 von 5 Sternen');
          await press('Nein');
          await press('Speichern');
          await visible('Auf diesem Gerät gespeichert');
          await openShelf();
          await visible('9 Produkte');
          await scan();
          await visible('5/5');
          await visible('Lisa');
          await visible('Zum Frühstück!');
          await page.waitForFunction(() =>
            document.body.innerText.split('\n').includes('Wieder kaufen'),
          );
          // A change of stars must leave the previous repurchase answer intact.
          await press('3 von 5 Sternen');
          await press('Speichern');
          await visible('Auf diesem Gerät gespeichert');
          await press('Zur Sammlung');
          await page.waitForFunction(() =>
            [...document.querySelectorAll('[role=button]')].some(
              (button) =>
                button.innerText.includes('Mangosaft') && button.innerText.includes('Nicht wieder'),
            ),
          );
        } else if (!product) {
          await page.type('input[aria-label="Produktname"]', 'Testsaft');
          await page.type('textarea', 'Mild');
          await press('4 von 5 Sternen');
          await press('Speichern');
          await visible('Auf diesem Gerät gespeichert');
          await openShelf();
          await visible('10 Produkte');
          await scan();
          await visible('Deine Bewertung');
          await visible('Testsaft');
          await visible('4/5');
          assert.equal(await page.$eval('textarea', (field) => field.value), 'Mild');
        }
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );
}

test('Opt-in lookup during manual edits, quick save and offline restart', async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    await page.setViewport({ width: 360, height: 800 });
    const code = '3017620422003';
    const image =
      'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_de.1.200.jpg';
    const requests = [];
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setRequestInterception(true);
    const gate = Promise.withResolvers();
    const headers = { 'access-control-allow-origin': '*' };
    page.on('request', async (request) => {
      const url = request.url();
      if (!/^https?:/.test(url) || url === origin + '/') return request.continue();
      requests.push(url);
      if (url === image)
        return request.respond({
          headers,
          contentType: 'image/jpeg',
          body: syntheticJpeg,
        });
      if (
        !url.startsWith('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=')
      )
        return request.abort();
      await gate.promise;
      return request.respond({
        headers,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 1,
          product: {
            code,
            product_name_de: 'Vorschlag',
            brands: 'Testmarke',
            generic_name_de: 'Aufstrich',
            image_front_small_url: image,
          },
        }),
      });
    });
    const press = (label) =>
      page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
    const visible = (text) =>
      page.waitForFunction((expected) => document.body.innerText.includes(expected), {}, text);
    const open = async () => {
      await press('Scannen');
      await page.type('input[aria-label="Code eingeben"]', code);
      await press('Öffnen');
      await visible('Deine Bewertung');
    };
    await page.goto(origin);
    await press('Mit Google anmelden');
    await visible('Produktdaten automatisch laden?');
    assert.deepEqual(requests, []);
    await press('Detailabrufe erlauben');
    await visible('Meine Sammlung');
    await page.reload();
    await visible('Meine Sammlung');
    assert.deepEqual(requests, []);
    await open();
    await visible('wird abgefragt');
    await page.type('input[aria-label="Produktname"]', 'Mein Glas');
    await page.type('textarea', 'Privat');
    await press('4 von 5 Sternen');
    await press('Nein');
    await press('Speichern');
    await visible('Auf diesem Gerät gespeichert');
    gate.resolve();
    await visible('Testmarke');
    await visible('Mein Glas');
    await visible('Aufstrich');
    await page.reload();
    await visible('10 Produkte');
    await page.setOfflineMode(true);
    await open();
    await visible('Testmarke');
    await visible('Mein Glas');
    await visible('4/5');
    await page.waitForFunction(() =>
      [...document.images].some(
        (img) => img.src.startsWith('data:image/jpeg') && img.naturalWidth > 0,
      ),
    );
    assert.equal(await page.$eval('textarea', (field) => field.value), 'Privat');
    assert.equal(requests.length, 2);
    assert.equal(requests[1], image);
    assert.ok(!requests[0].includes('Privat'));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('Offline English entry can be enriched later without saving the next edit', async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.setViewport({ width: 320, height: 680 });
    const code = '036000291452';
    let calls = 0;
    const gate = Promise.withResolvers();
    await page.setRequestInterception(true);
    page.on('request', async (request) => {
      const url = request.url();
      if (!/^https?:/.test(url) || url === origin + '/') return request.continue();
      calls++;
      if (calls === 1 || !url.includes('product_name_en')) return request.abort();
      await gate.promise;
      return request.respond({
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify({
          status: 1,
          product: {
            code,
            product_name_en: 'Online name',
            brands: 'New brand',
            generic_name_en: 'Juice',
          },
        }),
      });
    });
    const press = (label) =>
      page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
    const visible = (text) =>
      page.waitForFunction((expected) => document.body.innerText.includes(expected), {}, text);
    const open = async () => {
      await press('Scan');
      await page.type('input[aria-label="Enter barcode"]', code);
      await press('Open');
      await visible('Your rating');
    };
    await page.goto(origin);
    await press('Mit Google anmelden');
    await press('Switch to English');
    await press('Allow product detail lookups');
    await open();
    await visible('Open Food Facts unavailable');
    await page.type('input[aria-label="Product name"]', 'My drink');
    await page.type('textarea', 'Saved');
    await press('3 out of 5 stars');
    await press('Save');
    await visible('Saved on this device');
    await page.reload();
    await visible('My drink');
    assert.equal(calls, 1);
    await open();
    await visible('Checking Open Food Facts');
    await page.type('textarea', ' draft');
    await press('5 out of 5 stars');
    gate.resolve();
    await visible('New brand');
    await visible('5/5');
    await visible('My drink');
    await page.reload();
    await open();
    await visible('New brand');
    await visible('My drink');
    await visible('3/5');
    assert.equal(await page.$eval('textarea', (field) => field.value), 'Saved');
    assert.equal(calls, 2);
  } finally {
    await browser.close();
  }
});

test('First-use choice and later changes persist without switches in the scanner or product', async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.setViewport({ width: 320, height: 680 });
    const requests = [];
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (!/^https?:/.test(request.url()) || request.url() === origin + '/')
        return request.continue();
      requests.push(request.url());
      return request.abort();
    });
    const press = (label) =>
      page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
    const visible = (text) =>
      page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
    const open = async () => {
      await press('Scannen');
      assert.equal(await page.$('input[type="checkbox"]'), null);
      await page.type('input[aria-label="Code eingeben"]', '036000291452');
      await press('Öffnen');
      await visible('Deine Bewertung');
      assert.equal(await page.$('input[type="checkbox"]'), null);
    };
    await page.goto(origin);
    await press('Mit Google anmelden');
    await visible('Produktdaten automatisch laden?');
    await page.setOfflineMode(true);
    await press('Keine Detailabrufe');
    await visible('Meine Sammlung');
    await page.setOfflineMode(false);
    await page.reload();
    await visible('Meine Sammlung');
    await open();
    await page.type('input[aria-label="Produktname"]', 'Testglas');
    await press('Speichern');
    await visible('Auf diesem Gerät gespeichert');
    assert.deepEqual(requests, []);
    await press('Zur Sammlung');
    await press('Persönliche Einstellungen');
    await press('Detailabrufe erlauben');
    await page.reload();
    await visible('Testglas');
    await open();
    await visible('Open Food Facts nicht erreichbar');
    assert.equal(requests.length, 1);
    await press('Zur Sammlung');
    await press('Persönliche Einstellungen');
    await press('Keine Detailabrufe');
    await page.reload();
    await visible('Meine Sammlung');
    await open();
    await visible('Testglas');
    assert.equal(requests.length, 1);
  } finally {
    await browser.close();
  }
});

test('Existing explicit preferences skip first use, including a previous opt-out', async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  try {
    for (const [value, expected] of [
      ['yes', 'Detailabrufe erlauben'],
      ['no', 'Keine Detailabrufe'],
    ]) {
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.evaluateOnNewDocument(
        (choice) => localStorage.setItem('yummy-off-enabled', choice),
        value,
      );
      await page.goto(origin);
      await page.locator('::-p-aria([name="Mit Google anmelden"][role="button"])').click();
      await page.locator('::-p-aria([name="Persönliche Einstellungen"][role="button"])').click();
      await page.waitForFunction(
        (label) =>
          [...document.querySelectorAll('[role=button]')].some(
            (button) =>
              button.innerText === label && button.getAttribute('aria-pressed') === 'true',
          ),
        {},
        expected,
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

for (const denied of [false, true]) {
  test(
    'Offline product photo ' + (denied ? 'denied' : 'retake, restart, cancel and remove'),
    async () => {
      const args = ['--use-fake-device-for-media-stream'];
      if (!denied) args.push('--use-fake-ui-for-media-stream');
      const browser = await puppeteer.launch({
        executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
        headless: true,
        args,
      });
      try {
        if (denied) await browser.defaultBrowserContext().overridePermissions(origin, []);
        const page = await browser.newPage();
        page.setDefaultTimeout(20000);
        await page.setViewport({ width: 360, height: 800 });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('request', (req) => {
          if (/^https?:/.test(req.url()) && !req.url().startsWith(origin + '/'))
            errors.push(req.url());
        });
        const press = (label) =>
          page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
        const visible = (text) =>
          page.waitForFunction((expected) => document.body.innerText.includes(expected), {}, text);
        const code = '2000000000091';
        const stored = () =>
          page.evaluate(
            (id) =>
              JSON.parse(localStorage.getItem('yummy-prototype-v1')).rows.find(
                (row) => row.code === id,
              ),
            code,
          );
        async function open(first = false) {
          await page.setOfflineMode(false);
          await page.goto(origin);
          if (first) {
            await press('Mit Google anmelden');
            await press('Keine Detailabrufe');
          }
          await page.setOfflineMode(true);
          await press('Scannen');
          await page.type('input[aria-label="Code eingeben"]', code);
          await press('Öffnen');
          await visible('Deine Bewertung');
        }
        async function capture() {
          await visible('Auslösen');
          const track = await page.evaluateHandle(
            () => document.querySelector('video').srcObject.getVideoTracks()[0],
          );
          await press('Auslösen');
          await visible('Foto verwenden');
          await page.waitForFunction(
            (streamTrack) => streamTrack.readyState === 'ended',
            {},
            track,
          );
          await track.dispose();
        }
        async function save() {
          await press('Speichern');
          await visible('Auf diesem Gerät gespeichert');
        }
        await open(true);
        await page.type('input[aria-label="Produktname"]', 'Testglas');
        await page.type('textarea', 'Mild');
        await press('4 von 5 Sternen');
        await press('Produktfoto');
        await press('Foto aufnehmen');
        if (denied) {
          await visible('Kamera nicht verfügbar');
          await press('Abbrechen');
          await save();
          assert.equal((await stored()).ownPhoto ?? null, null);
        } else {
          await capture();
          await press('Noch einmal');
          await capture();
          await press('Foto verwenden');
          await save();
          const { ownPhoto } = await stored();
          assert.match(ownPhoto, /^data:image\/jpeg;base64,/);
          await open();
          await visible('Testglas');
          await page.waitForFunction(
            (photo) =>
              [...document.images].some((img) => img.src === photo && img.naturalWidth > 0),
            {},
            ownPhoto,
          );
          await press('Produktfoto');
          await press('Foto aufnehmen');
          await capture();
          await press('Abbrechen');
          await save();
          assert.ok((await stored()).ownPhoto === ownPhoto);
          await press('Produktfoto');
          await press('Eigenes Foto entfernen');
          assert.ok((await stored()).ownPhoto === ownPhoto);
          await page.evaluate(() => {
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function () {
              Storage.prototype.setItem = write;
              throw new DOMException('Full', 'QuotaExceededError');
            };
          });
          await press('Speichern');
          await visible('Speichern fehlgeschlagen');
          assert.ok((await stored()).ownPhoto === ownPhoto);
          await save();
          assert.equal((await stored()).ownPhoto ?? null, null);
        }
        await open();
        await visible('Testglas');
        await visible('4/5');
        assert.equal(await page.$eval('textarea', (field) => field.value), 'Mild');
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );
}

test('A1: sign in, switch, resume offline and sign out across all four test identities', async (t) => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.setViewport({ width: 360, height: 800 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const visible = (text) =>
    page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
  const press = (label) => page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
  async function signOut() {
    await press('Persönliche Einstellungen');
    await press('Konto wechseln oder abmelden');
    await press('Jetzt abmelden');
    await visible('Dein Regal wartet');
  }
  // Serve the same bytes via interception even when Chromium reports no network.
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (req.url() === origin + '/') return req.respond({ contentType: 'text/html', body: html });
    if (/^https?:/.test(req.url())) errors.push(req.url());
    return req.abort();
  });
  await page.setOfflineMode(true);
  await page.goto(origin);
  await visible('Du bist offline');
  await press('Switch to English');
  await visible('You’re offline');
  await page.setOfflineMode(false);
  await press('Sign in with Google');
  await press('Zu Deutsch wechseln');
  await press('Keine Detailabrufe');
  await press('Scannen');
  await page.type('input', '2000000000091');
  await press('Öffnen');
  await page.type('input[aria-label="Produktname"]', 'Nur bei Mia');
  await press('Speichern');
  await visible('Auf diesem Gerät gespeichert');
  await press('Zur Sammlung');
  await press('Persönliche Einstellungen');
  await press('Konto wechseln oder abmelden');
  await press('Abbrechen');
  await press('Zur Sammlung');
  await visible('Nur bei Mia');
  await signOut();
  await press('Mit GitHub anmelden');
  await press('Detailabrufe erlauben');
  await visible('1 Produkt');
  await page.setOfflineMode(true);
  await page.reload();
  await visible('Haferdrink Barista');
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Nur bei Mia|Lisa|Ben/);
  await press('Scannen');
  await page.type('input', '2000000000008');
  await press('Öffnen');
  await visible('2/5');
  await press('Zur Sammlung');
  await signOut();
  await page.reload();
  await visible('Du bist offline');
  await page.setOfflineMode(false);
  await press('Mit Apple anmelden');
  await press('Keine Detailabrufe');
  await visible('Dein Regal ist noch leer');
  await signOut();
  await press('Mit E-Mail anmelden');
  await page.type('input', '000000');
  await press('Anmelden');
  await visible('Code falsch');
  await press('Zurück');
  await press('Mit E-Mail anmelden');
  await page.type('input', '246810');
  await press('Anmelden');
  await press('Keine Detailabrufe');
  await visible('Dein Regal ist noch leer');
  await signOut();
  await press('Mit Google anmelden');
  await visible('Nur bei Mia');
  await press('Persönliche Einstellungen');
  assert.equal(
    await page.$eval('[aria-label="Keine Detailabrufe"]', (e) => e.getAttribute('aria-pressed')),
    'true',
  );
  assert.deepEqual(errors, []);
});

async function offlineShelf(t, width, product, images = new Map(), syntheticNetwork = false) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.setViewport({ width, height: 844 });
  const errors = [],
    requests = [];
  let testOffline = false;
  // Synthetic sync fixtures intercept every external request. In A18 only,
  // model the network information consumed by Expo as well, so the scenario
  // is independent of headless-shell support for CDP network emulation.
  if (syntheticNetwork) await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'onLine', { get: () => localStorage.getItem('test-offline') !== 'yes' });
  });
  const setOffline = async offline => {
    if (!syntheticNetwork) return page.setOfflineMode(offline);
    testOffline = offline;
    await page.evaluate(value => {
      localStorage.setItem('test-offline', value ? 'yes' : 'no');
      window.dispatchEvent(new Event(value ? 'offline' : 'online'));
    }, offline);
  };
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = req.url();
    if (url === origin + '/') return req.respond({ contentType: 'text/html', body: html });
    if (!/^https?:/.test(url)) return req.continue();
    if (syntheticNetwork && testOffline) { errors.push('offline: ' + url); return req.abort(); }
    if (product && url.startsWith('https://world.openfoodfacts.org/api/v2/product/')) {
      requests.push(url);
      return req.respond({
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify({ status: 1, product: typeof product === 'function' ? product(url) : product }),
      });
    }
    if (images.has(url)) {
      requests.push(url);
      return req.respond({ headers: { 'access-control-allow-origin': '*' }, contentType: 'image/jpeg', body: images.get(url) });
    }
    errors.push(url);
    return req.abort();
  });
  const visible = (text) =>
    page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
  const press = (label) => page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
  const rows = (key = 'yummy-prototype-v1') =>
    page.evaluate((k) => JSON.parse(localStorage.getItem(k)).rows, key);
  await page.goto(origin);
  await press('Mit Google anmelden');
  await press('Detailabrufe erlauben');
  await setOffline(true);
  await page.waitForFunction(() => navigator.onLine === false);
  return { page, visible, press, rows, errors, requests, setOffline };
}

test('A5: switch from wish to unrated to stars offline in two independent accounts', async (t) => {
  const { page, visible, press, rows, errors } = await offlineShelf(t, 390);
  const name = 'Brötchen';
  for (const english of [false, true]) {
    const key = english ? 'yummy-collection-demo-alex' : 'yummy-prototype-v1';
    const choose = (de, en) => press(english ? en : de);
    const save = async () => {
      await choose('Speichern', 'Save');
      await visible(english ? 'Saved on this device' : 'Auf diesem Gerät gespeichert');
      await page.reload();
      await visible(name);
      const products = (await rows(key)).filter((p) => p.name === name);
      assert.equal(products.length, 1);
      return products[0];
    };
    const open = () => page.locator('::-p-text(Brötchen)').click();
    if (english) {
      await press('Persönliche Einstellungen');
      await press('Konto wechseln oder abmelden');
      await press('Jetzt abmelden');
      await page.setOfflineMode(false);
      await page.setViewport({ width: 320, height: 844 });
      await press('Switch to English');
      await press('Sign in with GitHub');
      await press('Allow product detail lookups');
      await page.setOfflineMode(true);
    }
    await choose('Ohne Barcode hinzufügen', 'Add without barcode');
    const input = english ? 'input[aria-label="Product name"]' : 'input[aria-label="Produktname"]';
    await page.type(input, '  ');
    await choose('Speichern', 'Save');
    await visible(english ? 'Please enter a name.' : 'Bitte gib einen Namen ein.');
    await page.type(input, name);
    await choose('Möchte ich probieren', 'Want to try');
    const wish = await save();
    assert.equal(wish.wish, true);
    assert.equal(wish.rating, null);
    await open();
    await choose('Unbewertet', 'Unrated');
    const unrated = await save();
    assert.equal(unrated.id, wish.id);
    assert.equal(unrated.wish, false);
    assert.equal(unrated.rating, null);
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /0\/5/);
    await open();
    await choose('4 von 5 Sternen', '2 out of 5 stars');
    await choose('Nein', 'No');
    await page.type('textarea', english ? 'Alex' : 'Mia');
    const rated = await save();
    assert.equal(rated.id, wish.id);
    assert.equal(rated.wish, false);
    assert.equal(rated.rating, english ? 2 : 4);
    assert.equal(rated.again, 'no');
    assert.equal(rated.note, english ? 'Alex' : 'Mia');
  }
  assert.equal((await rows()).find((p) => p.name === name).note, 'Mia');
  assert.deepEqual(errors, []);
});

for (const revoke of [false, true]) {
  test(
    'A4: offline photo and note survive restart, then ' +
      (revoke ? 'cancel lookup' : 'fill only missing fields'),
    async (t) => {
      const code = '036000291452';
      const { page, visible, press, rows, errors, requests } = await offlineShelf(t, 360, {
        code,
        product_name_de: 'Fremder Name',
        brands: 'Testmarke',
        generic_name_de: 'Aufstrich',
      });
      const product = async () => {
        const matches = (await rows()).filter((p) => p.code === code);
        assert.equal(matches.length, 1);
        return matches[0];
      };
      await press('Scannen');
      await page.type('input[aria-label="Code eingeben"]', code);
      await press('Öffnen');
      await visible('Offline. Fehlende Angaben');
      await page.type('input[aria-label="Produktname"]', 'Mein Glas');
      await page.type('textarea', 'Mild');
      await press('Produktfoto');
      await press('Foto aufnehmen');
      await press('Auslösen');
      await press('Foto verwenden');
      await press('Speichern');
      await visible('Auf diesem Gerät gespeichert');
      assert.deepEqual(requests, []);
      // Record the browser's own connectivity before Expo starts. A navigation
      // served by interception must not count as a successful reconnect.
      await page.evaluateOnNewDocument(() => {
        window.offlineAtLaunch = !navigator.onLine;
      });
      await page.reload();
      await visible('Mein Glas');
      assert.ok(await page.evaluate(() => window.offlineAtLaunch && !navigator.onLine));
      const before = await product();
      assert.equal(before.pendingLookup, true);
      assert.match(before.ownPhoto, /^data:image\/jpeg;base64,/);
      assert.deepEqual(requests, []);
      if (revoke) {
        await press('Persönliche Einstellungen');
        await press('Keine Detailabrufe');
        await press('Zur Sammlung');
        await visible('Mein Glas');
        assert.equal((await product()).pendingLookup, undefined);
      }
      await page.setOfflineMode(false);
      if (!revoke) await visible('Testmarke');
      await page.reload();
      await visible('Mein Glas');
      const after = await product();
      assert.equal(after.id, before.id);
      assert.equal(after.pendingLookup, undefined);
      assert.equal(after.name, 'Mein Glas');
      assert.equal(after.ownPhoto, before.ownPhoto);
      assert.equal(after.note, 'Mild');
      assert.equal(after.brand, revoke ? before.brand : 'Testmarke');
      assert.equal(requests.length, revoke ? 0 : 1);
      assert.doesNotMatch(requests.join(''), /Glas|Mild|base64/);
      assert.deepEqual(errors, []);
    },
  );
}

for (const consent of [true, false]) {
  test('A18: synced and initially cached imported products show API thumbnails on the shelf ' +
    (consent ? 'without opening details' : 'only with consent'), async (t) => {
    const codes = ['3017620422003', '036000291452', '4006381333931'];
    const images = new Map();
    const urlFor = code => 'https://images.openfoodfacts.org/images/products/' + code + '/front_de.1.200.jpg';
    const { page, visible, press, rows, errors, requests, setOffline } = await offlineShelf(t, 390, url => {
      const code = new URL(url).pathname.split('/').at(-1).replace('.json', '');
      assert.ok(codes.includes(code));
      return { code, product_name_de: 'API-Name darf nicht überschreiben', brands: 'API-Marke', image_front_small_url: urlFor(code) };
    }, images, true);
    // Synthetic images; no actual product data or real OFF requests.
    const [image, ownPhoto] = await page.evaluate(() => ['#397f82', '#f98140'].map(color => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 64, 64);
      return canvas.toDataURL('image/jpeg', 0.8);
    }));
    for (const code of codes) images.set(urlFor(code), Buffer.from(image.split(',')[1], 'base64'));
    const [cached, incoming, privatePhoto] = codes.map((code, index) => ({
      ...lookup([], code), saved: true, name: ['Import-A', 'Import-B', 'Privates Foto'][index],
      brand: 'Eigene Marke', wish: false, rating: 4, again: 'yes', note: 'Eigene Notiz', order: 100 + index,
      ...(index === 2 ? { ownPhoto } : {}),
    }));
    // Model one previously synced row and one arriving from a later remote
    // revision. Neither is marked pendingLookup (as with migrated records).
    await page.evaluate(({ cached, incoming, privatePhoto }) => {
      const key = 'yummy-prototype-v1';
      const data = JSON.parse(localStorage.getItem(key));
      data.rows.push(cached, privatePhoto);
      data.trial.server.rows.push(cached, incoming, privatePhoto);
      data.trial.server.version += 1;
      localStorage.setItem(key, JSON.stringify(data));
    }, { cached, incoming, privatePhoto });
    await page.reload();
    await visible('Import-A');
    await visible('Privates Foto');
    assert.deepEqual(requests, []);
    assert.equal((await rows()).find(p => p.id === cached.id).preview, undefined);
    // The pre-A18 detail preference is already persisted in the original key.
    // Even newly pulled records must wait for the separate shelf decision.
    await visible('Fehlende Regalbilder automatisch laden?');
    await setOffline(false);
    await visible('Import-B');
    await visible('Meine Sammlung');
    assert.deepEqual(requests, []);
    if (consent) await press('Regalbilder erlauben');
    else await press('Keine Regalbilder abrufen');
    if (consent) {
      await page.waitForFunction((uri) => [...document.images].filter(img => img.src === uri && img.naturalWidth === 64).length >= 2, {}, image);
    } else {
      // A server snapshot was installed, but no public request is allowed.
      assert.equal((await rows()).find(p => p.id === incoming.id).preview, undefined);
    }
    assert.equal((await rows()).find(p => p.id === privatePhoto.id).ownPhoto, ownPhoto);
    for (const entry of (await rows()).filter(p => codes.includes(p.code))) {
      assert.equal(entry.rating, 4);
      assert.equal(entry.note, 'Eigene Notiz');
      assert.equal(entry.brand, 'Eigene Marke');
      assert.ok(['Import-A','Import-B','Privates Foto'].includes(entry.name));
      if (entry.id !== privatePhoto.id) assert.equal(entry.preview, consent ? image : undefined);
    }
    assert.equal(requests.length, consent ? 4 : 0);
    assert.doesNotMatch(requests.join(''), /4006381333931|Eigene|Notiz|base64/);
    await setOffline(true);
    await page.reload();
    await visible('Import-B');
    if (consent) await page.waitForFunction((uri) => [...document.images].filter(img => img.src === uri && img.naturalWidth === 64).length >= 2, {}, image);
    assert.equal(requests.length, consent ? 4 : 0);
    assert.deepEqual(errors, []);
  });
}

test('A6: cancel a link, choose each difference, reopen both codes offline, delete only mine', async (t) => {
  const { page, visible, press, rows, errors } = await offlineShelf(t, 360);
  const [a, b] = await rows();
  async function compare() {
    await page.locator('::-p-text(Haferdrink Barista)').click();
    await press('Packungen verbinden');
    await press('Erdnussmus · ' + b.code);
    await visible('Was möchtest du behalten?');
  }
  await compare();
  await press('Abbrechen');
  await visible('9 Produkte');
  assert.equal((await rows()).length, 9);
  await compare();
  await press('Verbindung bestätigen');
  await visible('Bitte wähle');
  for (const choice of [
    'Bewertung · Packung 1 · 5/5',
    'Notiz · Packung 2 · Keine Angabe',
    'Produktname · Packung 1 · Haferdrink Barista',
    'Marke · Packung 2 · Nuto',
    'Produktbild · Packung 1 · Produktbild',
  ])
    await press(choice);
  await press('Verbindung bestätigen');
  await visible('8 Produkte');
  await page.reload();
  for (const code of [a.code, b.code]) {
    await press('Scannen');
    await page.type('input[aria-label="Code eingeben"]', code);
    await press('Öffnen');
    await visible('Haferdrink Barista');
    await visible('Nuto');
    await visible('Lisa');
    await visible('Ben');
    await visible('5/5');
    assert.equal(await page.$eval('textarea', (e) => e.value), '');
    if (code === a.code) await press('Zur Sammlung');
  }
  await press('Eintrag löschen');
  await press('Löschen');
  await visible('9 Produkte');
  assert.equal((await rows()).filter((p) => p.shared && !p.saved).length, 4);
  assert.deepEqual(errors, []);
});

test('A4, A10, A11: retry a lost reply, choose stars and discard a stale edit on two demo devices', async (t) => {
  const { page, visible, press, rows, errors } = await offlineShelf(t, 320);
  const open = () => page.locator('::-p-text(Barista oat milk)').click();
  async function settings() {
    await press('Personal settings');
  }
  async function change(stars) {
    await open();
    await press(stars + ' out of 5 stars');
    await press('Save');
    await visible('Saved on this device');
    await press('Back to collection');
  }
  await press('Switch to English');
  await settings();
  await press('Pause sync');
  await press('Back to collection');
  await change(4);
  await page.setOfflineMode(false);
  await settings();
  await press('Simulate lost reply');
  await page.reload();
  await visible('Pending 1');
  await settings();
  await press('Switch to test device 2');
  await open();
  await visible('4/5');
  await press('Back to collection');
  await settings();
  await press('Switch to test device 1');
  await settings();
  await press('Resume sync');
  await press('Back to collection');
  await visible('My collection');
  assert.equal((await rows()).length, 9);
  await settings();
  await press('Pause sync');
  await press('Back to collection');
  await change(3);
  await settings();
  await press('Switch to test device 2');
  await change(2);
  await settings();
  await press('Switch to test device 1');
  await settings();
  await press('Resume sync');
  await press('Back to collection');
  await press('Compare edits');
  await press('Rating · This device · 3/5');
  await press('Apply choices');
  await settings();
  await press('Switch to test device 2');
  await open();
  await visible('3/5');
  await page.setOfflineMode(true);
  await press('Delete entry');
  await press('Delete');
  await page.reload();
  await visible('Pending 1');
  await settings();
  await press('Switch to test device 1');
  await change(1);
  await settings();
  await press('Switch to test device 2');
  await page.setOfflineMode(false);
  await settings();
  await visible('Synced');
  await press('Switch to test device 1');
  await visible('Older edits to it were discarded');
  await open();
  await visible('Not in your collection');
  await visible('Lisa');
  assert.deepEqual(errors, []);
});

test('A9: combine brand, contact and stars offline, keep sort and reach the last tile above Scan', async (t) => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const press = (label) => page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
  const visible = (text) =>
    page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
  await page.setViewport({ width: 320, height: 680 });
  await page.goto(origin);
  await press('Mit Google anmelden');
  await press('Keine Detailabrufe');
  await visible('9 Produkte');
  await page.setOfflineMode(true);
  await page.type('input[aria-label="Produkte suchen"]', 'haferdrnk');
  await visible('Haferdrink Barista');
  await press('Leeren');
  await press('Filter');
  await press('Lisa');
  await press('4/5');
  await press('Sol');
  await visible('Mangosaft');
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Haferdrink Barista/);
  await press('Filter zurücksetzen');
  await press('Sortierung');
  await press('Name');
  await page.setOfflineMode(false);
  await page.reload();
  await visible('9 Produkte');
  assert.equal(await page.$eval('[aria-label="Sortierung"]', (el) => el.innerText.trim()), 'Name');
  for (const width of [320, 390, 768]) {
    await page.setViewport({ width, height: 730 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth);
    const geometry = await page.evaluate(async () => {
      const buttons = [...document.querySelectorAll('[role=button]')];
      const last = buttons.filter((b) => b.innerText.includes('Mangosaft')).at(-1);
      const scan = buttons.find((b) => b.getAttribute('aria-label') === 'Scannen');
      last.scrollIntoView({ block: 'end' });
      await new Promise(requestAnimationFrame);
      return [
        last.getBoundingClientRect().bottom,
        scan.getBoundingClientRect().top,
        scan.getBoundingClientRect().height,
      ];
    });
    assert.ok(geometry[0] <= geometry[1] && geometry[2] >= 48, JSON.stringify(geometry));
  }
});

test('A14: choose one offline gallery image, preview edits, cancel replacement, retain only the private JPEG after restart', async (t) => {
  const { page, visible, press, rows, errors, requests } = await offlineShelf(t, 390);
  const fixture = new URL('./fixtures/gallery-gps.jpg', import.meta.url);
  const original = readFileSync(fixture);
  const pick = async () => {
    const [chooser] = await Promise.all([page.waitForFileChooser(), press('Aus Galerie wählen')]);
    assert.equal(chooser.isMultiple(), false);
    await chooser.accept([fixture.pathname]);
    await visible('Foto verwenden');
  };
  await press('Scannen');
  await page.type('input[aria-label="Code eingeben"]', '2000000000091');
  await press('Öffnen');
  await page.type('input[aria-label="Produktname"]', 'Galerieglas');
  await press('Produktfoto');
  await pick();
  await visible('800 × 1600 px');
  await press('90° nach rechts drehen');
  await visible('1600 × 800 px');
  await press('Links zuschneiden');
  await visible('1600 × 889 px');
  const preview = await page.waitForFunction(() => [...document.images].find(img =>
    img.src.startsWith('data:image/jpeg;base64,') && img.naturalWidth === 400 && img.naturalHeight === 222)?.src);
  const previewBytes = Buffer.from((await preview.jsonValue()).split(',')[1], 'base64');
  assert.equal(previewBytes.includes('Exif'), false);
  assert.equal(previewBytes.includes('synthetic-private-caption'), false);
  await preview.dispose();
  await press('Foto verwenden');
  await press('Speichern');
  await visible('Auf diesem Gerät gespeichert');
  const stored = (await rows()).find(p => p.name === 'Galerieglas').ownPhoto;
  assert.match(stored, /^data:image\/jpeg;base64,/);
  const encoded = Buffer.from(stored.split(',')[1], 'base64');
  t.diagnostic('Synthetic flat-colour image: full ' + encoded.length + ' bytes, thumbnail ' + previewBytes.length + ' bytes');
  assert.equal(encoded.includes('Exif'), false);
  assert.equal(encoded.includes('synthetic-private-caption'), false);
  assert.ok(original.includes('synthetic-private-caption'));
  const dimensions = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode(); return [img.naturalWidth, img.naturalHeight];
  },stored);
  assert.deepEqual(dimensions, [1600, 889]);
  await page.reload(); await visible('Galerieglas');
  await page.locator('::-p-text(Galerieglas)').click();
  await press('Produktfoto');
  // A file can be listed by a provider while offline but fail to decode.
  const badDir = mkdtempSync(join(tmpdir(), 'yummy-gallery-unavailable-'));
  t.after(() => rmSync(badDir, { recursive:true, force:true }));
  const unavailable = join(badDir, 'not-downloaded.jpg');
  writeFileSync(unavailable, 'no local pixels');
  const [unreadable] = await Promise.all([page.waitForFileChooser(), press('Aus Galerie wählen')]);
  await unreadable.accept([unavailable]);
  await visible('Bild nicht verfügbar.');
  assert.equal((await rows()).find(p => p.name === 'Galerieglas').ownPhoto, stored);
  await pick();
  await press('Abbrechen');
  await press('Speichern');
  await visible('Auf diesem Gerät gespeichert');
  assert.equal((await rows()).find(p => p.name === 'Galerieglas').ownPhoto, stored);
  await assertGalleryRoundTrip(encoded, previewBytes);
  assert.deepEqual(readFileSync(fixture),original);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});

test('A18: truncated transfer retries on the open shelf and stops while backgrounded or revoked', async t => {
  const code = '036000291452';
  const image = 'https://images.openfoodfacts.org/images/products/036000291452/front_de.1.200.jpg';
  const images = new Map([[image, syntheticJpeg.subarray(0,100)]]);
  const { page, visible, press, rows, requests, errors, setOffline } = await offlineShelf(t,390,
    { code, image_front_small_url:image },images,true);
  await page.evaluateOnNewDocument(() => {
    // Real subscription, timers, fetch, decoder and commit. Compress just the
    // minute-long retry interval and feed OS foreground events at the boundary.
    const real = Date.now, set = window.setTimeout.bind(window);
    let offset = 0, hidden = false;
    Date.now = () => real() + offset;
    Object.defineProperty(document,'visibilityState',{get:() => hidden ? 'hidden' : 'visible'});
    window.testBackground = value => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
    window.setTimeout = (f,ms,...args) => {
      if (ms > 59000 && ms < 61000) {
        window.retryScheduled = true;
        return set(() => { offset += ms; f(...args); },1200);
      }
      return set(f,ms,...args);
    };
  });
  const inject = item => page.evaluate(item => {
    const key = 'yummy-prototype-v1', data = JSON.parse(localStorage.getItem(key));
    data.rows.push(item); data.trial.server.rows.push(item); localStorage.setItem(key,JSON.stringify(data));
  },item);
  await inject({ ...lookup([],code), saved:true, name:'Testvorschau', rating:4, order:99 });
  await page.reload();
  await visible('Testvorschau');
  await press('Regalbilder erlauben');
  await page.evaluate(() => window.testBackground(true));
  await setOffline(false);
  assert.deepEqual(requests,[]);
  await page.evaluate(() => window.testBackground(false));
  await page.waitForFunction(() => window.retryScheduled);
  assert.equal((await rows()).find(p => p.code === code).preview, undefined);
  images.set(image, syntheticJpeg);
  // No navigation, reconnect or manual retry: expiry alone must recover.
  await page.waitForFunction(() => [...document.images].some(img => img.src.startsWith('data:image/jpeg') && img.naturalWidth === 8));
  assert.equal(requests.length,4);
  await press('Persönliche Einstellungen');
  await press('Keine Regalbilder abrufen');
  await press('Zur Sammlung');
  await inject({ ...lookup([],'3017620422003'),saved:true,name:'Nach Widerruf',rating:4,order:100 });
  await page.reload(); await visible('Nach Widerruf');
  assert.equal(requests.length,4);
  assert.deepEqual(errors,[]);
});

test('A18: shelf consent and the prior detail preference stay with the selected account', async t => {
  const { page, press, visible, requests, errors, setOffline } = await offlineShelf(t,390,null,new Map(),true);
  await setOffline(false);
  await press('Regalbilder erlauben');
  async function switchTo(provider) {
    await press('Persönliche Einstellungen');
    await press('Konto wechseln oder abmelden');
    await press('Jetzt abmelden');
    await press('Mit ' + provider + ' anmelden');
  }
  await switchTo('GitHub');
  await visible('Produktdaten automatisch laden?');
  await press('Keine Detailabrufe');
  await press('Persönliche Einstellungen');
  // A grant for Mia (Google) must not be shown as a grant for Alex.
  const selected = label => page.evaluate(label => [...document.querySelectorAll('[role=button]')]
    .some(b => b.innerText === label && b.getAttribute('aria-pressed') === 'true'),label);
  assert.equal(await selected('Regalbilder erlauben'),false);
  await press('Keine Regalbilder abrufen');
  await press('Zur Sammlung');
  await switchTo('Google');
  await visible('Meine Sammlung');
  await press('Persönliche Einstellungen');
  assert.equal(await selected('Regalbilder erlauben'),true);
  assert.equal(await selected('Detailabrufe erlauben'),true);
  assert.deepEqual(requests,[]); assert.deepEqual(errors,[]);
});
