import { ensureSchema, getDb } from './_lib/db.js';
import { badRequest, handler } from './_lib/http.js';

const MAX_BYTES = 200_000;

/** GET /api/program – the saved plan, or {program:null, updatedAt:0} if never edited. */
async function read(req, res) {
  const db = getDb();
  await ensureSchema(db);
  const [row] = await db.query(`select data, updated_at::text as updated_at from app_program where id = 1`);
  res.status(200).json(row ? { program: row.data, updatedAt: Number(row.updated_at) } : { program: null, updatedAt: 0 });
}

/** PUT /api/program {program, updatedAt} – kept only if newer than the saved one. */
async function write(req, res) {
  const { program, updatedAt } = req.body ?? {};
  if (!program || typeof program !== 'object' || Array.isArray(program)) throw badRequest('program must be an object.');
  if (typeof program.workouts !== 'object' || typeof program.schedule !== 'object') {
    throw badRequest('program needs workouts and schedule.');
  }
  if (!Number.isSafeInteger(updatedAt) || updatedAt <= 0) throw badRequest('updatedAt must be a timestamp in ms.');
  const json = JSON.stringify(program);
  if (json.length > MAX_BYTES) throw badRequest('Program is too large.');

  const db = getDb();
  await ensureSchema(db);
  const [row] = await db.query(
    `insert into app_program (id, data, updated_at) values (1, $1::jsonb, $2)
     on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at
       where app_program.updated_at < excluded.updated_at
     returning updated_at::text as updated_at`,
    [json, updatedAt],
  );
  res.status(200).json({ saved: !!row });
}

export default handler({ GET: read, PUT: write });
