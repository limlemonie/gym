import { ensureSchema, getDb } from './_lib/db.js';
import { handler } from './_lib/http.js';

/** GET /api/health – checks the passcode and that Neon is reachable. */
export default handler({
  GET: async (req, res) => {
    const db = getDb();
    await ensureSchema(db);
    const [row] = await db.query(`select count(*)::int as sessions from workout_sessions`);
    res.status(200).json({ ok: true, sessions: row.sessions });
  },
});
