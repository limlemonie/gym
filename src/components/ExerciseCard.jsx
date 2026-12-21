import { useMemo } from 'react';
import { fmtKg, formatDate, lastEntry, progressionHint, summarizeSets } from '../lib/store.js';
import { Icon } from './Icon.jsx';

export default function ExerciseCard({
  index,
  exercise,
  date,
  sessions,
  sets: storedSets,
  update,
  onSetDone,
  onOpenHistory,
}) {
  const last = useMemo(() => lastEntry(sessions, exercise.id, date), [sessions, exercise.id, date]);
  const hint = progressionHint(exercise, last);

  const rows = Array.from({ length: exercise.sets }, (_, i) => storedSets?.[i] ?? { done: false, w: '', r: '' });
  const doneCount = rows.filter((r) => r.done).length;
  const allDone = doneCount === exercise.sets;

  // Suggested values: earlier set today → same set last time → last set last time.
  const suggest = (i, field) => {
    for (let j = i - 1; j >= 0; j--) if (rows[j][field] !== '' && rows[j][field] != null) return rows[j][field];
    const prev = last?.sets[i] ?? last?.sets[last.sets.length - 1];
    const key = field === 'w' ? 'w' : 'r';
    return prev?.[key] != null && prev[key] !== 0 ? String(prev[key]) : '';
  };

  const setField = (i, field, value) =>
    update((s) => {
      const list = (s.sets[exercise.id] ??= []);
      for (let k = 0; k <= i; k++) list[k] ??= { done: false, w: '', r: '' };
      list[i] = { ...list[i], [field]: value };
      return s;
    });

  const toggleSet = (i) => {
    const wasDone = rows[i].done;
    update((s) => {
      const list = (s.sets[exercise.id] ??= []);
      for (let k = 0; k <= i; k++) list[k] ??= { done: false, w: '', r: '' };
      const row = { ...list[i], done: !wasDone };
      if (!wasDone) {
        if (row.w === '' || row.w == null) row.w = suggest(i, 'w');
        if (row.r === '' || row.r == null) row.r = suggest(i, 'r');
      }
      list[i] = row;
      return s;
    });
    if (!wasDone) onSetDone(exercise, i);
  };

  return (
    <article className={`card exercise ${allDone ? 'is-done' : ''}`}>
      <header className="exercise-head">
        <span className="exercise-index">{index + 1}</span>
        <div className="exercise-title">
          <button className="link-btn" onClick={() => onOpenHistory(exercise.id)}>
            <h3>{exercise.name}</h3>
          </button>
          <div className="exercise-meta">
            <span className="chip">
              {exercise.sets} × {exercise.reps}
              {exercise.repsNote ? ` ${exercise.repsNote}` : ''}
            </span>
            <span className="chip">
              <Icon name="clock" size={13} /> {exercise.rest}s rest
            </span>
          </div>
        </div>
        <button
          className="icon-btn"
          onClick={() => onOpenHistory(exercise.id)}
          aria-label={`History for ${exercise.name}`}
        >
          <Icon name="history" size={20} />
        </button>
      </header>

      {last ? (
        <p className="last-time">
          <span className="muted">Last ({formatDate(last.date)}):</span>{' '}
          {summarizeSets(last.sets)}
          {last.topWeight > 0 && <span className="muted"> · top {fmtKg(last.topWeight)} kg</span>}
        </p>
      ) : (
        <p className="last-time muted">First time logging this – pick a weight you can do for {exercise.reps} reps.</p>
      )}
      {hint && (
        <p className="hint">
          <Icon name="up" size={14} /> {hint}
        </p>
      )}

      <div className="sets">
        <div className="set-row set-row-head" aria-hidden="true">
          <span>Set</span>
          <span>kg</span>
          <span>Reps</span>
          <span />
        </div>
        {rows.map((row, i) => (
          <div key={i} className={`set-row ${row.done ? 'is-done' : ''}`}>
            <span className="set-num">{i + 1}</span>
            <input
              className="num-input"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              aria-label={`Set ${i + 1} weight in kg`}
              placeholder={suggest(i, 'w') || '–'}
              value={row.w ?? ''}
              onChange={(e) => setField(i, 'w', e.target.value)}
            />
            <input
              className="num-input"
              type="number"
              inputMode="numeric"
              step="1"
              min="0"
              aria-label={`Set ${i + 1} reps`}
              placeholder={suggest(i, 'r') || exercise.reps}
              value={row.r ?? ''}
              onChange={(e) => setField(i, 'r', e.target.value)}
            />
            <button
              className={`set-check ${row.done ? 'is-done' : ''}`}
              onClick={() => toggleSet(i)}
              aria-pressed={row.done}
              aria-label={`Mark set ${i + 1} ${row.done ? 'not done' : 'done'}`}
            >
              <Icon name="check" size={20} strokeWidth={3} />
            </button>
          </div>
        ))}
      </div>
    </article>
  );
}
