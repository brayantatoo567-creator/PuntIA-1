'use strict';

const fs = require('node:fs');
const path = require('node:path');

function createMemoryStore(options = {}) {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  if (databaseUrl && !options.forceFile) return postgresStore(databaseUrl);
  const file = options.file || path.join(process.env.PUNTIA_DATA_DIR || path.join(__dirname, 'data'), 'puntia-memory.json');
  return fileStore(file);
}

function postgresStore(connectionString) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: true }, max: 5 });

  return {
    kind: 'postgres',
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS puntia_memory_sessions (
        session_id TEXT PRIMARY KEY,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS puntia_memory (
        id BIGSERIAL PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES puntia_memory_sessions(session_id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'note',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await pool.query('CREATE INDEX IF NOT EXISTS puntia_memory_session_created_idx ON puntia_memory(session_id, created_at DESC, id DESC)');
    },
    async getRecent(sessionId, limit = 50) {
      const result = await pool.query(
        'SELECT content, category, created_at FROM (SELECT id, content, category, created_at FROM puntia_memory WHERE session_id=$1 ORDER BY created_at DESC, id DESC LIMIT $2) recent ORDER BY created_at ASC, id ASC',
        [sessionId, Math.max(1, Math.min(200, Number(limit) || 50))]
      );
      return result.rows.map(row => ({ content: row.content, category: row.category, createdAt: new Date(row.created_at).toISOString() }));
    },
    async append(sessionId, entries, maxItems = 200) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          'INSERT INTO puntia_memory_sessions(session_id) VALUES($1) ON CONFLICT(session_id) DO UPDATE SET updated_at=now()',
          [sessionId]
        );
        for (const entry of entries) {
          await client.query(
            'INSERT INTO puntia_memory(session_id, content, category, created_at) VALUES($1,$2,$3,COALESCE($4::timestamptz,now()))',
            [sessionId, String(entry.content).slice(0, 2000), String(entry.category || 'note').slice(0, 40), entry.createdAt || null]
          );
        }
        await client.query(
          'DELETE FROM puntia_memory WHERE session_id=$1 AND id NOT IN (SELECT id FROM puntia_memory WHERE session_id=$1 ORDER BY created_at DESC, id DESC LIMIT $2)',
          [sessionId, Math.max(1, Math.min(200, Number(maxItems) || 200))]
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    async deleteSession(sessionId) {
      await pool.query('DELETE FROM puntia_memory_sessions WHERE session_id=$1', [sessionId]);
    },
    async healthCheck() {
      await pool.query('SELECT 1');
      return { ok: true, message: 'PostgreSQL responde correctamente' };
    }
  };
}

function fileStore(file) {
  function readAll() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
  }
  function writeAll(data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(temp, file);
  }
  return {
    kind: 'file',
    async init() { fs.mkdirSync(path.dirname(file), { recursive: true }); },
    async getRecent(sessionId, limit = 50) {
      return (readAll()[sessionId] || []).slice(-Math.max(1, Math.min(200, Number(limit) || 50)));
    },
    async append(sessionId, entries, maxItems = 200) {
      const data = readAll();
      data[sessionId] = [...(data[sessionId] || []), ...entries].slice(-Math.max(1, Math.min(200, Number(maxItems) || 200)));
      writeAll(data);
    },
    async deleteSession(sessionId) {
      const data = readAll();
      delete data[sessionId];
      writeAll(data);
    },
    async healthCheck() {
      const probe = file + '.health-' + process.pid;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(probe, 'ok', { flag: 'wx', mode: 0o600 });
      const ok = fs.readFileSync(probe, 'utf8') === 'ok';
      fs.unlinkSync(probe);
      if (!ok) throw new Error('La comprobación de memoria no coincidió');
      return { ok: true, message: 'Lectura y escritura local verificadas' };
    }
  };
}

module.exports = { createMemoryStore };
