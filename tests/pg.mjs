// In-memory Postgres (PGlite) behind the same adapter the API uses for Neon.
import { PGlite } from '@electric-sql/pglite';

export async function useTestDb() {
  const pg = new PGlite();
  globalThis.__WT_DB__ = {
    query: async (text, params = []) => (await pg.query(text, params)).rows,
    transaction: (queries) =>
      pg.transaction(async (tx) => {
        const out = [];
        for (const [text, params = []] of queries) out.push((await tx.query(text, params)).rows);
        return out;
      }),
  };
  return pg;
}

/** Minimal stand-in for Vercel's Node request/response helpers. */
export async function call(fn, { method = 'GET', query = {}, body, passcode = 'test-passcode' } = {}) {
  const req = { method, query, body, headers: passcode ? { authorization: `Bearer ${passcode}` } : {} };
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; },
  };
  await fn(req, res);
  return res;
}
