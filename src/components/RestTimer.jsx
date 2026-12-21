import Mascot from './Mascot.jsx';

function fmt(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function RestTimer({ timer, remainingMs, finished, adjust, stop }) {
  if (!timer) return null;
  const pct = Math.min(100, Math.max(0, (remainingMs / (timer.total * 1000)) * 100));

  return (
    <div className={`rest-timer ${finished ? 'is-finished' : ''}`} role="timer" aria-live="polite">
      <div className="rest-timer-bar" style={{ width: `${pct}%` }} />
      <div className="rest-timer-body">
        <Mascot size={40} mood={finished ? 'cheer' : 'happy'} />
        <div className="rest-timer-info">
          <span className="rest-timer-next">{finished ? 'Time’s up – you got this!' : timer.label}</span>
          <span className="rest-timer-time">
            <small>{finished ? 'Go' : 'Rest'}</small>
            {finished ? '0:00' : fmt(remainingMs)}
          </span>
        </div>
        {!finished && (
          <>
            <button className="pill-btn" onClick={() => adjust(-15)} aria-label="Subtract 15 seconds">
              −15
            </button>
            <button className="pill-btn" onClick={() => adjust(15)} aria-label="Add 15 seconds">
              +15
            </button>
          </>
        )}
        <button className="pill-btn is-primary" onClick={stop}>
          {finished ? 'OK' : 'Skip'}
        </button>
      </div>
    </div>
  );
}
