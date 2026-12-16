// Make a consistent copy of the database while the server is running.
//   node scripts/backup.mjs                -> backups/general-staff-YYYY-MM-DD-HHMM.db
//   docker compose exec general-staff node scripts/backup.mjs
// Keeps the 14 newest backups.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(root, process.env.DATA_DIR ?? 'data');
const src = join(dataDir, 'general-staff.db');
if (!existsSync(src)) {
  console.error(`No database at ${src}`);
  process.exit(1);
}
const outDir = resolve(process.env.BACKUP_DIR ?? join(dataDir, 'backups'));
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
const out = join(outDir, `general-staff-${stamp}.db`);

const db = new DatabaseSync(src);
db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
db.close();
console.log(`Backup written to ${out}`);

const old = readdirSync(outDir).filter((f) => /^general-staff-.*\.db$/.test(f)).sort().reverse().slice(14);
for (const f of old) rmSync(join(outDir, f));
