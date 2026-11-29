'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { redact } = require('./crypto');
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
    async addUsage(u) { db.usage.push({ id: crypto.randomUUID(), ...u }); if (db.usage.length > 5000) db.usage.splice(0, db.usage.length - 5000); save(); },
    async reserveUsage(user, since, limits) {
      const now = Date.now();
      for (const row of db.usage) {
        if (row.ok && row.err === '__pending__' && row.ts < now - 180000) {
          row.ok = false;
          row.err = 'reservation_expired';
        }
      }
      const today = db.usage.filter(u => u.ts >= since && u.ok).length;
      const mine = db.usage.filter(u => u.ts >= since && u.ok && u.user === user).length;
      if (limits.daily > 0 && today >= limits.daily) return { allowed: false, message: 'Se alcanzó el límite diario de patrones. Vuelve mañana.' };
      if (limits.perUser > 0 && mine >= limits.perUser) return { allowed: false, message: 'Llegaste a tu límite diario de patrones. Vuelve mañana.' };
      const id = crypto.randomUUID();
      db.usage.push({ id, ts: Date.now(), user, ok: true, err: '__pending__' });
      if (db.usage.length > 5000) db.usage.splice(0, db.usage.length - 5000);
      save();
      return { allowed: true, id };
    },
    async finishUsage(id, ok, err) {
      const row = db.usage.find(u => u.id === id);
      if (row) { row.ok = Boolean(ok); row.err = err ? redact(err) : null; save(); }
    },
    async countUsage(since, user) { return db.usage.filter(u => u.ts >= since && u.ok && (!user || u.user === user)).length; },
    async recentErrors(n) { return db.usage.filter(u => !u.ok).slice(-n).reverse(); }
  };
}
function pgStore(url) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: true }, max: 5 });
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
    async reserveUsage(user, since, limits) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('puntia-pattern-quota'), hashtext($1))", [String(since)]);
        await client.query("UPDATE usage_log SET ok=false, err='reservation_expired' WHERE ts < $1 AND ok=true AND err='__pending__'", [Date.now() - 180000]);
        const all = await client.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts >= $1 AND ok=true', [since]);
        const mine = await client.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts >= $1 AND usr=$2 AND ok=true', [since, user]);
        if (limits.daily > 0 && all.rows[0].c >= limits.daily) {
          await client.query('ROLLBACK');
          return { allowed: false, message: 'Se alcanzó el límite diario de patrones. Vuelve mañana.' };
        }
        if (limits.perUser > 0 && mine.rows[0].c >= limits.perUser) {
          await client.query('ROLLBACK');
          return { allowed: false, message: 'Llegaste a tu límite diario de patrones. Vuelve mañana.' };
        }
        const inserted = await client.query("INSERT INTO usage_log(ts,usr,ok,err) VALUES($1,$2,true,'__pending__') RETURNING id", [Date.now(), user]);
        await client.query('COMMIT');
        return { allowed: true, id: String(inserted.rows[0].id) };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally { client.release(); }
    },
    async finishUsage(id, ok, err) {
      await pool.query('UPDATE usage_log SET ok=$2, err=$3 WHERE id=$1', [id, Boolean(ok), err ? redact(err) : null]);
    },
    async countUsage(since,user) {
      const r = user ? await pool.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts>=$1 AND usr=$2 AND ok=true',[since,user]) : await pool.query('SELECT COUNT(*)::int c FROM usage_log WHERE ts>=$1 AND ok=true',[since]);
      return r.rows[0].c;
    },
    async recentErrors(n) { const r=await pool.query('SELECT ts,usr AS "user",err FROM usage_log WHERE ok=false ORDER BY ts DESC LIMIT $1',[n]); return r.rows.map(x=>({ts:Number(x.ts),user:x.user,err:x.err})); }
  };
}
module.exports = { createStore };
