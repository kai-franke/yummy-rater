const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const http = require('node:http');
const ts = require('typescript');
const { Issuer } = require('openid-client');
const Module = require('node:module');

test('legacy GitHub OAuth callback validates authorization-server issuer before the token request', async () => {
  const file = require('node:path').resolve(__dirname, '../pages/api/auth/[...nextauth].ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(require('node:path').dirname(file));
  mod._compile(js, file);
  const github = mod.exports.authOptions.providers.find(p => p.id === 'github');
  assert.equal(github.options.issuer, 'https://github.com/login/oauth');
  let requests = 0;
  const server = http.createServer((req, res) => {
    requests++;
    assert.equal(req.method, 'POST');
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ access_token: 'synthetic-only', token_type: 'bearer' }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const callback = 'https://app.example.test/api/auth/callback/github';
    const build = issuer => new (new Issuer({ issuer, token_endpoint: 'http://127.0.0.1:' + server.address().port + '/token' })).Client({ client_id: 'fake-client', client_secret: 'fake-secret', redirect_uris:[callback] });
    const params = { code:'synthetic-code', state:'synthetic-state', iss: github.options.issuer };
    await assert.rejects(build(undefined).oauthCallback(callback,params,{state:'synthetic-state'}), /issuer must be configured/);
    await assert.rejects(build(github.options.issuer).oauthCallback(callback,{...params,iss:'https://other.invalid'},{state:'synthetic-state'}), /iss mismatch/);
    await assert.rejects(build(github.options.issuer).oauthCallback(callback,params,{state:'different-state'}), /state mismatch/);
    assert.equal(requests,0);
    const token = await build(github.options.issuer).oauthCallback(callback, params,{state:'synthetic-state'});
    assert.equal(token.access_token,'synthetic-only');
    assert.equal(requests, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
