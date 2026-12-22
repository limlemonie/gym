import { useRef, useState } from 'react';
import { toISODate } from '../lib/store.js';
import CloudSync from './CloudSync.jsx';

function Toggle({ label, desc, checked, onChange }) {
  return (
    <label className="setting-row">
      <span>
        <span className="setting-label">{label}</span>
        {desc && <span className="muted small">{desc}</span>}
      </span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function SettingsView({ settings, setSettings, sessions, setSessions, cloud, onEditPlan, planIsCustom }) {
  const fileRef = useRef(null);
  const [message, setMessage] = useState('');
  const [armDelete, setArmDelete] = useState(false);
  const set = (patch) => setSettings((s) => ({ ...s, ...patch }));

  const backupJSON = () => JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sessions }, null, 2);

  const copyData = async () => {
    try {
      await navigator.clipboard.writeText(backupJSON());
      setMessage('Backup copied – paste it into a note or email to yourself.');
    } catch {
      setMessage('Copy was blocked by the browser – use Export instead.');
    }
  };

  const exportData = () => {
    const blob = new Blob([backupJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workout-backup-${toISODate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data.sessions !== 'object') throw new Error('No sessions found in file.');
      setSessions((prev) => ({ ...prev, ...data.sessions }));
      setMessage(`Imported ${Object.keys(data.sessions).length} sessions.`);
    } catch (err) {
      setMessage(`Import failed: ${err.message}`);
    }
  };

  const enableNotifications = async (on) => {
    if (on && 'Notification' in window && Notification.permission !== 'granted') {
      const res = await Notification.requestPermission();
      if (res !== 'granted') {
        setMessage('Notifications were not allowed by the browser.');
        return;
      }
    }
    set({ notify: on });
  };

  return (
    <section className="settings">
      <h2 className="section-title">Appearance</h2>
      <div className="card">
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {['system', 'dark', 'light'].map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={settings.theme === t}
              className={settings.theme === t ? 'is-active' : ''}
              onClick={() => set({ theme: t })}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <h2 className="section-title">Rest timer</h2>
      <div className="card">
        <Toggle label="Sound" desc="Beep when rest is over" checked={settings.sound} onChange={(v) => set({ sound: v })} />
        <Toggle label="Vibrate" desc="On supported phones" checked={settings.vibrate} onChange={(v) => set({ vibrate: v })} />
        {'Notification' in window && (
          <Toggle
            label="Notification"
            desc="When the app is in the background"
            checked={settings.notify}
            onChange={enableNotifications}
          />
        )}
      </div>

      <h2 className="section-title">Training plan</h2>
      <div className="card stack">
        <p className="muted small">
          Change exercises, sets, reps, rest times, warm-ups and which workout is on which day.
          {planIsCustom ? ' You’re using your own edited plan.' : ''}
          {cloud.enabled ? ' Changes sync to your other devices.' : ''}
        </p>
        <button type="button" className="btn btn-primary" onClick={onEditPlan}>
          Edit plan
        </button>
      </div>

      <h2 className="section-title">Cloud sync</h2>
      <CloudSync cloud={cloud} />

      <h2 className="section-title">Your data</h2>
      <div className="card stack">
        <p className="muted small">
          {cloud.enabled
            ? 'Saved on this device and synced to your Neon database.'
            : 'Everything is stored on this device only. Export a backup now and then – clearing browser data deletes it.'}
        </p>
        <div className="btn-row">
          <button className="btn" onClick={exportData}>Export backup</button>
          <button className="btn" onClick={copyData}>Copy backup</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import backup</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])}
          />
        </div>
        <button
          className="btn btn-danger"
          onClick={async () => {
            if (!armDelete) {
              setArmDelete(true);
              setTimeout(() => setArmDelete(false), 4000);
              return;
            }
            setArmDelete(false);
            if (cloud.enabled) {
              try {
                await cloud.wipeRemote();
              } catch (err) {
                setMessage(`Couldn’t delete from the cloud (${err.message}). Nothing was deleted.`);
                return;
              }
            }
            setSessions({});
            setMessage(cloud.enabled ? 'All workout data deleted here and in the cloud.' : 'All workout data deleted.');
          }}
        >
          {armDelete ? 'Tap again to delete everything' : cloud.enabled ? 'Delete all data (this device + cloud)' : 'Delete all data'}
        </button>
        {message && <p className="notice">{message}</p>}
      </div>

    </section>
  );
}
