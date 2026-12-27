import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, before, after } from 'node:test';
import puppeteer from 'puppeteer-core';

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
            await press('Ohne Abruf nutzen');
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
          body: readFileSync('assets/no_product_image.jpg'),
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
    await press('Automatisch laden');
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
    await press('Download automatically');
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
    await press('Ohne Abruf nutzen');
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
    await press('Automatisch laden');
    await page.reload();
    await visible('Testglas');
    await open();
    await visible('Open Food Facts nicht erreichbar');
    assert.equal(requests.length, 1);
    await press('Zur Sammlung');
    await press('Persönliche Einstellungen');
    await press('Ohne Abruf nutzen');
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
      ['yes', 'Automatisch laden'],
      ['no', 'Ohne Abruf nutzen'],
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
            await press('Ohne Abruf nutzen');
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
  await press('Ohne Abruf nutzen');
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
  await press('Automatisch laden');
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
  await press('Ohne Abruf nutzen');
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
  await press('Ohne Abruf nutzen');
  await visible('Dein Regal ist noch leer');
  await signOut();
  await press('Mit Google anmelden');
  await visible('Nur bei Mia');
  await press('Persönliche Einstellungen');
  assert.equal(
    await page.$eval('[aria-label="Ohne Abruf nutzen"]', (e) => e.getAttribute('aria-pressed')),
    'true',
  );
  assert.deepEqual(errors, []);
});
