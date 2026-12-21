import { useCallback, useEffect, useState } from 'react';

export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const WEEK_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_LABELS = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun',
};

const KEYS = {
  sessions: 'wt.sessions.v1',
  timer: 'wt.timer.v1',
  settings: 'wt.settings.v1',
};
export const STORAGE_KEYS = KEYS;

/** Local calendar date as YYYY-MM-DD (not UTC). */
export function toISODate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayKey(d = new Date()) {
  return DAY_KEYS[d.getDay()];
}

export function formatDate(iso, opts = { day: 'numeric', month: 'short' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

export function sessionId(date, workoutId) {
  return `${date}|${workoutId}`;
}

/** Parses "8-12", "15", "12 each leg" → { min, max }. */
export function parseReps(reps) {
  const nums = String(reps).match(/\d+/g)?.map(Number) ?? [];
  if (!nums.length) return { min: null, max: null };
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** useState backed by localStorage, synced across tabs. */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(() => readJSON(key, initial));

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or unavailable – keep working in memory */
    }
  }, [key, value]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === key) setValue(readJSON(key, initial));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return [value, setValue];
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* Shape: { [date|workoutId]: { date, workoutId, sets: { [exId]: [{done,w,r}] },
            warmup: { [i]: bool }, cooldown: { [i]: bool }, updatedAt } }   */
/* ------------------------------------------------------------------ */

export function useSessions() {
  const [sessions, setSessions] = useStoredState(KEYS.sessions, {});

  const updateSession = useCallback(
    (date, workoutId, updater) => {
      setSessions((prev) => {
        const id = sessionId(date, workoutId);
        const current = prev[id] ?? { date, workoutId, sets: {}, warmup: {}, cooldown: {} };
        const next = updater(structuredClone(current));
        // Strictly increasing, so every edit is seen as newer by cloud sync.
        const updatedAt = Math.max(Date.now(), (current.updatedAt ?? 0) + 1);
        return { ...prev, [id]: { ...next, date, workoutId, updatedAt } };
      });
    },
    [setSessions],
  );

  return { sessions, setSessions, updateSession };
}

const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * All logged sessions for one exercise, oldest → newest.
 * Each: { date, sets: [{w, r}], topWeight, volume, bestReps }
 */
export function exerciseHistory(sessions, exId) {
  const byDate = new Map();
  for (const s of Object.values(sessions)) {
    const sets = (s.sets?.[exId] ?? [])
      .filter((x) => x?.done)
      .map((x) => ({ w: num(x.w), r: num(x.r) }));
    if (!sets.length) continue;
    // Same exercise twice on one date (rare) → merge.
    const existing = byDate.get(s.date);
    byDate.set(s.date, existing ? existing.concat(sets) : sets);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, sets]) => {
      const weights = sets.map((x) => x.w ?? 0);
      const reps = sets.map((x) => x.r ?? 0);
      return {
        date,
        sets,
        topWeight: Math.max(0, ...weights),
        volume: sets.reduce((sum, x) => sum + (x.w ?? 0) * (x.r ?? 0), 0),
        bestReps: Math.max(0, ...reps),
      };
    });
}

/** Most recent logged entry strictly before `beforeDate`. */
export function lastEntry(sessions, exId, beforeDate) {
  const hist = exerciseHistory(sessions, exId).filter((h) => h.date < beforeDate);
  return hist[hist.length - 1] ?? null;
}

/** "Go heavier" when every prescribed set hit the top of the rep range last time. */
export function progressionHint(exercise, last) {
  if (!last) return null;
  const { max } = parseReps(exercise.reps);
  if (!max) return null;
  const hitAll =
    last.sets.length >= exercise.sets && last.sets.every((s) => (s.r ?? 0) >= max);
  if (!hitAll) return null;
  return last.topWeight > 0
    ? `You hit ${max} reps on every set last time – try ${fmtKg(last.topWeight + 2.5)} kg.`
    : `You hit ${max} reps on every set last time – add load or slow the tempo.`;
}

export function fmtKg(n) {
  if (n == null) return '–';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

export function summarizeSets(sets) {
  return sets
    .map((s) => (s.w ? `${fmtKg(s.w)}×${s.r ?? '?'}` : `${s.r ?? '?'} reps`))
    .join(', ');
}
