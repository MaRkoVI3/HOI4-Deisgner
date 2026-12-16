// SQLite storage using Node's built-in node:sqlite (Node 22.5+). One file on disk:
// back it up by copying data/general-staff.db (see docs/RASPBERRY-PI.md).

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS designs (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS designs_user ON designs(user_id, updated_at);
CREATE TABLE IF NOT EXISTS doctrine (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  data TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export function openDb(dataDir) {
  let file = ':memory:';
  if (dataDir !== ':memory:') {
    mkdirSync(dataDir, { recursive: true });
    file = join(dataDir, 'general-staff.db');
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);

  const q = (sql) => db.prepare(sql);
  const stmts = {
    userByEmail: q('SELECT * FROM users WHERE email = ?'),
    userById: q('SELECT * FROM users WHERE id = ?'),
    userByGoogle: q('SELECT * FROM users WHERE google_sub = ?'),
    insertUser: q('INSERT INTO users (email, name, password_hash, google_sub) VALUES (?, ?, ?, ?)'),
    linkGoogle: q('UPDATE users SET google_sub = ?, name = COALESCE(name, ?) WHERE id = ?'),
    insertSession: q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'),
    deleteSession: q('DELETE FROM sessions WHERE token_hash = ?'),
    purgeSessions: q('DELETE FROM sessions WHERE expires_at <= ?'),
    listDesigns: q('SELECT id, kind, name, data, updated_at FROM designs WHERE user_id = ? ORDER BY updated_at DESC'),
    countDesigns: q('SELECT COUNT(*) AS n FROM designs WHERE user_id = ?'),
    getDesign: q('SELECT id, kind, name, data, updated_at FROM designs WHERE id = ? AND user_id = ?'),
    insertDesign: q("INSERT INTO designs (id, user_id, kind, name, data, updated_at) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))"),
    updateDesign: q("UPDATE designs SET name = ?, data = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ?"),
    deleteDesign: q('DELETE FROM designs WHERE id = ? AND user_id = ?'),
    getDoctrine: q('SELECT data FROM doctrine WHERE user_id = ?'),
    putDoctrine: q("INSERT INTO doctrine (user_id, data, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"),
    insertShare: q('INSERT INTO shares (id, kind, data, user_id) VALUES (?, ?, ?, ?)'),
    getShare: q('SELECT kind, data FROM shares WHERE id = ?'),
  };
  return { db, ...stmts, close: () => db.close() };
}
