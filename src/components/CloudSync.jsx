import { useEffect, useState } from 'react';

function ago(ts) {
  if (!ts) return 'never';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Settings panel: connect this device to the Neon-backed sync server. */
export default function CloudSync({ cloud }) {
  const [server, setServer] = useState(cloud.server || '');
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, tick] = useState(0);

  // Keep "x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(id);
  }, []);

  const onConnect = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await cloud.connect(server, passcode);
      setPasscode('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!cloud.enabled) {
    return (
      <form className="card stack" onSubmit={onConnect}>
        <p className="muted small">
          Save your workouts to your Neon database too, so they&#8217;re backed up and the same on every device.
          The app keeps working offline and catches up when you&#8217;re back online.
        </p>
        <label className="field">
          <span className="setting-label">Sync server</span>
          <span className="muted small">Leave empty when you opened the app from your Vercel address.</span>
          <input
            id="sync-server"
            className="text-input"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://your-app.vercel.app"
            value={server}
            onChange={(e) => setServer(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="setting-label">Passcode</span>
          <input
            id="sync-passcode"
            className="text-input"
            type="password"
            autoComplete="current-password"
            required
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || !passcode}>
          {busy ? 'Connecting…' : 'Connect & upload'}
        </button>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </form>
    );
  }

  const status = {
    syncing: 'Syncing…',
    ok: cloud.pending ? `${cloud.pending} change${cloud.pending > 1 ? 's' : ''} waiting` : 'All synced',
    offline: 'Offline – will sync when you’re back online',
    error: cloud.error,
    idle: 'Connected',
  }[cloud.phase];

  return (
    <div className="card stack">
      <div className="sync-status">
        <span className={`sync-dot is-${cloud.phase}`} aria-hidden="true" />
        <span>
          <span className="setting-label">{status}</span>
          <span className="muted small">
            Last sync {ago(cloud.lastSyncAt)}
            {cloud.pending && cloud.phase !== 'syncing' ? ` · ${cloud.pending} waiting` : ''}
            {cloud.server ? ` · ${cloud.server.replace(/^https?:\/\//, '')}` : ''}
          </span>
        </span>
      </div>
      <div className="btn-row">
        <button className="btn" onClick={() => cloud.syncNow()} disabled={cloud.phase === 'syncing'}>
          Sync now
        </button>
        <button className="btn" onClick={cloud.disconnect}>
          Disconnect this device
        </button>
      </div>
    </div>
  );
}
