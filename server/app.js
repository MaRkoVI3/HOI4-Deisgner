// HTTP app: JSON API under /api and the static front end. No dependencies —
// only Node's standard library — so it runs the same on a Raspberry Pi.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { openDb } from './db.js';
import * as auth from './auth.js';

const KINDS = new Set(['division', 'tank', 'plane', 'ship']);
const MAX_BODY = 256 * 1024;
const MAX_DESIGN_JSON = 64 * 1024;
const MAX_DESIGNS_PER_USER = 500;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};
// Text types worth compressing (the generated game data is ~1 MB of JS).
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.webmanifest']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createApp({ dataDir = './data', publicDir, env = process.env, log = console } = {}) {
  const db = openDb(dataDir);
  const trustProxy = env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true';
  const allowSignups = env.ALLOW_SIGNUPS !== 'false';
  const authLimit = auth.rateLimiter({ windowMs: 10 * 60 * 1000, max: 20 });
  const shareLimit = auth.rateLimiter({ windowMs: 10 * 60 * 1000, max: 60 });

  const purge = setInterval(() => db.purgeSessions.run(Date.now()), 3600 * 1000);
  purge.unref();

  const clientIp = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress || '?';
  const isHttps = (req) => env.COOKIE_SECURE === 'true' || (trustProxy && req.headers['x-forwarded-proto'] === 'https') || Boolean(req.socket.encrypted);

  function cookies(req) {
    const out = {};
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }

  function cookie(req, name, value, maxAgeSec) {
    const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
    if (isHttps(req)) parts.push('Secure');
    return parts.join('; ');
  }

  function send(res, status, body, headers = {}) {
    const data = body === undefined ? '' : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers });
    res.end(data);
  }

  async function readJson(req) {
    const type = req.headers['content-type'] ?? '';
    if (!type.startsWith('application/json')) throw new HttpError(415, 'Expected JSON');
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw new HttpError(413, 'Request too large');
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      throw new HttpError(400, 'Invalid JSON');
    }
  }

  function checkOrigin(req) {
    // Browsers send Origin on cross-site requests; reject ones from other sites.
    const origin = req.headers.origin;
    if (!origin) return;
    const host = req.headers['x-forwarded-host'] && trustProxy ? req.headers['x-forwarded-host'] : req.headers.host;
    let ok = false;
    try { ok = new URL(origin).host === host; } catch { ok = false; }
    if (!ok && env.PUBLIC_URL) {
      try { ok = new URL(origin).host === new URL(env.PUBLIC_URL).host; } catch { /* ignore */ }
    }
    if (!ok) throw new HttpError(403, 'Cross-site request blocked');
  }

  const currentUser = (req) => auth.sessionUser(db, cookies(req).gs_session);
  const requireUser = (req) => {
    const u = currentUser(req);
    if (!u) throw new HttpError(401, 'Sign in first');
    return u;
  };

  function cleanDesign(body) {
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!name) throw new HttpError(400, 'Give the design a name');
    if (body.data === undefined || body.data === null || typeof body.data !== 'object') throw new HttpError(400, 'Missing design data');
    const data = JSON.stringify(body.data);
    if (data.length > MAX_DESIGN_JSON) throw new HttpError(413, 'Design is too large');
    return { name, data };
  }

  const designOut = (row) => ({ id: row.id, kind: row.kind, name: row.name, data: JSON.parse(row.data), updatedAt: row.updated_at });

  function login(req, res, user, status = 200) {
    const { token } = auth.createSession(db, user.id);
    send(res, status, { user: auth.publicUser(user) }, { 'Set-Cookie': cookie(req, 'gs_session', token, auth.SESSION_DAYS * 86400) });
  }

  // ------------------------------------------------------------- API routes
  async function api(req, res, url) {
    const path = url.pathname.replace(/\/+$/, '');
    const method = req.method;
    if (method !== 'GET' && method !== 'HEAD') checkOrigin(req);

    if (path === '/api/health') return send(res, 200, { ok: true });
    if (path === '/api/config' && method === 'GET') return send(res, 200, { google: auth.googleEnabled(env), signups: allowSignups });

    // ---- auth
    if (path === '/api/auth/me' && method === 'GET') return send(res, 200, { user: auth.publicUser(currentUser(req)) });

    if (path === '/api/auth/register' && method === 'POST') {
      if (!allowSignups) throw new HttpError(403, 'New accounts are switched off on this server');
      if (!authLimit(clientIp(req))) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
      const body = await readJson(req);
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const name = String(body.name ?? '').trim().slice(0, 60) || null;
      if (!auth.validEmail(email)) throw new HttpError(400, 'Enter a valid email address');
      if (password.length < 8) throw new HttpError(400, 'Use a password of at least 8 characters');
      if (password.length > 200) throw new HttpError(400, 'That password is too long');
      if (db.userByEmail.get(email)) throw new HttpError(409, 'An account with that email already exists');
      const hash = await auth.hashPassword(password);
      const info = db.insertUser.run(email, name, hash, null);
      return login(req, res, db.userById.get(Number(info.lastInsertRowid)), 201);
    }

    if (path === '/api/auth/login' && method === 'POST') {
      if (!authLimit(clientIp(req))) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
      const body = await readJson(req);
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const user = auth.validEmail(email) ? db.userByEmail.get(email) : null;
      const ok = user?.password_hash ? await auth.verifyPassword(password, user.password_hash) : await auth.dummyVerify(password);
      if (!ok) throw new HttpError(401, user && !user.password_hash ? 'This account uses Google sign-in' : 'Wrong email or password');
      return login(req, res, user);
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const token = cookies(req).gs_session;
      if (token) db.deleteSession.run(auth.hashToken(token));
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, 'gs_session', '', 0) });
    }

    if (path === '/api/auth/google' && method === 'GET') {
      if (!auth.googleEnabled(env)) throw new HttpError(404, 'Google sign-in is not set up on this server');
      const state = auth.newToken();
      res.writeHead(302, { Location: auth.googleAuthUrl(env, state), 'Set-Cookie': cookie(req, 'gs_oauth', state, 600), ...SECURITY_HEADERS });
      return res.end();
    }

    if (path === '/api/auth/google/callback' && method === 'GET') {
      const fail = (reason) => {
        res.writeHead(302, { Location: `/auth?signin=error&reason=${encodeURIComponent(reason)}`, 'Set-Cookie': cookie(req, 'gs_oauth', '', 0) });
        res.end();
      };
      if (!auth.googleEnabled(env)) return fail('Google sign-in is not set up');
      const state = url.searchParams.get('state');
      const code = url.searchParams.get('code');
      if (!state || !code || state !== cookies(req).gs_oauth) return fail('Sign-in expired. Please try again.');
      let profile;
      try { profile = await auth.googleProfile(env, code); } catch (e) { log.warn?.('google sign-in failed', e.message); return fail('Google sign-in failed'); }
      if (!profile?.sub || !profile.email || profile.email_verified === false) return fail('Your Google email is not verified');
      let user = db.userByGoogle.get(profile.sub);
      if (!user) {
        const existing = db.userByEmail.get(profile.email.toLowerCase());
        if (existing) {
          db.linkGoogle.run(profile.sub, profile.name ?? null, existing.id);
          user = db.userById.get(existing.id);
        } else {
          if (!allowSignups) return fail('New accounts are switched off on this server');
          const info = db.insertUser.run(profile.email.toLowerCase(), profile.name ?? null, null, profile.sub);
          user = db.userById.get(Number(info.lastInsertRowid));
        }
      }
      const { token } = auth.createSession(db, user.id);
      res.writeHead(302, {
        Location: '/?signin=google',
        'Set-Cookie': [cookie(req, 'gs_session', token, auth.SESSION_DAYS * 86400), cookie(req, 'gs_oauth', '', 0)],
      });
      return res.end();
    }

    // ---- designs
    if (path === '/api/designs' && method === 'GET') {
      const u = requireUser(req);
      return send(res, 200, { designs: db.listDesigns.all(u.id).map(designOut) });
    }
    if (path === '/api/designs' && method === 'POST') {
      const u = requireUser(req);
      const body = await readJson(req);
      if (!KINDS.has(body.kind)) throw new HttpError(400, 'Unknown design kind');
      const { name, data } = cleanDesign(body);
      if (db.countDesigns.get(u.id).n >= MAX_DESIGNS_PER_USER) throw new HttpError(409, `You can keep up to ${MAX_DESIGNS_PER_USER} designs`);
      const id = auth.newId(9);
      db.insertDesign.run(id, u.id, body.kind, name, data);
      return send(res, 201, { design: designOut(db.getDesign.get(id, u.id)) });
    }
    const designMatch = path.match(/^\/api\/designs\/([\w-]{6,40})$/);
    if (designMatch) {
      const u = requireUser(req);
      const id = designMatch[1];
      if (method === 'PUT') {
        const { name, data } = cleanDesign(await readJson(req));
        const r = db.updateDesign.run(name, data, id, u.id);
        if (!r.changes) throw new HttpError(404, 'Design not found');
        return send(res, 200, { design: designOut(db.getDesign.get(id, u.id)) });
      }
      if (method === 'DELETE') {
        const r = db.deleteDesign.run(id, u.id);
        if (!r.changes) throw new HttpError(404, 'Design not found');
        return send(res, 200, { ok: true });
      }
    }

    // ---- doctrine
    if (path === '/api/doctrine') {
      const u = requireUser(req);
      if (method === 'GET') {
        const row = db.getDoctrine.get(u.id);
        return send(res, 200, { doctrine: row ? JSON.parse(row.data) : null });
      }
      if (method === 'PUT') {
        const body = await readJson(req);
        if (!body.doctrine || typeof body.doctrine !== 'object') throw new HttpError(400, 'Missing doctrine');
        const data = JSON.stringify(body.doctrine);
        if (data.length > 16 * 1024) throw new HttpError(413, 'Doctrine data too large');
        db.putDoctrine.run(u.id, data);
        return send(res, 200, { ok: true });
      }
    }

    // ---- share links
    if (path === '/api/share' && method === 'POST') {
      if (!shareLimit(clientIp(req))) throw new HttpError(429, 'Too many share links. Try again later.');
      const body = await readJson(req);
      if (!KINDS.has(body.kind)) throw new HttpError(400, 'Unknown design kind');
      if (!body.data || typeof body.data !== 'object') throw new HttpError(400, 'Missing design data');
      const data = JSON.stringify(body.data);
      if (data.length > MAX_DESIGN_JSON) throw new HttpError(413, 'Design is too large');
      // Identical designs get the same link.
      const id = createHash('sha256').update(`${body.kind}:${data}`).digest('base64url').slice(0, 10);
      if (!db.getShare.get(id)) db.insertShare.run(id, body.kind, data, currentUser(req)?.id ?? null);
      return send(res, 201, { id });
    }
    const shareMatch = path.match(/^\/api\/share\/([\w-]{4,40})$/);
    if (shareMatch && method === 'GET') {
      const row = db.getShare.get(shareMatch[1]);
      if (!row) throw new HttpError(404, 'That share link does not exist');
      return send(res, 200, { kind: row.kind, data: JSON.parse(row.data) });
    }

    throw new HttpError(404, 'Not found');
  }

  // ----------------------------------------------------------- static files
  const cache = new Map();
  async function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel.includes('\0')) throw new HttpError(400, 'Bad path');
    let file = normalize(join(publicDir, rel));
    if (!file.startsWith(publicDir + sep) && file !== publicDir) throw new HttpError(403, 'Forbidden');
    let info = await stat(file).catch(() => null);
    if (info?.isDirectory()) { file = join(file, 'index.html'); info = await stat(file).catch(() => null); }
    if (!info) {
      // Unknown path without an extension: it is a front-end route.
      if (extname(rel)) throw new HttpError(404, 'Not found');
      file = join(publicDir, 'index.html');
      info = await stat(file);
    }
    const key = `${file}:${info.mtimeMs}`;
    let entry = cache.get(key);
    if (!entry) {
      const body = await readFile(file);
      const gz = COMPRESSIBLE.has(extname(file)) && body.length > 1024 ? gzipSync(body, { level: 9 }) : null;
      entry = { body, gz: gz && gz.length < body.length ? gz : null, etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 16)}"` };
      cache.set(key, entry);
    }
    const ext = extname(file);
    const headers = {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      // Code revalidates every time (cheap with the ETag) so a deploy never mixes old and new modules.
      // Fonts never change in place, so they can be cached for a month.
      'Cache-Control': ['.html', '.js', '.mjs', '.css', '.json'].includes(ext) ? 'no-cache'
        : ext === '.woff2' ? 'public, max-age=2592000' : 'public, max-age=300, must-revalidate',
      ETag: entry.etag,
      Vary: 'Accept-Encoding',
      ...SECURITY_HEADERS,
    };
    if (req.headers['if-none-match'] === entry.etag) {
      res.writeHead(304, headers);
      return res.end();
    }
    const gzip = entry.gz && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gzip ? entry.gz : entry.body;
    res.writeHead(200, { ...headers, ...(gzip ? { 'Content-Encoding': 'gzip' } : {}), 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      return await serveStatic(req, res, url);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log.error?.(err);
      if (!res.headersSent) send(res, status, { error: status === 500 ? 'Server error' : err.message });
      else res.end();
    }
  });
  server.on('close', () => { clearInterval(purge); db.close(); });
  return { server, db };
}
