// Entry point: `node server/index.js` (or `npm start`).

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createApp } from './app.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader (KEY=value lines). Real environment variables win.
const envFile = resolve(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';
const dataDir = resolve(root, process.env.DATA_DIR ?? 'data');
const publicDir = resolve(root, 'public');

const { server } = createApp({ dataDir, publicDir, env: process.env });
server.listen(port, host, () => {
  console.log(`General Staff running on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  console.log(`Data: ${dataDir}`);
  if (process.env.GOOGLE_CLIENT_ID) console.log(`Google sign-in: ${process.env.PUBLIC_URL ? 'on' : 'off (set PUBLIC_URL)'}`);
});

const stop = (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
