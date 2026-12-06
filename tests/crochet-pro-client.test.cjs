const test = require('node:test');
const assert = require('node:assert/strict');
const { createCrochetProClient } = require('../crochet-pro-client.cjs');

test('fails closed when Crochet Pro service credentials are missing', async () => {
  const client = createCrochetProClient({});
  await assert.rejects(() => client.proposeDesign({ description: 'Un oso' }), error => error.code === 'CROCHET_PRO_NOT_CONFIGURED');
});

test('rejects insecure remote engine URLs and embedded credentials', async () => {
  await assert.rejects(() => createCrochetProClient({ baseUrl: 'http://engine.example', accessToken: 'secret' }).proposeDesign({ description: 'Un oso' }), /HTTPS/);
  await assert.rejects(() => createCrochetProClient({ baseUrl: 'https://user:pass@engine.example', accessToken: 'secret' }).proposeDesign({ description: 'Un oso' }), /credentials/);
});

test('calls the engine with a private bearer token and the exact design contract', async () => {
  const originalFetch = global.fetch;
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ pattern: { name: 'Oso' }, validation: { valid: true } }) };
  };
  try {
    const client = createCrochetProClient({
      baseUrl: 'https://crochet.example/',
      accessToken: 'private-token',
      timeoutMs: 15000
    });
    const result = await client.proposeDesign({
      description: 'Un oso de 18 cm',
      constraints: { level: 'intermediate' }
    });
    assert.equal(request.url, 'https://crochet.example/v1/ai/design/propose');
    assert.equal(request.options.headers.Authorization, 'Bearer private-token');
    assert.deepEqual(JSON.parse(request.options.body), {
      description: 'Un oso de 18 cm',
      constraints: { level: 'intermediate' }
    });
    assert.equal(result.pattern.name, 'Oso');
  } finally {
    global.fetch = originalFetch;
  }
});

test('maps engine HTTP errors without hiding the status', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 422, json: async () => ({ detail: 'Diseño inválido' }) });
  try {
    const client = createCrochetProClient({ baseUrl: 'https://crochet.example', accessToken: 'private-token' });
    await assert.rejects(() => client.proposeDesign({ description: 'Un diseño válido' }), error => error.status === 422);
  } finally {
    global.fetch = originalFetch;
  }
});
