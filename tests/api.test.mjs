import test from 'node:test';
import assert from 'node:assert/strict';
import { call, useTestDb } from './pg.mjs';

process.env.APP_PASSCODE = 'test-passcode';
const pg = await useTestDb();
const { default: sessions } = await import('../api/sessions.js');
const { default: health } = await import('../api/health.js');

const push = (list) => call(sessions, { method: 'PUT', body: { sessions: list } });
const pull = (since = 0) => call(sessions, { query: { since: String(since) } });

const monday = (updatedAt, w = '22.5') => ({
  date: '2026-12-21',
  workoutId: 'push',
  updatedAt,
  warmup: { 0: true, 1: true },
  cooldown: {},
  sets: {
    'incline-db-press': [
      { done: true, w, r: '12' },
      { done: true, w, r: '11' },
      { done: false, w: '', r: '' },
    ],
  },
});

test('rejects a wrong or missing passcode', async () => {
  assert.equal((await call(health, { passcode: 'nope' })).statusCode, 401);
  assert.equal((await call(health, { passcode: '' })).statusCode, 401);
});

test('health creates the tables and reports the count', async () => {
  const res = await call(health);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, sessions: 0 });
});

test('push stores sessions and one row per logged set', async () => {
  const res = await push([monday(1000)]);
  assert.deepEqual(res.body, { saved: 1, skipped: 0 });
  const { rows } = await pg.query(
    `select exercise_id, set_index, done, weight_kg::float8 as w, reps from set_logs order by set_index`,
  );
  assert.deepEqual(rows, [
    { exercise_id: 'incline-db-press', set_index: 0, done: true, w: 22.5, reps: 12 },
    { exercise_id: 'incline-db-press', set_index: 1, done: true, w: 22.5, reps: 11 },
  ]);
});

test('pull returns the same shape the app uses', async () => {
  const res = await pull();
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sessions.length, 1);
  const s = res.body.sessions[0];
  assert.equal(s.date, '2026-12-21');
  assert.equal(s.workoutId, 'push');
  assert.equal(s.updatedAt, 1000);
  assert.deepEqual(s.warmup, { 0: true, 1: true });
  assert.deepEqual(s.sets['incline-db-press'], [
    { done: true, w: '22.5', r: '12' },
    { done: true, w: '22.5', r: '11' },
  ]);
  assert.ok(res.body.cursor > 0);
  const again = await pull(res.body.cursor);
  assert.equal(again.body.sessions.length, 0, 'nothing new after the cursor');
});

test('newer copy wins, older copy is ignored', async () => {
  await push([monday(3000, '25')]);
  await push([monday(2000, '20')]); // stale device
  const { rows } = await pg.query(`select distinct weight_kg::float8 as w from set_logs`);
  assert.deepEqual(rows, [{ w: 25 }]);
  const [{ updated_at }] = (await pg.query(`select updated_at::text from workout_sessions`)).rows;
  assert.equal(updated_at, '3000');
});

test('rejects bad input without saving anything', async () => {
  const res = await push([{ ...monday(4000), date: 'yesterday' }]);
  assert.equal(res.statusCode, 400);
  const bad = await push([{ ...monday(4000), sets: { 'DROP TABLE': [] } }]);
  assert.equal(bad.statusCode, 400);
  const { rows } = await pg.query(`select updated_at::text from workout_sessions`);
  assert.equal(rows[0].updated_at, '3000');
});

test('delete all wipes data and blocks stale re-uploads', async () => {
  const before = Date.now();
  const res = await call(sessions, { method: 'DELETE' });
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.wipedAt >= before);
  assert.equal((await pg.query(`select count(*)::int as n from set_logs`)).rows[0].n, 0);

  const stale = await push([monday(3000)]);
  assert.deepEqual(stale.body, { saved: 0, skipped: 1 });
  const fresh = await push([monday(Date.now() + 1)]);
  assert.deepEqual(fresh.body, { saved: 1, skipped: 0 });
  const p = await pull();
  assert.equal(p.body.sessions.length, 1);
  assert.equal(p.body.wipedAt, res.body.wipedAt);
});

test('answers CORS preflight without a passcode', async () => {
  const res = await call(sessions, { method: 'OPTIONS', passcode: '' });
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});

test('program: empty, save, newer wins, older ignored', async () => {
  const { default: program } = await import('../api/program.js');
  const get = () => call(program);
  const put = (p, updatedAt) => call(program, { method: 'PUT', body: { program: p, updatedAt } });
  const plan = (name) => ({ name, schedule: { mon: 'push' }, workouts: { push: { name: 'Push', exercises: [] } } });

  assert.deepEqual((await get()).body, { program: null, updatedAt: 0 });
  assert.deepEqual((await put(plan('A'), 100)).body, { saved: true });
  assert.deepEqual((await put(plan('Old'), 50)).body, { saved: false });
  assert.deepEqual((await put(plan('B'), 200)).body, { saved: true });
  const res = await get();
  assert.equal(res.body.program.name, 'B');
  assert.equal(res.body.updatedAt, 200);
  assert.equal((await put('nope', 300)).statusCode, 400);
  assert.equal((await call(program, { passcode: 'x' })).statusCode, 401);
});
