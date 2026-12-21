import { ensureSchema, getDb } from './_lib/db.js';
import { badRequest, handler } from './_lib/http.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_BATCH = 200;
const MAX_SETS = 20;

const toNum = (v, int) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 9999) return null;
  return int ? Math.round(n) : Math.round(n * 100) / 100;
};

const boolMap = (o) => {
  const out = {};
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) if (/^\d{1,2}$/.test(k)) out[k] = !!v;
  }
  return out;
};

/** Validates one session from the app and flattens its sets into rows. */
function parseSession(s) {
  if (!s || typeof s !== 'object') throw badRequest('Each session must be an object.');
  const { date, workoutId, updatedAt } = s;
  if (!DATE.test(date ?? '')) throw badRequest('Session date must be YYYY-MM-DD.');
  if (!SLUG.test(workoutId ?? '')) throw badRequest('Invalid workoutId.');
  if (!Number.isSafeInteger(updatedAt) || updatedAt <= 0) throw badRequest('updatedAt must be a timestamp in ms.');

  const rows = [];
  for (const [exerciseId, sets] of Object.entries(s.sets ?? {})) {
    if (!SLUG.test(exerciseId) || !Array.isArray(sets)) throw badRequest('Invalid sets.');
    sets.slice(0, MAX_SETS).forEach((set, i) => {
      if (!set) return;
      const row = {
        exercise_id: exerciseId,
        set_index: i,
        done: !!set.done,
        weight_kg: toNum(set.w, false),
        reps: toNum(set.r, true),
      };
      if (row.done || row.weight_kg != null || row.reps != null) rows.push(row);
    });
  }
  return {
    id: `${date}|${workoutId}`,
    date,
    workoutId,
    updatedAt,
    warmup: boolMap(s.warmup),
    cooldown: boolMap(s.cooldown),
    rows,
  };
}

async function wipedAt(db) {
  const [row] = await db.query(`select value from sync_meta where key = 'wiped_at'`);
  return row ? Number(row.value) : 0;
}

/** GET /api/sessions?since=<cursor> – everything changed since the cursor. */
async function pull(req, res) {
  const db = getDb();
  await ensureSchema(db);
  const since = Number.parseInt(req.query?.since ?? '0', 10) || 0;

  const sessions = await db.query(
    `select id, to_char(date, 'YYYY-MM-DD') as date, workout_id, warmup, cooldown,
            updated_at::text as updated_at, server_seq::text as server_seq
       from workout_sessions where server_seq > $1 order by server_seq limit 500`,
    [since],
  );
  const ids = sessions.map((s) => s.id);
  const sets = ids.length
    ? await db.query(
        `select session_id, exercise_id, set_index, done, weight_kg::float8 as weight_kg, reps
           from set_logs where session_id = any($1::text[]) order by session_id, exercise_id, set_index`,
        [ids],
      )
    : [];

  const byId = new Map(
    sessions.map((s) => [
      s.id,
      {
        date: s.date,
        workoutId: s.workout_id,
        warmup: s.warmup ?? {},
        cooldown: s.cooldown ?? {},
        updatedAt: Number(s.updated_at),
        sets: {},
      },
    ]),
  );
  for (const r of sets) {
    const list = (byId.get(r.session_id).sets[r.exercise_id] ??= []);
    for (let i = list.length; i < r.set_index; i++) list[i] = { done: false, w: '', r: '' };
    list[r.set_index] = {
      done: r.done,
      w: r.weight_kg == null ? '' : String(r.weight_kg),
      r: r.reps == null ? '' : String(r.reps),
    };
  }

  const cursor = sessions.length ? Number(sessions[sessions.length - 1].server_seq) : since;
  res.status(200).json({
    sessions: [...byId.values()],
    cursor,
    more: sessions.length === 500,
    wipedAt: await wipedAt(db),
  });
}

/** PUT /api/sessions {sessions:[...]} – newest copy of each session wins. */
async function push(req, res) {
  const list = req.body?.sessions;
  if (!Array.isArray(list)) throw badRequest('Body must be {"sessions": [...]}.');
  if (list.length > MAX_BATCH) throw badRequest(`Send at most ${MAX_BATCH} sessions at a time.`);
  const parsed = list.map(parseSession);

  const db = getDb();
  await ensureSchema(db);
  const wiped = await wipedAt(db);
  const fresh = parsed.filter((s) => s.updatedAt > wiped); // older copies were deleted with "delete all"

  const queries = [];
  for (const s of fresh) {
    const isCurrent = `exists (select 1 from workout_sessions where id = $1 and updated_at = $2)`;
    queries.push(
      [
        `insert into workout_sessions (id, date, workout_id, warmup, cooldown, updated_at, server_seq)
         values ($1, $2::date, $3, $4::jsonb, $5::jsonb, $6, nextval('sync_seq'))
         on conflict (id) do update set
           warmup = excluded.warmup, cooldown = excluded.cooldown,
           updated_at = excluded.updated_at, server_seq = excluded.server_seq
         where workout_sessions.updated_at < excluded.updated_at`,
        [s.id, s.date, s.workoutId, JSON.stringify(s.warmup), JSON.stringify(s.cooldown), s.updatedAt],
      ],
      [`delete from set_logs where session_id = $1 and ${isCurrent}`, [s.id, s.updatedAt]],
      [
        `insert into set_logs (session_id, exercise_id, set_index, done, weight_kg, reps)
         select $1, x.exercise_id, x.set_index, x.done, x.weight_kg, x.reps
           from jsonb_to_recordset($3::jsonb)
                as x(exercise_id text, set_index int, done boolean, weight_kg numeric, reps int)
          where ${isCurrent}`,
        [s.id, s.updatedAt, JSON.stringify(s.rows)],
      ],
    );
  }
  if (queries.length) await db.transaction(queries);

  res.status(200).json({ saved: fresh.length, skipped: parsed.length - fresh.length });
}

/** DELETE /api/sessions – removes every workout; other devices drop theirs on next sync. */
async function wipe(req, res) {
  const db = getDb();
  await ensureSchema(db);
  const now = Date.now();
  await db.transaction([
    [`delete from workout_sessions`],
    [
      `insert into sync_meta (key, value) values ('wiped_at', $1)
       on conflict (key) do update set value = excluded.value`,
      [now],
    ],
  ]);
  res.status(200).json({ wipedAt: now });
}

export default handler({ GET: pull, PUT: push, DELETE: wipe });
