import { useCallback, useEffect, useRef, useState } from 'react';
import { STORAGE_KEYS, useStoredState } from './store.js';

let audioCtx = null;

/** Must be called from a user gesture (e.g. ticking a set) so iOS allows sound later. */
export function unlockAudio() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    /* no audio available */
  }
}

function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.25, 0.5].forEach((offset, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1046 : 880;
    gain.gain.setValueAtTime(0.0001, t0 + offset);
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0 + offset);
    osc.stop(t0 + offset + 0.2);
  });
}

async function notify(label) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const body = label ? `Next set: ${label}` : 'Time for your next set.';
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification('Rest over 💪', { body, tag: 'rest-timer', renotify: true });
    else new Notification('Rest over 💪', { body });
  } catch {
    /* ignore */
  }
}

/**
 * Wall-clock based rest timer (survives backgrounding and reloads).
 * Stored: { endAt, total, label } | null
 */
export function useRestTimer(settings) {
  const [timer, setTimer] = useStoredState(STORAGE_KEYS.timer, null);
  const [now, setNow] = useState(Date.now());
  const alertedFor = useRef(timer && timer.endAt < Date.now() ? timer.endAt : null);

  useEffect(() => {
    if (!timer) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  const remainingMs = timer ? Math.max(0, timer.endAt - now) : 0;
  const finished = !!timer && remainingMs === 0;

  useEffect(() => {
    if (!finished || alertedFor.current === timer.endAt) return;
    alertedFor.current = timer.endAt;
    if (settings.sound) beep();
    if (settings.vibrate) navigator.vibrate?.([200, 100, 200, 100, 300]);
    if (settings.notify && document.visibilityState === 'hidden') notify(timer.label);
    // Auto-dismiss the "done" state after a few seconds.
    const id = setTimeout(() => setTimer((t) => (t?.endAt === timer.endAt ? null : t)), 6000);
    return () => clearTimeout(id);
  }, [finished, timer, settings, setTimer]);

  const start = useCallback(
    (seconds, label) => {
      unlockAudio();
      const t = Date.now();
      setNow(t);
      setTimer({ endAt: t + seconds * 1000, total: seconds, label });
    },
    [setTimer],
  );

  const adjust = useCallback(
    (deltaSec) =>
      setTimer((t) => {
        if (!t) return t;
        const endAt = Math.max(Date.now(), t.endAt + deltaSec * 1000);
        return { ...t, endAt, total: Math.max(1, t.total + deltaSec) };
      }),
    [setTimer],
  );

  const stop = useCallback(() => setTimer(null), [setTimer]);

  return { timer, remainingMs, finished, start, adjust, stop };
}
