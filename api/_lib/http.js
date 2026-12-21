import { createHash, timingSafeEqual } from 'node:crypto';

export function cors(res) {
  // Auth is a bearer passcode (no cookies), so any origin may call the API,
  // e.g. the copy of the app installed from GitHub Pages.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Cache-Control', 'no-store');
}

const digest = (s) => createHash('sha256').update(String(s)).digest();

/** Returns true when the request carries the right passcode; otherwise answers and returns false. */
export function authorize(req, res) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) {
    res.status(500).json({ error: 'APP_PASSCODE is not set on the server.' });
    return false;
  }
  const header = req.headers.authorization || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!given || !timingSafeEqual(digest(given), digest(expected))) {
    res.status(401).json({ error: 'Wrong passcode.' });
    return false;
  }
  return true;
}

/** Wraps a handler with CORS, preflight, auth and error handling. */
export function handler(routes) {
  return async (req, res) => {
    cors(res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const route = routes[req.method];
    if (!route) return res.status(405).json({ error: 'Method not allowed.' });
    if (!authorize(req, res)) return undefined;
    try {
      return await route(req, res);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error(err);
      return res.status(status).json({ error: status >= 500 && !err.status ? 'Server error.' : err.message });
    }
  };
}

export function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}
