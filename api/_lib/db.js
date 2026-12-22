import { neon } from '@neondatabase/serverless';

/**
 * Tables live in Neon (Postgres). They are created on first use, so a fresh
 * Neon database needs no manual setup.
 *
 * workout_sessions: one row per day + workout ("2026-12-21|push").
 * set_logs:         one row per set, so you can query your lifts with SQL.
 * sync_meta:        bookkeeping for "delete all data".
 * app_program:      the training plan as edited in the app (one row).
 */
export const SCHEMA = [
  `create sequence if not exists sync_seq`,
  `create table if not exists workout_sessions (
     id          text primary key,
     date        date not null,
     workout_id  text not null,
     warmup      jsonb not null default '{}'::jsonb,
     cooldown    jsonb not null default '{}'::jsonb,
     updated_at  bigint not null,
     server_seq  bigint not null
   )`,
  `create index if not exists workout_sessions_seq_idx on workout_sessions (server_seq)`,
  `create table if not exists set_logs (
     session_id  text not null references workout_sessions(id) on delete cascade,
     exercise_id text not null,
     set_index   int  not null,
     done        boolean not null default false,
     weight_kg   numeric(6,2),
     reps        int,
     primary key (session_id, exercise_id, set_index)
   )`,
  `create index if not exists set_logs_exercise_idx on set_logs (exercise_id)`,
  `create table if not exists sync_meta (key text primary key, value bigint not null)`,
  `create table if not exists app_program (
     id          int primary key default 1 check (id = 1),
     data        jsonb not null,
     updated_at  bigint not null
   )`,
];

/**
 * Tiny adapter so handlers don't depend on one driver:
 *   query(text, params)       -> rows
 *   transaction([[text, params], ...]) -> [rows, rows, ...] (all-or-nothing)
 * Tests swap in an in-memory Postgres via globalThis.__WT_DB__.
 */
export function getDb() {
  if (globalThis.__WT_DB__) return globalThis.__WT_DB__;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    const err = new Error('DATABASE_URL is not set. Connect a Neon database to this Vercel project.');
    err.status = 500;
    throw err;
  }
  const sql = neon(url);
  return {
    query: (text, params = []) => sql.query(text, params),
    transaction: (queries) => sql.transaction(queries.map(([text, params = []]) => sql.query(text, params))),
  };
}

let schemaReady = null;
export function ensureSchema(db) {
  // Once per warm serverless instance; "if not exists" makes it safe to repeat.
  schemaReady ??= db.transaction(SCHEMA.map((s) => [s])).catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

export function resetSchemaCache() {
  schemaReady = null;
}
