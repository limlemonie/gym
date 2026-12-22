import { useCallback } from 'react';
import DEFAULT_PROGRAM from '../data/program.json';
import { WEEK_ORDER, useStoredState } from './store.js';

/**
 * The training plan. Starts as src/data/program.json; once edited in the app
 * the edited copy lives in localStorage (and syncs to Neon when connected).
 * `updatedAt` 0 means "the built-in plan, never edited".
 */
export const PROGRAM_KEY = 'wt.program.v1';
const EMPTY = { program: null, updatedAt: 0 };

export { DEFAULT_PROGRAM };

const str = (v, max = 120) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'item'
  );
}

export function uniqueId(base, taken) {
  let id = slugify(base);
  for (let i = 2; taken.has(id); i++) id = `${slugify(base).slice(0, 44)}-${i}`;
  taken.add(id);
  return id;
}

/**
 * Cleans a plan from the editor, storage or the server so the app can rely on
 * its shape: valid ids, numbers in range, every day pointing at a workout.
 * Exercise ids are kept (they link history); missing ids are created from the
 * name, reusing the id of a same-named exercise on another day so history is
 * shared, like Monday's and Thursday's push.
 */
export function normalizeProgram(input) {
  const src = input && typeof input === 'object' ? input : DEFAULT_PROGRAM;
  const workoutsIn = src.workouts && typeof src.workouts === 'object' ? src.workouts : {};
  const workouts = {};
  const workoutIds = new Set();
  const byName = new Map();
  const exerciseIds = new Set();

  for (const w of Object.values(workoutsIn)) {
    for (const ex of w?.exercises ?? []) {
      if (ex?.id && ex?.name) byName.set(str(ex.name).toLowerCase(), ex.id);
    }
  }

  for (const [rawId, w] of Object.entries(workoutsIn)) {
    if (!w || typeof w !== 'object') continue;
    const id = workoutIds.has(rawId) || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(rawId) ? uniqueId(w.name || 'workout', workoutIds) : rawId;
    workoutIds.add(id);
    const name = str(w.name, 40) || 'Workout';

    if (w.type === 'rest') {
      workouts[id] = {
        type: 'rest',
        name,
        suggestions: (Array.isArray(w.suggestions) ? w.suggestions : [])
          .map((s) => ({ title: str(s?.title, 80), detail: str(s?.detail, 300) }))
          .filter((s) => s.title)
          .slice(0, 20),
      };
      continue;
    }

    const list = (l) => ({
      minutes: int(l?.minutes, 0, 60, 5),
      items: (Array.isArray(l?.items) ? l.items : []).map((i) => str(i, 200)).filter(Boolean).slice(0, 30),
    });
    const inWorkout = new Set();
    const exercises = [];
    for (const ex of Array.isArray(w.exercises) ? w.exercises : []) {
      const exName = str(ex?.name, 80);
      if (!exName) continue;
      let exId = typeof ex.id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(ex.id) ? ex.id : null;
      if (!exId) {
        const shared = byName.get(exName.toLowerCase());
        exId = shared && !inWorkout.has(shared) ? shared : uniqueId(exName, exerciseIds);
      }
      if (inWorkout.has(exId)) exId = uniqueId(exName, new Set([...exerciseIds, ...inWorkout]));
      inWorkout.add(exId);
      exerciseIds.add(exId);
      byName.set(exName.toLowerCase(), exId);
      const out = {
        id: exId,
        name: exName,
        sets: int(ex.sets, 1, 10, 3),
        reps: str(ex.reps, 20) || '10',
        rest: int(ex.rest, 0, 600, 60),
      };
      const note = str(ex.repsNote, 40);
      if (note) out.repsNote = note;
      exercises.push(out);
    }
    workouts[id] = {
      name,
      focus: str(w.focus, 80),
      warmup: list(w.warmup),
      cooldown: list(w.cooldown),
      exercises,
    };
  }

  if (!Object.keys(workouts).length) return normalizeProgram(DEFAULT_PROGRAM);

  let restId = Object.keys(workouts).find((k) => workouts[k].type === 'rest');
  const schedule = {};
  for (const day of WEEK_ORDER) {
    let wid = src.schedule?.[day];
    if (!workouts[wid]) {
      if (!restId) {
        restId = uniqueId('rest', workoutIds);
        workouts[restId] = { type: 'rest', name: 'Rest', suggestions: [] };
      }
      wid = restId;
    }
    schedule[day] = wid;
  }

  return {
    name: str(src.name, 80) || 'My program',
    goal: str(src.goal, 80),
    units: 'kg',
    schedule,
    workouts,
  };
}

const NORMALIZED_DEFAULT = normalizeProgram(DEFAULT_PROGRAM);

export function useProgram() {
  const [stored, setStored] = useStoredState(PROGRAM_KEY, EMPTY);
  const program = stored.program ?? NORMALIZED_DEFAULT;

  /** Saves an edited plan (from the editor) as the newest version. */
  const saveProgram = useCallback(
    (next) =>
      setStored((prev) => ({
        program: normalizeProgram(next),
        updatedAt: Math.max(Date.now(), (prev.updatedAt ?? 0) + 1),
      })),
    [setStored],
  );

  /** Puts back the built-in plan (as a new edit, so it syncs too). */
  const resetProgram = useCallback(() => saveProgram(DEFAULT_PROGRAM), [saveProgram]);

  /** Applies a plan from the server when it is newer than ours. */
  const applyRemote = useCallback(
    (remote) =>
      setStored((prev) =>
        remote?.updatedAt > (prev.updatedAt ?? 0)
          ? { program: normalizeProgram(remote.program), updatedAt: remote.updatedAt }
          : prev,
      ),
    [setStored],
  );

  return {
    program,
    programUpdatedAt: stored.updatedAt ?? 0,
    isCustom: !!stored.program,
    saveProgram,
    resetProgram,
    applyRemote,
  };
}
