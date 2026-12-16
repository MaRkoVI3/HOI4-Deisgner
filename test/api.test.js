import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createApp } from '../server/app.js';

let server;
let base;

before(async () => {
  ({ server } = createApp({ dataDir: ':memory:', publicDir: resolve('public'), env: {}, log: { error() {}, warn() {} } }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => server.close(r)));

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body, headers = {} } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const [pair] = c.split(';');
      if (pair.startsWith('gs_session=')) cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  };
}

test('serves the front end and falls back to index.html for app routes', async () => {
  const res = await fetch(`${base}/tanks`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /General Staff/);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  const js = await fetch(`${base}/js/app.js`);
  assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(`${base}/missing.js`)).status, 404);
  assert.equal((await fetch(`${base}/..%2fserver/app.js`)).status, 403);
});

test('register, save designs, doctrine, logout, login', async () => {
  const c = client();
  assert.equal((await c('/api/designs')).status, 401);
  assert.equal((await c('/api/auth/register', { method: 'POST', body: { email: 'bad', password: 'longenough' } })).status, 400);
  assert.equal((await c('/api/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'short' } })).status, 400);
  const reg = await c('/api/auth/register', { method: 'POST', body: { email: 'Marko@Example.com', password: 'panzer-1940', name: 'Marko' } });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.email, 'marko@example.com');
  assert.equal((await c('/api/auth/register', { method: 'POST', body: { email: 'marko@example.com', password: 'panzer-1940' } })).status, 409);

  const me = await c('/api/auth/me');
  assert.equal(me.body.user.name, 'Marko');

  const created = await c('/api/designs', { method: 'POST', body: { kind: 'tank', name: 'Tiger', data: { frame: 'heavy' } } });
  assert.equal(created.status, 201);
  const id = created.body.design.id;
  assert.equal((await c('/api/designs', { method: 'POST', body: { kind: 'boat', name: 'x', data: {} } })).status, 400);
  const updated = await c(`/api/designs/${id}`, { method: 'PUT', body: { name: 'Tiger II', data: { frame: 'heavy', year: 1944 } } });
  assert.equal(updated.body.design.name, 'Tiger II');
  const list = await c('/api/designs');
  assert.equal(list.body.designs.length, 1);
  assert.deepEqual(list.body.designs[0].data, { frame: 'heavy', year: 1944 });

  assert.equal((await c('/api/doctrine')).body.doctrine, null);
  await c('/api/doctrine', { method: 'PUT', body: { doctrine: { active: 'sf', research: {} } } });
  assert.equal((await c('/api/doctrine')).body.doctrine.active, 'sf');

  // Another user cannot touch it.
  const other = client();
  await other('/api/auth/register', { method: 'POST', body: { email: 'other@example.com', password: 'otherpass1' } });
  assert.equal((await other(`/api/designs/${id}`, { method: 'DELETE' })).status, 404);
  assert.equal((await other('/api/designs')).body.designs.length, 0);

  await c('/api/auth/logout', { method: 'POST' });
  assert.equal((await c('/api/auth/me')).body.user, null);
  assert.equal((await c('/api/auth/login', { method: 'POST', body: { email: 'marko@example.com', password: 'wrong-pass' } })).status, 401);
  const back = await c('/api/auth/login', { method: 'POST', body: { email: 'MARKO@example.com', password: 'panzer-1940' } });
  assert.equal(back.status, 200);
  assert.equal((await c(`/api/designs/${id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await c('/api/designs')).body.designs.length, 0);
});

test('share links round-trip and dedupe', async () => {
  const c = client();
  const a = await c('/api/share', { method: 'POST', body: { kind: 'division', data: { name: '7/2' } } });
  const b = await c('/api/share', { method: 'POST', body: { kind: 'division', data: { name: '7/2' } } });
  assert.equal(a.body.id, b.body.id);
  const got = await c(`/api/share/${a.body.id}`);
  assert.deepEqual(got.body, { kind: 'division', data: { name: '7/2' } });
  assert.equal((await c('/api/share/doesnotexist')).status, 404);
});

test('rejects cross-site and non-JSON writes', async () => {
  const c = client();
  const cross = await c('/api/share', { method: 'POST', body: { kind: 'tank', data: {} }, headers: { Origin: 'https://evil.example' } });
  assert.equal(cross.status, 403);
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=a&password=b' });
  assert.equal(res.status, 415);
});

test('google sign-in is off without config', async () => {
  const c = client();
  assert.equal((await c('/api/config')).body.google, false);
  assert.equal((await c('/api/auth/google')).status, 404);
});

test('gzips large text files when the client accepts it', async () => {
  const { request } = await import('node:http');
  const get = (headers) => new Promise((ok, fail) => {
    request(`${base}/js/data/hoi4/equipment.js`, { headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => ok({ res, size: Buffer.concat(chunks).length }));
    }).on('error', fail).end();
  });
  const plain = await get({});
  const gz = await get({ 'Accept-Encoding': 'gzip, deflate' });
  assert.equal(plain.res.headers['content-encoding'], undefined);
  assert.equal(gz.res.headers['content-encoding'], 'gzip');
  assert.equal(gz.res.headers.vary, 'Accept-Encoding');
  assert.ok(gz.size * 5 < plain.size, `gzip ${gz.size} vs plain ${plain.size}`);
});
