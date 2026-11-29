'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCorsOptions } = require('../cors-policy.cjs');

function resolveOptions(req, allowed) {
  return new Promise((resolve, reject) => {
    createCorsOptions(allowed)(req, (error, options) => error ? reject(error) : resolve(options));
  });
}

test('CORS permite el origen del mismo sitio para el panel administrativo', async () => {
  const options = await resolveOptions({
    protocol: 'https',
    get(name) { return name === 'Origin' ? 'https://puntia-web.onrender.com' : 'puntia-web.onrender.com'; }
  }, new Set());
  assert.equal(options.origin, 'https://puntia-web.onrender.com');
  assert.ok(options.methods.includes('POST'));
  assert.ok(options.allowedHeaders.includes('X-Requested-With'));
});

test('CORS mantiene permitidos los orígenes explícitos', async () => {
  const origin = 'https://app.example.com';
  const options = await resolveOptions({
    protocol: 'https',
    get(name) { return name === 'Origin' ? origin : 'puntia-web.onrender.com'; }
  }, new Set([origin]));
  assert.equal(options.origin, origin);
});

test('CORS no refleja orígenes externos no autorizados', async () => {
  const options = await resolveOptions({
    protocol: 'https',
    get(name) { return name === 'Origin' ? 'https://evil.example' : 'puntia-web.onrender.com'; }
  }, new Set());
  assert.equal(options.origin, false);
});
