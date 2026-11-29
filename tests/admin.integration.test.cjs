'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createAdminIntegration } = require('../admin/integration');

test('panel admin: autenticación, cifrado, límites y registro', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'puntia-admin-'));
  process.env.ADMIN_PASSWORD = 'PuntIA-Test-Password-2026';
  process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.PUNTIA_DATA_DIR = dir;
  delete process.env.DATABASE_URL;
  const app = express();
  app.use(express.json());
  const admin = createAdminIntegration(express, path.resolve(__dirname, '..'));
  app.use(admin.router);
  await admin.init();
  const server = await new Promise(resolve => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    let response = await fetch(base + '/api/admin/status');
    assert.equal(response.status, 401, 'el estado debe requerir sesión');

    response = await fetch(base + '/api/admin/login', {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({password: process.env.ADMIN_PASSWORD})
    });
    assert.equal(response.status, 200);
    const cookie = String(response.headers.get('set-cookie') || '').split(';')[0];
    assert.match(cookie, /^puntia_admin=/);

    const headers = {'content-type':'application/json','cookie':cookie,'x-requested-with':'puntia-admin'};
    const apiKey = 'sk-test_' + 'a'.repeat(32);
    response = await fetch(base + '/api/admin/key', {method:'PUT',headers,body:JSON.stringify({key:apiKey})});
    assert.equal(response.status, 200);
    const encrypted = await admin.store.get('openai_key_enc');
    assert.ok(encrypted && !encrypted.includes(apiKey), 'la clave no debe guardarse en texto plano');
    assert.equal(await admin.getApiKey(), apiKey);

    response = await fetch(base + '/api/admin/limits', {method:'PUT',headers,body:JSON.stringify({daily:2,perUser:1})});
    assert.equal(response.status, 200);
    assert.equal((await admin.checkLimit('test-user')).allowed, true);
    const firstReservation = await admin.reservePattern('test-user');
    assert.equal(firstReservation.allowed, true, 'debe reservar el primer patrón');
    await admin.finishPattern(firstReservation.id, true);
    assert.equal((await admin.checkLimit('test-user')).allowed, false, 'debe respetar el límite por sesión');
    const secondReservation = await admin.reservePattern('another-session');
    assert.equal(secondReservation.allowed, true, 'otra sesión puede consumir el segundo cupo global');
    await admin.finishPattern(secondReservation.id, true);
    const thirdReservation = await admin.reservePattern('third-session');
    assert.equal(thirdReservation.allowed, false, 'el límite global debe bloquear el tercer patrón');
    const failedReservation = await admin.reservePattern('failed-session');
    assert.equal(failedReservation.allowed, false, 'no debe permitir exceder el límite global');

    response = await fetch(base + '/api/admin/status', {headers:{cookie}});
    assert.equal(response.status, 200);
    const status = await response.json();
    assert.equal(status.hasKey, true);
    assert.equal(status.last4, apiKey.slice(-4));
    assert.equal(status.today, 2);
    assert.equal(Object.prototype.hasOwnProperty.call(status, 'key'), false, 'el estado nunca debe devolver la clave');

    response = await fetch(base + '/api/admin/key', {method:'DELETE',headers});
    assert.equal(response.status, 200);
    assert.equal(await admin.getApiKey(), null);

    response = await fetch(base + '/api/admin/limits', {method:'PUT',headers,body:JSON.stringify({daily:3,perUser:1})});
    assert.equal(response.status, 200);
    const abandoned = await admin.reservePattern('abandoned-session');
    assert.equal(abandoned.allowed, true);
    const realNow = Date.now;
    let recovered;
    try {
      Date.now = () => realNow() + 180001;
      recovered = await admin.reservePattern('recovered-session');
    } finally {
      Date.now = realNow;
    }
    assert.equal(recovered.allowed, true, 'una reserva abandonada debe liberar el cupo después de tres minutos');
    await admin.finishPattern(recovered.id, true);
    const persisted = JSON.parse(await fs.readFile(path.join(dir, 'admin-store.json'), 'utf8'));
    const expired = persisted.usage.find(row => row.id === abandoned.id);
    assert.equal(expired.ok, false);
    assert.equal(expired.err, 'reservation_expired');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, {recursive:true,force:true});
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ENCRYPTION_KEY;
    delete process.env.PUNTIA_DATA_DIR;
  }
});
