import { sessionId } from '../lib/store.js';
import Checklist from './Checklist.jsx';
import ExerciseCard from './ExerciseCard.jsx';
import { Icon } from './Icon.jsx';
import Mascot from './Mascot.jsx';

function cheer(pct) {
  if (pct === 0) return 'Warm up first, then let’s go';
  if (pct < 40) return 'Nice start, keep it rolling';
  if (pct < 75) return 'Halfway there, you’ve got this';
  if (pct < 100) return 'Almost done, superstar';
  return 'All done – rest up, superstar';
}

export default function WorkoutView({
  workoutId,
  workout,
  date,
  isToday,
  sessions,
  updateSession,
  onStartRest,
  onOpenHistory,
  onEdit,
}) {
  const onSetDone = (ex, setIndex) => {
    const exIndex = workout.exercises.findIndex((e) => e.id === ex.id);
    const nextEx = workout.exercises[exIndex + 1];
    const label =
      setIndex + 1 < ex.sets
        ? `${ex.name} · set ${setIndex + 2}`
        : nextEx
          ? `Next: ${nextEx.name}`
          : 'Last set done – time for the cool-down';
    onStartRest(ex.rest, label);
  };

  const session = sessions[sessionId(date, workoutId)];
  const totalSets = workout.exercises.reduce((n, ex) => n + ex.sets, 0);
  const doneSets = workout.exercises.reduce(
    (n, ex) => n + (session?.sets?.[ex.id]?.filter((s) => s?.done).length ?? 0),
    0,
  );
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const count = (list, key) => (list ?? []).filter((_, i) => session?.[key]?.[i]).length;
  const warmTotal = workout.warmup?.items?.length ?? 0;
  const coolTotal = workout.cooldown?.items?.length ?? 0;
  const warmDone = count(workout.warmup?.items, 'warmup');
  const coolDone = count(workout.cooldown?.items, 'cooldown');

  const update = (fn) => updateSession(date, workoutId, fn);

  const toggleList = (list) => (i) =>
    update((s) => {
      s[list] = { ...(s[list] ?? {}), [i]: !s[list]?.[i] };
      return s;
    });

  return (
    <section className="workout">
      <div className="workout-summary card">
        <div className="summary-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="cheer">
              <Icon name="star" size={16} /> {cheer(pct)}
            </p>
            <p className="summary-count">
              <strong>{doneSets}</strong> / {totalSets} sets
            </p>
          </div>
          <div className="summary-chips">
            <span className={`chip ${warmDone === warmTotal ? 'is-done' : ''}`}>
              Warm-up {warmDone === warmTotal ? '✓' : `${warmDone}/${warmTotal}`}
            </span>
            <span className={`chip ${coolDone === coolTotal ? 'is-done' : ''}`}>
              Cool-down {coolDone === coolTotal ? '✓' : `${coolDone}/${coolTotal}`}
            </span>
          </div>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Sets completed"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="muted small" style={{ marginTop: 8 }}>{workout.focus}</p>
        {!isToday && (
          <p className="notice">
            Viewing another day's plan – anything you tick is logged for <strong>today</strong>.
          </p>
        )}
        {pct === 100 && (
          <p className="notice notice-success">
            <Mascot size={36} mood="cheer" /> Workout complete – amazing work!
          </p>
        )}
      </div>

      <Checklist
        title="Warm-up"
        icon="flame"
        minutes={workout.warmup?.minutes}
        items={workout.warmup?.items ?? []}
        checked={session?.warmup ?? {}}
        onToggle={toggleList('warmup')}
      />

      <h2 className="section-title">
        <Icon name="dumbbell" size={18} /> Exercises
      </h2>
      {workout.exercises.map((ex, i) => (
        <ExerciseCard
          key={ex.id}
          index={i}
          exercise={ex}
          date={date}
          sessions={sessions}
          sets={session?.sets?.[ex.id]}
          update={update}
          onSetDone={onSetDone}
          onOpenHistory={onOpenHistory}
        />
      ))}

      <Checklist
        title="Cool-down"
        icon="snow"
        minutes={workout.cooldown?.minutes}
        items={workout.cooldown?.items ?? []}
        checked={session?.cooldown ?? {}}
        onToggle={toggleList('cooldown')}
      />
      <button type="button" className="btn btn-ghost btn-block edit-plan-btn" onClick={onEdit}>
        <Icon name="edit" size={18} /> Edit this workout
      </button>
    </section>
  );
}
