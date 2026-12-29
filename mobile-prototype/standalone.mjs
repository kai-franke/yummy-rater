// Package the Expo web build as a local, self-contained usability study.
// The web scanner also works without a network or provider setup.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const read = (src) => readFileSync('dist' + src, 'utf8');
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  wasm: 'application/wasm',
};
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const licenses = [
  ...Object.keys(dependencies).map((name) => name + '/LICENSE'),
  '@expo-google-fonts/manrope/LICENSE_FONT',
]
  .map((file) => file + '\n' + readFileSync(file === 'qrcode-generator/LICENSE' ? 'assets/qrcode-generator-LICENSE' : 'node_modules/' + file, 'utf8'))
  .join('\n\n');
const icon = readFileSync('assets/icon.svg').toString('base64');
const html = read('/index.html')
  .replace('<html lang="en">', '<html lang="de">')
  .replace(/<link rel="icon"[^>]+>/g, '')
  .replace('<head>', `<head><link rel="icon" href="data:image/svg+xml;base64,${icon}">`)
  .replace('</head>', () => '<!--\n' + licenses.replaceAll('--', '- -') + '\n-->\n</head>')
  .replace(/<link rel="preload"[^>]+>/g, '')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, src) => '<style>' + read(src) + '</style>')
  .replace(/<script src="([^"]+)" defer><\/script>/g, (_, src) => {
    const js = read(src).replace(/"(\/assets\/[^"]+?\.(png|svg|ttf|jpg|wasm))"/g, (_, file, ext) =>
      JSON.stringify('data:' + types[ext] + ';base64,' + readFileSync('dist' + file).toString('base64')),
    );
    assert(!js.includes('"/assets/assets/'), 'A local image is missing');
    return '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>';
  });
assert(html.includes('data:image/png;base64,') && html.includes('data:font/ttf;base64,'));
assert(html.includes('data:application/wasm;base64,'), 'Offline barcode reader is missing');
assert(
  !/<(?:script src|link rel="(?:preload|stylesheet)")/.test(html),
  'The demo must load without other files',
);
writeFileSync('dist/Yummy-Rater.html', html);
