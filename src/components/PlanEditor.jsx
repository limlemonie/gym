import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY_LABELS, WEEK_ORDER } from '../lib/store.js';
import { uniqueId } from '../lib/program.js';
import { Icon } from './Icon.jsx';

const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const fmtRest = (s) => (s === 0 ? 'No rest' : s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

/** Editable copy of the plan; each list row gets a stable React key. */
function toDraft(program) {
  const d = structuredClone(program);
  for (const w of Object.values(d.workouts)) {
    w._key = newKey();
    for (const ex of w.exercises ?? []) ex._key = newKey();
  }
  return d;
}

/** Two-tap button for destructive actions (no confirm() in installed apps). */
function ConfirmButton({ children, confirmLabel = 'Tap again to delete', onConfirm, className = 'btn btn-danger', ...rest }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className} ${armed ? 'is-armed' : ''}`}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
      {...rest}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

function Stepper({ value, min, max, onChange, label }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Fewer ${label}`}>
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`More ${label}`}>
        +
      </button>
    </div>
  );
}

function TextList({ items, onChange, placeholder, addLabel }) {
  const lastRef = useRef(null);
  const [focusLast, setFocusLast] = useState(false);
  useEffect(() => {
    if (focusLast) {
      lastRef.current?.focus();
      setFocusLast(false);
    }
  }, [focusLast]);
  return (
    <div className="edit-list">
      {items.map((item, i) => (
        <div className="edit-list-row" key={i}>
          <input
            ref={i === items.length - 1 ? lastRef : undefined}
            className="text-input"
            value={item}
            placeholder={placeholder}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove “${item || 'item'}”`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          onChange([...items, '']);
          setFocusLast(true);
        }}
      >
        <Icon name="plus" size={18} /> {addLabel}
      </button>
    </div>
  );
}

function ExerciseEditor({ ex, index, count, onChange, onMove, onRemove, autoFocus }) {
  const set = (patch) => onChange({ ...ex, ...patch });
  return (
    <li className="card ex-edit">
      <div className="ex-edit-top">
        <span className="ex-edit-num">{index + 1}</span>
        <input
          className="text-input ex-edit-name"
          value={ex.name}
          placeholder="Exercise name"
          aria-label={`Exercise ${index + 1} name`}
          autoFocus={autoFocus}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="ex-edit-grid">
        <label>
          <span className="field-label">Sets</span>
          <Stepper value={ex.sets} min={1} max={10} label="sets" onChange={(sets) => set({ sets })} />
        </label>
        <label>
          <span className="field-label">Reps</span>
          <input
            className="text-input"
            value={ex.reps}
            placeholder="8-12"
            inputMode="text"
            onChange={(e) => set({ reps: e.target.value })}
          />
        </label>
        <label>
          <span className="field-label">Rest</span>
          <select className="text-input" value={ex.rest} onChange={(e) => set({ rest: Number(e.target.value) })}>
            {[...new Set([...REST_OPTIONS, ex.rest])]
              .sort((a, b) => a - b)
              .map((s) => (
                <option key={s} value={s}>
                  {fmtRest(s)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="ex-edit-actions">
        <button type="button" className="icon-btn" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up">
          <Icon name="up" size={18} />
        </button>
        <button type="button" className="icon-btn" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move down">
          <Icon name="down" size={18} />
        </button>
        <span className="spacer" />
        <ConfirmButton className="btn btn-danger btn-small" confirmLabel="Tap to remove" onConfirm={onRemove}>
          <Icon name="trash" size={16} /> Remove
        </ConfirmButton>
      </div>
    </li>
  );
}

function WorkoutEditor({ workout, onChange }) {
  const [focusKey, setFocusKey] = useState(null);
  const set = (patch) => onChange({ ...workout, ...patch });
  const exercises = workout.exercises ?? [];
  const setEx = (i, ex) => set({ exercises: exercises.map((e, j) => (j === i ? ex : e)) });
  const move = (i, dir) => {
    const next = [...exercises];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    set({ exercises: next });
  };
  const add = () => {
    const ex = { _key: newKey(), name: '', sets: 3, reps: '10-12', rest: 60 };
    setFocusKey(ex._key);
    set({ exercises: [...exercises, ex] });
  };
  const list = (key, label) => (
    <>
      <div className="edit-section-head">
        <h3 className="section-title">{label}</h3>
        <label className="minutes-field">
          <input
            className="text-input"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            value={workout[key]?.minutes ?? 5}
            onChange={(e) => set({ [key]: { ...workout[key], minutes: e.target.value } })}
          />
          <span className="muted small">min</span>
        </label>
      </div>
      <TextList
        items={workout[key]?.items ?? []}
        placeholder="e.g. Arm circles × 10"
        addLabel="Add step"
        onChange={(items) => set({ [key]: { ...workout[key], items } })}
      />
    </>
  );

  return (
    <div className="stack">
      <div className="card stack">
        <label className="field">
          <span className="field-label">Workout name</span>
          <input className="text-input" value={workout.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">Focus</span>
          <input
            className="text-input"
            value={workout.focus ?? ''}
            placeholder="e.g. Chest, shoulders, triceps"
            onChange={(e) => set({ focus: e.target.value })}
          />
        </label>
      </div>

      <h3 className="section-title">Exercises</h3>
      {exercises.length === 0 && <p className="muted small">No exercises yet.</p>}
      <ol className="ex-edit-list">
        {exercises.map((ex, i) => (
          <ExerciseEditor
            key={ex._key}
            ex={ex}
            index={i}
            count={exercises.length}
            autoFocus={ex._key === focusKey}
            onChange={(next) => setEx(i, next)}
            onMove={(dir) => move(i, dir)}
            onRemove={() => set({ exercises: exercises.filter((_, j) => j !== i) })}
          />
        ))}
      </ol>
      <button type="button" className="btn btn-ghost btn-block" onClick={add}>
        <Icon name="plus" size={18} /> Add exercise
      </button>

      {list('warmup', 'Warm-up')}
      {list('cooldown', 'Cool-down')}
    </div>
  );
}

function RestEditor({ workout, onChange }) {
  const suggestions = workout.suggestions ?? [];
  const setS = (i, patch) => onChange({ ...workout, suggestions: suggestions.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="stack">
      <div className="card">
        <label className="field">
          <span className="field-label">Name</span>
          <input className="text-input" value={workout.name} maxLength={40} onChange={(e) => onChange({ ...workout, name: e.target.value })} />
        </label>
      </div>
      <h3 className="section-title">Rest-day suggestions</h3>
      {suggestions.map((s, i) => (
        <div className="card stack" key={i}>
          <input className="text-input" value={s.title} placeholder="Title, e.g. Easy walk" onChange={(e) => setS(i, { title: e.target.value })} />
          <textarea
            className="text-input textarea"
            rows={2}
            value={s.detail}
            placeholder="Details"
            onChange={(e) => setS(i, { detail: e.target.value })}
          />
          <button
            type="button"
            className="btn btn-danger btn-small"
            onClick={() => onChange({ ...workout, suggestions: suggestions.filter((_, j) => j !== i) })}
          >
            <Icon name="trash" size={16} /> Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-ghost btn-block"
        onClick={() => onChange({ ...workout, suggestions: [...suggestions, { title: '', detail: '' }] })}
      >
        <Icon name="plus" size={18} /> Add suggestion
      </button>
    </div>
  );
}

function WeekEditor({ draft, setDraft, onReset, isCustom }) {
  const options = Object.entries(draft.workouts);
  return (
    <div className="stack">
      <p className="muted small">Pick the workout for each day. Use the tabs above to edit a workout&#8217;s exercises.</p>
      <div className="card week-edit">
        {WEEK_ORDER.map((day) => (
          <label className="week-row" key={day}>
            <span className="week-day">{DAY_LABELS[day]}</span>
            <select
              className="text-input"
              value={draft.schedule[day]}
              onChange={(e) => setDraft((d) => ({ ...d, schedule: { ...d.schedule, [day]: e.target.value } }))}
            >
              {options.map(([id, w]) => (
                <option key={id} value={id}>
                  {w.name || 'Untitled'}
                  {w.type === 'rest' ? '' : ` (${w.exercises?.length ?? 0} exercises)`}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {isCustom && (
        <ConfirmButton className="btn btn-danger btn-block" confirmLabel="Tap again to reset the whole plan" onConfirm={onReset}>
          Reset to the original plan
        </ConfirmButton>
      )}
      <p className="muted small">
        Your logged workouts are kept when you change the plan. Renamed exercises keep their history.
      </p>
    </div>
  );
}

/**
 * Full-screen editor for the plan. Works on a draft; nothing changes until Save.
 */
export default function PlanEditor({ program, isCustom, initialTab = 'week', onSave, onReset, onClose }) {
  const [draft, setDraft] = useState(() => toDraft(program));
  const [tab, setTab] = useState(program.workouts[initialTab] ? initialTab : 'week');
  const [error, setError] = useState('');
  const initial = useMemo(() => JSON.stringify(toComparable(program)), [program]);
  const dirty = JSON.stringify(toComparable(draft)) !== initial;
  const bodyRef = useRef(null);

  useEffect(() => {
    document.body.classList.add('no-scroll');
    return () => document.body.classList.remove('no-scroll');
  }, []);
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [tab]);

  const workout = draft.workouts[tab];
  const setWorkout = (w) => setDraft((d) => ({ ...d, workouts: { ...d.workouts, [tab]: w } }));
  const trainingCount = Object.values(draft.workouts).filter((w) => w.type !== 'rest').length;
  const usedOn = workout ? WEEK_ORDER.filter((d) => draft.schedule[d] === tab).map((d) => DAY_LABELS[d]) : [];

  const addWorkout = () => {
    const id = uniqueId('workout', new Set(Object.keys(draft.workouts)));
    setDraft((d) => ({
      ...d,
      workouts: {
        ...d.workouts,
        [id]: {
          _key: newKey(),
          name: 'New workout',
          focus: '',
          warmup: { minutes: 5, items: [] },
          cooldown: { minutes: 5, items: [] },
          exercises: [],
        },
      },
    }));
    setTab(id);
  };

  const deleteWorkout = () => {
    setDraft((d) => {
      const workouts = { ...d.workouts };
      delete workouts[tab];
      let restId = Object.keys(workouts).find((k) => workouts[k].type === 'rest');
      if (!restId) {
        restId = uniqueId('rest', new Set(Object.keys(workouts)));
        workouts[restId] = { type: 'rest', name: 'Rest', suggestions: [] };
      }
      const schedule = Object.fromEntries(Object.entries(d.schedule).map(([day, w]) => [day, w === tab ? restId : w]));
      return { ...d, workouts, schedule };
    });
    setTab('week');
  };

  const save = () => {
    for (const [id, w] of Object.entries(draft.workouts)) {
      if (w.type === 'rest') continue;
      if (!w.name.trim()) {
        setTab(id);
        setError('Give this workout a name.');
        return;
      }
      if ((w.exercises ?? []).some((ex) => !ex.name.trim())) {
        setTab(id);
        setError('Every exercise needs a name (or remove the empty one).');
        return;
      }
    }
    onSave(draft);
    onClose();
  };

  useEffect(() => {
    setError('');
  }, [draft]);

  return (
    <div className="editor" role="dialog" aria-modal="true" aria-label="Edit plan">
      <header className="editor-head">
        {dirty ? (
          <ConfirmButton className="btn btn-ghost" confirmLabel="Tap to discard" onConfirm={onClose}>
            Discard
          </ConfirmButton>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        )}
        <h2>Edit plan</h2>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty}>
          Save
        </button>
      </header>

      <nav className="editor-tabs" aria-label="Plan sections">
        <button type="button" className={tab === 'week' ? 'is-active' : ''} onClick={() => setTab('week')}>
          Week
        </button>
        {Object.entries(draft.workouts).map(([id, w]) => (
          <button type="button" key={w._key ?? id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
            {w.name || 'Untitled'}
          </button>
        ))}
        <button type="button" className="editor-tab-add" onClick={addWorkout} aria-label="Add a workout">
          <Icon name="plus" size={16} /> New
        </button>
      </nav>

      <div className="editor-body" ref={bodyRef}>
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}
        {tab === 'week' || !workout ? (
          <WeekEditor draft={draft} setDraft={setDraft} isCustom={isCustom} onReset={() => (onReset(), onClose())} />
        ) : (
          <>
            {usedOn.length > 0 && <p className="muted small editor-used">On {usedOn.join(', ')}</p>}
            {workout.type === 'rest' ? (
              <RestEditor workout={workout} onChange={setWorkout} />
            ) : (
              <WorkoutEditor key={tab} workout={workout} onChange={setWorkout} />
            )}
            {(workout.type === 'rest' ? Object.values(draft.workouts).some((w) => w !== workout && w.type === 'rest') : trainingCount > 1) && (
              <ConfirmButton
                className="btn btn-danger btn-block editor-delete"
                confirmLabel={usedOn.length ? `Tap again – ${usedOn.join(', ')} become rest days` : 'Tap again to delete'}
                onConfirm={deleteWorkout}
              >
                <Icon name="trash" size={16} /> Delete “{workout.name || 'Untitled'}”
              </ConfirmButton>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Drops React-only keys so "has anything changed?" compares content only. */
function toComparable(p) {
  return JSON.parse(JSON.stringify(p, (k, v) => (k === '_key' ? undefined : v)));
}
