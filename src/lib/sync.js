import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionId, useStoredState } from './store.js';

/**
 * Offline-first sync with the Neon-backed API.
 *
 * The phone's localStorage stays the source the UI reads and writes. Sync:
 *   1. pull: GET /api/sessions?since=cursor → merge (newest updatedAt wins)
 *   2. push: PUT every local session whose updatedAt differs from the last
 *            version the server confirmed (kept in `synced`)
 * Runs on start, a few seconds after each change, when the phone comes back
 * online or the app comes to the foreground, and every minute while open.
 */
const SYNC_KEY = 'wt.sync.v1';
const EMPTY = { server: '', passcode: '', cursor: 0, synced: {}, wipeSeen: 0, programSynced: 0, lastSyncAt: null };
const PUSH_CHUNK = 100;

const apiUrl = (server, path) => `${(server || '').replace(/\/+$/, '')}/api/${path}`;

async function api(config, path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(apiUrl(config.server, path), {
      method,
      headers: {
        Authorization: `Bearer ${config.passcode}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    const err = new Error(navigator.onLine === false ? 'Offline' : 'Can’t reach the server.');
    err.offline = true;
    throw err;
  }
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    const err = new Error(
      data.error ||
        (res.status === 404 ? 'No sync server at this address.' : `Server error (${res.status}).`),
    );
    err.status = res.status;
    throw err;
  }
  if (!isJson) throw new Error('No sync server at this address.');
  return data;
}

/** Remote copies replace local ones only when they are newer. */
function mergeRemote(local, remote) {
  let next = local;
  for (const r of remote) {
    const id = sessionId(r.date, r.workoutId);
    if (!local[id] || (local[id].updatedAt ?? 0) < r.updatedAt) {
      if (next === local) next = { ...local };
      next[id] = { ...r };
    }
  }
  return next;
}

function dropWiped(local, wipedAt) {
  const next = {};
  for (const [id, s] of Object.entries(local)) if ((s.updatedAt ?? 0) > wipedAt) next[id] = s;
  return next;
}

/**
 * @param plan  { program, programUpdatedAt, applyRemote } from useProgram():
 *              the edited training plan syncs too (newest edit wins).
 */
export function useCloudSync(sessions, setSessions, plan) {
  const [config, setConfig] = useStoredState(SYNC_KEY, EMPTY);
  const [state, setState] = useState({ phase: 'idle', error: null });
  const sessionsRef = useRef(sessions);
  const planRef = useRef(plan);
  const configRef = useRef(config);
  const running = useRef(null);
  sessionsRef.current = sessions;
  planRef.current = plan;
  configRef.current = config;

  const enabled = !!config.passcode;
  const programDirty = plan.programUpdatedAt > 0 && plan.programUpdatedAt !== config.programSynced;
  const pending = enabled
    ? Object.entries(sessions).filter(([id, s]) => config.synced?.[id] !== s.updatedAt).length + (programDirty ? 1 : 0)
    : 0;

  const syncNow = useCallback(async () => {
    if (!configRef.current.passcode) return;
    if (running.current) return running.current; // one sync at a time
    const run = (async () => {
      setState({ phase: 'syncing', error: null });
      let cfg = { ...configRef.current, synced: { ...configRef.current.synced } };
      try {
        // 1. Pull everything changed since the last cursor.
        let local = sessionsRef.current;
        let wipedAt = 0;
        const remote = [];
        let more = true;
        while (more) {
          const data = await api(cfg, `sessions?since=${cfg.cursor}`);
          if (data.wipedAt > (cfg.wipeSeen || 0)) {
            // "Delete all" happened on another device.
            wipedAt = data.wipedAt;
            local = dropWiped(local, wipedAt);
            cfg.synced = {};
            cfg.wipeSeen = wipedAt;
          }
          remote.push(...data.sessions);
          local = mergeRemote(local, data.sessions);
          for (const r of data.sessions) {
            const id = sessionId(r.date, r.workoutId);
            if (local[id]?.updatedAt === r.updatedAt) cfg.synced[id] = r.updatedAt;
          }
          cfg.cursor = data.cursor;
          more = data.more;
        }
        if (local !== sessionsRef.current) {
          sessionsRef.current = local;
          // Apply to the latest state too, so edits made during the request survive.
          setSessions((prev) => mergeRemote(wipedAt ? dropWiped(prev, wipedAt) : prev, remote));
        }

        // 2. Push local changes the server hasn't confirmed yet.
        const dirty = Object.entries(sessionsRef.current).filter(([id, s]) => cfg.synced[id] !== s.updatedAt);
        for (let i = 0; i < dirty.length; i += PUSH_CHUNK) {
          const chunk = dirty.slice(i, i + PUSH_CHUNK);
          await api(cfg, 'sessions', {
            method: 'PUT',
            body: {
              sessions: chunk.map(([, s]) => ({
                date: s.date,
                workoutId: s.workoutId,
                updatedAt: s.updatedAt,
                warmup: s.warmup ?? {},
                cooldown: s.cooldown ?? {},
                sets: s.sets ?? {},
              })),
            },
          });
          for (const [id, s] of chunk) cfg.synced[id] = s.updatedAt;
        }

        // 3. The training plan: take the server's if newer, else send ours.
        const remotePlan = await api(cfg, 'program');
        const { program, programUpdatedAt, applyRemote } = planRef.current;
        if (remotePlan.updatedAt > programUpdatedAt) {
          applyRemote(remotePlan);
          cfg.programSynced = remotePlan.updatedAt;
        } else if (programUpdatedAt > remotePlan.updatedAt) {
          await api(cfg, 'program', { method: 'PUT', body: { program, updatedAt: programUpdatedAt } });
          cfg.programSynced = programUpdatedAt;
        } else {
          cfg.programSynced = programUpdatedAt;
        }

        cfg.lastSyncAt = Date.now();
        setConfig((c) => (c.passcode === cfg.passcode ? { ...c, ...cfg } : c));
        setState({ phase: 'ok', error: null });
      } catch (err) {
        setConfig((c) =>
          c.passcode === cfg.passcode
            ? { ...c, cursor: cfg.cursor, synced: cfg.synced, wipeSeen: cfg.wipeSeen, programSynced: cfg.programSynced }
            : c,
        );
        setState({ phase: err.offline ? 'offline' : 'error', error: err.message });
      } finally {
        running.current = null;
      }
    })();
    running.current = run;
    return run;
  }, [setConfig, setSessions]);

  /** Checks the address + passcode, then uploads everything on this phone. */
  const connect = useCallback(
    async (server, passcode) => {
      const trial = { ...EMPTY, server: server.trim(), passcode };
      await api(trial, 'health');
      configRef.current = trial;
      setConfig(trial);
      await syncNow();
    },
    [setConfig, syncNow],
  );

  const disconnect = useCallback(() => {
    setConfig(EMPTY);
    setState({ phase: 'idle', error: null });
  }, [setConfig]);

  /** Deletes every workout in Neon; other devices clear theirs on next sync. */
  const wipeRemote = useCallback(async () => {
    const data = await api(configRef.current, 'sessions', { method: 'DELETE' });
    setConfig((c) => ({ ...c, synced: {}, wipeSeen: data.wipedAt }));
  }, [setConfig]);

  // Triggers: start, ~3 s after the last change, back online, foreground, every minute.
  useEffect(() => {
    if (enabled) syncNow();
  }, [enabled, syncNow]);

  useEffect(() => {
    if (!enabled || !pending) return undefined;
    const t = setTimeout(syncNow, 3000);
    return () => clearTimeout(t);
  }, [enabled, pending, sessions, plan.programUpdatedAt, syncNow]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onVisible = () => document.visibilityState === 'visible' && syncNow();
    window.addEventListener('online', syncNow);
    document.addEventListener('visibilitychange', onVisible);
    const id = setInterval(syncNow, 60_000);
    return () => {
      window.removeEventListener('online', syncNow);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(id);
    };
  }, [enabled, syncNow]);

  return {
    enabled,
    server: config.server,
    lastSyncAt: config.lastSyncAt,
    pending,
    phase: enabled ? state.phase : 'off',
    error: state.error,
    syncNow,
    connect,
    disconnect,
    wipeRemote,
  };
}
