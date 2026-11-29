const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

test('biblioteca amigurumi incluye referencias, originales y hojas manuscritas con estados explícitos', () => {
  const encoded = fs.readFileSync(path.join(__dirname, '../public/biblioteca-amigurumi.json.gz.b64'), 'utf8').trim();
  const data = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8'));
  assert.equal(data.references.length, 50);
  assert.equal(data.originalPatterns.length, 3);
  assert.equal(data.notebookBatch.pages.length, 10);
  assert.ok(data.references.every(item => item.kind === 'reference' && item.url));
  assert.ok(data.originalPatterns.every(item => item.kind === 'original' && item.text.length > 100 && item.status === 'pendiente_validacion'));
  assert.ok(data.notebookBatch.pages.every(item => item.status === 'pendiente_transcripcion'));
});

test('segundo lote del cuaderno agrega diez hojas sin declarar patrones verificados', () => {
  const extra = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/cuaderno-patrones-adicionales.json'), 'utf8'));
  assert.equal(extra.pages.length, 10);
  assert.ok(extra.pages.every(page => page.id && page.title && page.sourcePage && page.note));
  assert.ok(extra.pages.every(page => ['transcripcion_parcial', 'pendiente_identificacion'].includes(page.status)));
});
