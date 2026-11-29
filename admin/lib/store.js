'use strict';
const fs = require('fs');
const path = require('path');
function createStore(opts = {}) {
  const base = process.env.PUNTIA_DATA_DIR || path.join(__dirname, '..', 'data');
  if (process.env.DATABASE_URL && !opts.forceFile) return pgStore(process.env.DATABASE_URL);
  return fileStore(opts.file || path.join(base, 'admin-store.json'));
}
function fileStore(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let db = { settings: {}, usage: [] };
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) {}
  const save = () => fs.writeFileSync(file, JSON.stringify(db), { mode: 0o600 });
  return {
    kind: 'file', async init() {},
    async get(k) { return db.settings[k] ?? null; },
    async set(k, v) { db.settings[k] = String(v); save(); },
    async del(k) { delete db.settings[k]; save(); },
    async addUsage(u) { db.usage.push(u); if (db.usage.length > 5000) db.usage.splice(0, db.usage.length - 5000); save(); },
    async countUsage(since, user) { return db.usage.filter(u => u.ts >= since && (!user || u.user === user)).length; },
    async recentErrors(n) { return db.usage.filter(u => !u.ok).slice(-n).reverse(); }
  };
}
function pgStore(url) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, max: 5 });
  return {
    kind: 'postgres',
    async init() {
      await pool.query('CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      await pool.query('CREATE TABLE IF NOT EXISTS usage_log (id BIGSERIAL PRIMARY KEY, ts BIGINT NOT NULL, usr TEXT NOT NULL, ok BOOLEAN NOT NULL, err TEXT)');
      await pool.query('CREATE INDEX IF NOT EXISTS usage_ts ON usage_log (ts)');
    },
    async get(k) { const r = await pool.query('SELECT value FROM app_settings WHERE key=$1', [k]); return r.rows[0]?.value ?? null; },
    async set(k,v) { await pool.query('INSERT INTO app_settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value',[k,String(v)]); },
    async del(k) { await pool.query('DELETE FROM app_settings WHERE key=$1',[k]); },
    async addUsage(u) { await pool.query('INSERT INTO usage_log(ts,usr,ok,err) VALUES($1,$2,$3,$4)',[u.ts,u.user,u.ok,u.err||null]); },
    async countUsage(since,user) {
      const r = user ? await pool.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts>=$1 AND usr=$2',[since,user]) : await pool.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts>=$1',[since]);
      return r.rows[0].c;
    },
    async recentErrors(n) { const r=await pool.query('SELECT ts,usr AS "user",err FROM usage_log WHERE ok=false ORDER BY ts DESC LIMIT $1',[n]); return r.rows.map(x=>({ts:Number(x.ts),user:x.user,err:x.err})); }
  };
}
module.exports = { createStore };
