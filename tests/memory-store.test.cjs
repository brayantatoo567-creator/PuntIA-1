'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createMemoryStore } = require('../memory-store.cjs');

test('memory store preserves recent entries, caps history, and deletes a session', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'puntia-memory-'));
  const store = createMemoryStore({ forceFile: true, file: path.join(dir, 'memory.json') });
  const session = '12345678-1234-4234-8234-123456789abc';
  try {
    await store.init();
    await store.append(session, [
      { content: 'Pregunta', category: 'conversation', createdAt: '2026-11-29T10:00:00.000Z' },
      { content: 'Respuesta', category: 'assistant_reply', createdAt: '2026-11-29T10:00:01.000Z' }
    ]);
    assert.deepEqual((await store.getRecent(session, 10)).map(x => x.content), ['Pregunta', 'Respuesta']);
    await store.append(session, Array.from({ length: 205 }, (_, i) => ({
      content: 'Entrada ' + i, category: 'note', createdAt: new Date(Date.UTC(2026, 10, 29, 11, 0, i)).toISOString()
    })));
    const recent = await store.getRecent(session, 200);
    assert.equal(recent.length, 200);
    assert.equal(recent.at(-1).content, 'Entrada 204');
    const health = await store.healthCheck();
    assert.equal(health.ok, true);
    await store.deleteSession(session);
    assert.deepEqual(await store.getRecent(session, 50), []);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
