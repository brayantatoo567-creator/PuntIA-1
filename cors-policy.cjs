'use strict';

function createCorsOptions(allowedOrigins) {
  return (req, callback) => {
    const origin = req.get('Origin');
    let sameOrigin = false;

    if (origin) {
      try {
        const parsed = new URL(origin);
        const expectedOrigin = `${req.protocol}://${req.get('host')}`;
        sameOrigin = parsed.origin === new URL(expectedOrigin).origin;
      } catch {
        sameOrigin = false;
      }
    }

    const allowed = !origin || sameOrigin || allowedOrigins.has(origin);
    callback(null, {
      origin: allowed ? (origin || true) : false,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
    });
  };
}

module.exports = { createCorsOptions };
