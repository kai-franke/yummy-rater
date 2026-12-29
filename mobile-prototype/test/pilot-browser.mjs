// Bundle a separate, local browser fixture. Neither credentials nor a test
// switch are compiled into the standalone demo or the native application.
import {
  cpSync,
  symlinkSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

test('A7–A8, A12, A14–A15: synthetic account access and stale online photo grants in a separate web build', async (t) => {
  mkdirSync('.expo', { recursive: true });
  const dir = mkdtempSync(resolve('.expo', 'private-ui-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of readdirSync('.').filter(
    (n) =>
      /\.(js|mjs|css)$/.test(n) || ['assets', 'locales', 'app.json', 'package.json'].includes(n),
  ))
    cpSync(name, join(dir, name), { recursive: true });
  writeFileSync(
    join(dir, 'metro.config.js'),
    "const c=require('expo/metro-config').getDefaultConfig(__dirname);c.watchFolders=[require('path').resolve(__dirname,'../../node_modules')];c.resolver.assetExts.push('wasm');module.exports=c;",
  );
  writeFileSync(
    join(dir, 'store.web.js'),
    `
  import {lookup,saveEntry} from './catalog.mjs';
  import * as photos from './photos';
  const identity='00000000-0000-4000-8000-000000000001';
  const peer='00000000-0000-4000-8000-000000000002';
  const account={id:'pilot-example-email-'+identity,provider:'email',methods:['email','google']};
  const rows=saveEntry([],{...lookup([],'036000291452'),rating:5,note:'Mild',name:'Kakao'});
  let social={identity,etag:'1',name:null,contacts:[],incoming:[]};
  const store={load(){},lookupPreference:()=>'no',persist(data){window.lastPersisted=data;},photos:{...photos,has:()=>false},destroy(){window.destroyed=true}};
  window.sharePhotoElsewhere=()=>{social={...social,etag:social.etag+'x',contacts:social.contacts.map(c=>({...c,items:c.items.map(i=>({...i,photo:true}))}))};};
  const remote={
    accessStatus:async()=>['email','google'],
    account:async op=>op==='finish'?{erased:true}:{receipt:'x',objects:[],closing:op==='close'},
    exchange:async()=>({version:1,device:'a',operation:null,ack:false,skipped:false}),
    social:async(op,args)=>{
      if(op==='profile')social.name=args.name;
      if(op==='accept')social.contacts=[{peer,name:'Lisa',all:false,stamp:'stamp',items:[]}];
      if(op==='invite')return {...social,token:identity+peer};
      if(op==='grant'){social.contacts=[{...social.contacts[0],...args}];window.granted=args;}
      if(op==='remove')social.contacts=[];
      if(op!=='read') social.etag+='a';
      return JSON.parse(JSON.stringify(social));
    }};
  const data={rows,lang:'de',sort:'latest',sync:{account:account.id,queue:[],device:'a',version:1,ticket:'x',binding:{methods:['email','google'],notice:['google']}}};
  export const sessions={restore:()=>({account,store,remote,data}),signOut(){}};
  export function watchSession(){}
  `,
  );
  writeFileSync(
    join(dir, 'export.web.js'),
    'export async function shareArchive(data){ window.exported=data; }',
  );
  const env = { ...process.env, CI: '1', EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1' };
  execFileSync(
    resolve('node_modules/.bin/expo'),
    ['export', '--platform', 'web', '--max-workers', '2'],
    { cwd: dir, env, stdio: 'inherit' },
  );
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
  execFileSync(process.execPath, ['standalone.mjs'], { cwd: dir, env });
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(join(dir, 'dist', 'Yummy-Rater.html'));
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:' + server.address().port + '/';
  await page.setRequestInterception(true);
  page.on('request', (req) =>
    req.url() === origin || /^(data:|blob:)/.test(req.url()) ? req.continue() : req.abort(),
  );
  page.on('pageerror', (e) => console.error(e.message));
  page.setDefaultTimeout(7500);
  await page.setViewport({ width: 320, height: 680 });
  await page.goto(origin);
  const press = (label) => page.locator('::-p-aria([name="' + label + '"][role="button"])').click();
  const visible = (text) =>
    page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
  try {
    await visible('Synchronisiert');
    await visible('Weitere bestätigte Zugänge für dieses Regal: Google');
    await press('Hinweis ausblenden');
    await page.waitForFunction(()=>!document.body.innerText.includes('Weitere bestätigte Zugänge'));
    await press('Persönliche Einstellungen');
    await visible('Bestätigte Anmeldewege: E-Mail, Google');
    await visible('Hinzufügen und Entfernen sind in diesem Teststand gesperrt.');
    await press('Zugang online prüfen');
    await visible('Kein Anmeldeweg wurde geändert.');
    await press('Kontakte und Freigaben');
    await page.type('input[aria-label="Dein Anzeigename"]', 'Mia');
    await press('Anzeigenamen speichern');
    await press('Link und QR erstellen');
    await visible('Link teilen');
    const link = await page.evaluate(
      () => document.body.innerText.match(/app\.yummyrater\.prototype:\/\/invite\/[a-f0-9-]+/)[0],
    );
    assert.ok(await page.$('svg[aria-label="Einladungs-QR"]'));
    await page.type('input[aria-label="Einladungslink einfügen"]', link);
    await press('Einladung annehmen');
    await press('Lisa · 000002 · 0');
    await press('Alle, auch künftige');
    await press('Notiz teilen');
    await press('Freigabe prüfen');
    await visible('Mild');
    await press('Freigabe speichern');
    await visible('Lisa · 000002 · Alle');
    const grant = await page.evaluate(() => window.granted);
    assert.equal(grant.items[0].note, true);
    assert.equal(grant.items[0].photo, false);
    await press('Zur Sammlung');
    await page.locator('::-p-text(Kakao)').click();
    // The device is online, but grant changes elsewhere have not reached this
    // open detail screen. The edit must not promise its cached list is current.
    await page.evaluate(() => window.sharePhotoElsewhere());
    await press('Produktfoto');
    const [chooser]=await Promise.all([page.waitForFileChooser(),press('Aus Galerie wählen')]);
    await chooser.accept([resolve('test/fixtures/gallery-gps.jpg')]);
    await visible('Foto verwenden');
    await visible('Zuletzt bekannte Fotoempfänger: Keine auf diesem Gerät bekannt.');
    await visible('Auch online können beim Abgleich andere Kontakte das Foto sehen.');
    await press('Fotofreigaben prüfen oder ändern');
    await press('Lisa · 000002 · Alle');
    await visible('✓ Foto teilen');
    await press('✓ Foto teilen');
    await press('Freigabe prüfen');
    await press('Freigabe speichern');
    await visible('Lisa · 000002 · Alle');
    assert.equal(await page.evaluate(() => window.granted.items[0].photo),false);
    await press('Zurück zum Fotoentwurf');
    await visible('Foto verwenden');
    assert.ok(!await page.evaluate(() => window.lastPersisted.rows[0].ownPhoto));
    await press('Foto verwenden');
    await visible('Auch online können beim Abgleich andere Kontakte das Foto sehen.');
    // Leave without saving the product. Only the deliberately confirmed
    // permission change was persisted; the draft pixels never entered sync.
    await press('Zur Sammlung');
    assert.ok(!await page.evaluate(() => window.lastPersisted.rows[0].ownPhoto));
    await press('Persönliche Einstellungen');
    await press('Kontakte und Freigaben');
    await press('Lisa · 000002 · Alle');
    await press('Kontakt entfernen');
    await press('Kontakt und beide Freigaben entfernen');
    await visible('Anzeigenamen speichern');
    await press('Zur Sammlung');
    await press('Persönliche Einstellungen');
    await press('Export und Kontolöschung');
    await press('CSV, JSON und Fotos exportieren');
    assert.equal(await page.evaluate(() => window.exported.entries[0].note), 'Mild');
    await press('Konto löschen');
    await page.type('input[aria-label="LÖSCHEN"]', 'LÖSCHEN');
    await press('Konto endgültig löschen');
    await page.waitForFunction(() => window.destroyed === true);
    await visible('Dein Regal wartet');
  } catch (error) {
    console.error(
      (await page.evaluate(() => document.body.innerText)).replace(
        /app\.yummyrater\.prototype:\/\/invite\/\S+/g,
        '[test]',
      ),
    );
    throw error;
  }
});
