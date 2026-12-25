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
  const frame = Buffer.concat([Buffer.from('FRAME\n'), pixels, Buffer.alloc(pixels.length / 2, 128)]);
  writeFileSync(
    filename,
    Buffer.concat([Buffer.from('YUV4MPEG2 W640 H320 F10:1 Ip A1:1 C420jpeg\n'), frame, frame, frame]),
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
        args.push('--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + filename);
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
        async function openShelf() {
          // Only the same local HTML file is available between sessions.
          await page.setOfflineMode(false);
          await page.goto(origin);
          await visible('Meine Sammlung');
          await page.setOfflineMode(true);
        }
        async function scan() {
          await press('Scannen');
          await press('Kamera starten');
        }
        await openShelf();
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
