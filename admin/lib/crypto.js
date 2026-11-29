'use strict';
const crypto = require('crypto');
function loadKey(raw) {
  if (!raw) throw new Error('Falta ENCRYPTION_KEY');
  const buf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) throw new Error('ENCRYPTION_KEY debe ser de 32 bytes (64 caracteres hex).');
  return buf;
}
function encrypt(plain, key) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join(':');
}
function decrypt(payload, key) {
  const [v, iv, tag, ct] = String(payload).split(':');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Formato cifrado desconocido');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}
function redact(s) { return String(s).replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***'); }
module.exports = { loadKey, encrypt, decrypt, redact };
