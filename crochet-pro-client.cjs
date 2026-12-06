'use strict';

function createCrochetProClient(options = {}) {
  const baseUrl = String(options.baseUrl || '').trim().replace(/\\/+$/, '');
  const accessToken = String(options.accessToken || '').trim();
  const timeoutMs = Math.max(10000, Math.min(120000, Number(options.timeoutMs) || 90000));

  function endpoint() {
    if (!baseUrl || !accessToken) {
      const error = new Error('Crochet Pro Universal is not configured.');
      error.code = 'CROCHET_PRO_NOT_CONFIGURED';
      throw error;
    }
    let parsed;
    try { parsed = new URL(baseUrl); }
    catch (_) { throw new Error('CROCHET_PRO_API_URL is invalid.'); }
    if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
      throw new Error('Crochet Pro Universal must use HTTPS outside localhost.');
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('CROCHET_PRO_API_URL must not contain credentials, query parameters or fragments.');
    }
    return parsed.origin + parsed.pathname.replace(/\\/+$/, '');
  }

  async function proposeDesign(input) {
    const root = endpoint();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(root + '/v1/ai/design/propose', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + accessToken
        },
        body: JSON.stringify({
          description: String(input.description || '').slice(0, 4000),
          constraints: input.constraints && typeof input.constraints === 'object' && !Array.isArray(input.constraints)
            ? input.constraints : {}
        }),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data?.detail?.message || data?.detail || 'Crochet Pro Universal request failed.');
        error.status = response.status;
        throw error;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  return { proposeDesign };
}

module.exports = { createCrochetProClient };
