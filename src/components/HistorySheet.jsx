import { useEffect, useMemo, useState } from 'react';
import { exerciseHistory, fmtKg, formatDate, summarizeSets } from '../lib/store.js';
import ProgressChart from './ProgressChart.jsx';
import { Icon } from './Icon.jsx';

const METRICS = {
  topWeight: { label: 'Top weight', unit: 'kg' },
  volume: { label: 'Volume', unit: 'kg' },
  bestReps: { label: 'Best reps', unit: 'reps' },
};

export default function HistorySheet({ exercise, sessions, onClose }) {
  const history = useMemo(() => exerciseHistory(sessions, exercise.id), [sessions, exercise.id]);
  const hasWeight = history.some((h) => h.topWeight > 0);
  const [metric, setMetric] = useState(hasWeight ? 'topWeight' : 'bestReps');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);

  const last = history[history.length - 1];
  const best = history.reduce((b, h) => (h.topWeight > (b?.topWeight ?? -1) ? h : b), null);

  const points = history.map((h) => ({
    date: h.date,
    value: h[metric],
    detail: summarizeSets(h.sets),
  }));

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${exercise.name} history`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <p className="eyebrow">History</p>
            <h2>{exercise.name}</h2>
            <p className="muted small">
              {exercise.sets} × {exercise.reps} {exercise.repsNote ?? ''} · {exercise.rest}s rest
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>

        {history.length === 0 ? (
          <p className="empty">No sets logged yet. Tick a set in your workout and it will show up here.</p>
        ) : (
          <>
            <div className="stats">
              <div className="stat">
                <span className="stat-label">Last</span>
                <span className="stat-value">{last.topWeight ? `${fmtKg(last.topWeight)} kg` : `${last.bestReps} reps`}</span>
                <span className="stat-sub">{formatDate(last.date)}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Best</span>
                <span className="stat-value">{best?.topWeight ? `${fmtKg(best.topWeight)} kg` : '–'}</span>
                <span className="stat-sub">{best?.topWeight ? formatDate(best.date) : ''}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Sessions</span>
                <span className="stat-value">{history.length}</span>
                <span className="stat-sub">logged</span>
              </div>
            </div>

            <div className="segmented" role="radiogroup" aria-label="Chart metric">
              {Object.entries(METRICS).map(([key, m]) => (
                <button
                  key={key}
                  role="radio"
                  aria-checked={metric === key}
                  className={metric === key ? 'is-active' : ''}
                  onClick={() => setMetric(key)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <ProgressChart
              key={metric}
              points={points}
              unit={METRICS[metric].unit}
              label={METRICS[metric].label}
            />

            <h3 className="section-title">Sessions</h3>
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Sets (kg × reps)</th>
                  <th scope="col" className="num">Volume</th>
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().map((h) => (
                  <tr key={h.date}>
                    <td>{formatDate(h.date)}</td>
                    <td>{summarizeSets(h.sets)}</td>
                    <td className="num">{Math.round(h.volume)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
