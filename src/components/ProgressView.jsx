import { useMemo } from 'react';
import { exerciseHistory, fmtKg, formatDate, toISODate } from '../lib/store.js';
import { Icon } from './Icon.jsx';

function Sparkline({ values }) {
  if (values.length < 2) return <span className="spark-empty" />;
  const w = 64;
  const h = 22;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const d = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className="sparkline viz-root" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function ProgressView({ program, sessions, onOpenHistory }) {
  const weekStats = useMemo(() => {
    const since = new Date();
    since.setDate(since.getDate() - 6);
    const sinceISO = toISODate(since);
    let sets = 0;
    let volume = 0;
    const days = new Set();
    for (const s of Object.values(sessions)) {
      if (s.date < sinceISO) continue;
      for (const list of Object.values(s.sets ?? {})) {
        for (const x of list) {
          if (!x?.done) continue;
          sets += 1;
          volume += (Number(x.w) || 0) * (Number(x.r) || 0);
          days.add(s.date);
        }
      }
    }
    return { sets, volume, days: days.size };
  }, [sessions]);

  const groups = Object.entries(program.workouts).filter(([, w]) => w.type !== 'rest');

  return (
    <section className="progress">
      <div className="stats card">
        <div className="stat">
          <span className="stat-label">Workouts</span>
          <span className="stat-value">{weekStats.days}</span>
          <span className="stat-sub">last 7 days</span>
        </div>
        <div className="stat">
          <span className="stat-label">Sets</span>
          <span className="stat-value">{weekStats.sets}</span>
          <span className="stat-sub">last 7 days</span>
        </div>
        <div className="stat">
          <span className="stat-label">Volume</span>
          <span className="stat-value">{weekStats.volume >= 1000 ? `${(weekStats.volume / 1000).toFixed(1)}k` : Math.round(weekStats.volume)}</span>
          <span className="stat-sub">kg, last 7 days</span>
        </div>
      </div>

      {groups.map(([wid, w]) => (
        <div key={wid}>
          <h2 className="section-title">{w.name}</h2>
          <ul className="card ex-list">
            {w.exercises.map((ex) => {
              const hist = exerciseHistory(sessions, ex.id);
              const last = hist[hist.length - 1];
              const useWeight = hist.some((h) => h.topWeight > 0);
              return (
                <li key={ex.id}>
                  <button className="ex-list-row" onClick={() => onOpenHistory(ex.id)}>
                    <span className="ex-list-name">
                      {ex.name}
                      <span className="muted small">
                        {last
                          ? `${useWeight ? `${fmtKg(last.topWeight)} kg` : `${last.bestReps} reps`} · ${formatDate(last.date)}`
                          : 'Not logged yet'}
                      </span>
                    </span>
                    <Sparkline values={hist.slice(-8).map((h) => (useWeight ? h.topWeight : h.bestReps))} />
                    <Icon name="chevron" size={16} className="muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
