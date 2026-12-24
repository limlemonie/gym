import { useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS, toISODate, todayKey, useSessions, useStoredState } from './lib/store.js';
import { useRestTimer } from './lib/timer.js';
import { useCloudSync } from './lib/sync.js';
import { useProgram } from './lib/program.js';
import DaySwitcher from './components/DaySwitcher.jsx';
import WorkoutView from './components/WorkoutView.jsx';
import RestDay from './components/RestDay.jsx';
import RestTimer from './components/RestTimer.jsx';
import HistorySheet from './components/HistorySheet.jsx';
import ProgressView from './components/ProgressView.jsx';
import SettingsView from './components/SettingsView.jsx';
import PlanEditor from './components/PlanEditor.jsx';
import { Icon } from './components/Icon.jsx';
import Mascot from './components/Mascot.jsx';

function greeting(d) {
  const h = d.getHours();
  return h < 12 ? 'Morning lift' : h < 18 ? 'Afternoon lift' : 'Night lift';
}

const DEFAULT_SETTINGS = { theme: 'system', sound: true, vibrate: true, notify: false };

/** Re-evaluates "today" when the app is reopened after midnight. */
function useToday() {
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => {
      if (toISODate() !== toISODate(date)) setDate(new Date());
    };
    document.addEventListener('visibilitychange', refresh);
    const id = setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(id);
    };
  }, [date]);
  return date;
}

export default function App() {
  const today = useToday();
  const todayISO = toISODate(today);
  const [selectedDay, setSelectedDay] = useState(() => todayKey(today));
  const [tab, setTab] = useState('workout');
  const [historyFor, setHistoryFor] = useState(null);
  const [settings, setSettings] = useStoredState(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  const { sessions, setSessions, updateSession } = useSessions();
  const timer = useRestTimer(settings);
  const plan = useProgram();
  const { program } = plan;
  const cloud = useCloudSync(sessions, setSessions, plan);
  const [editing, setEditing] = useState(null); // null, 'week' or a workout id

  // Jump back to today's workout when the date rolls over.
  useEffect(() => setSelectedDay(todayKey(today)), [todayISO]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const workoutId = program.schedule[selectedDay];
  const workout = program.workouts[workoutId];

  const exerciseIndex = useMemo(() => {
    const map = {};
    for (const [wid, w] of Object.entries(program.workouts)) {
      for (const ex of w.exercises ?? []) map[ex.id] ??= { ...ex, workoutId: wid };
    }
    return map;
  }, [program]);

  return (
    <div className="app">
      <header className="app-header">
        <svg className="header-stars" width="132" height="36" viewBox="0 0 132 36" aria-hidden="true">
          <circle cx="10" cy="8" r="1.4" fill="#E4DEFF" />
          <circle cx="46" cy="20" r="1.2" fill="#E4DEFF" />
          <circle cx="78" cy="6" r="1.7" fill="#FFB4A2" />
          <circle cx="98" cy="26" r="1.1" fill="#E4DEFF" />
          <path d="M116 4 a13 13 0 1 0 10 22 a10.5 10.5 0 1 1 -10 -22 Z" fill="#FFE7A8" opacity="0.9" />
        </svg>
        <div className="header-main">
          <Mascot size={52} mood={workout?.type === 'rest' && tab === 'workout' ? 'sleepy' : 'happy'} />
          <div>
            <p className="eyebrow">
              {today.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
              {tab === 'workout' && workout?.type !== 'rest' ? ` · ${greeting(new Date())}` : ''}
            </p>
            <h1>
              {tab === 'workout' && (workout?.type === 'rest' && (!workout.name || workout.name === 'Rest') ? 'Rest day' : `${workout?.name ?? 'Workout'} day`)}
              {tab === 'progress' && 'Progress'}
              {tab === 'settings' && 'Settings'}
            </h1>
          </div>
        </div>
      </header>

      <main className="app-main">
        {tab === 'workout' && (
          <>
            <DaySwitcher
              program={program}
              selected={selectedDay}
              today={todayKey(today)}
              onSelect={setSelectedDay}
            />
            {workout?.type === 'rest' ? (
              <RestDay workout={workout} program={program} today={today} onEdit={() => setEditing('week')} />
            ) : workout ? (
              <WorkoutView
                key={`${todayISO}|${workoutId}`}
                workoutId={workoutId}
                workout={workout}
                date={todayISO}
                isToday={selectedDay === todayKey(today)}
                sessions={sessions}
                updateSession={updateSession}
                onStartRest={timer.start}
                onOpenHistory={setHistoryFor}
                onEdit={() => setEditing(workoutId)}
              />
            ) : (
              <p className="empty">No workout configured for this day.</p>
            )}
          </>
        )}

        {tab === 'progress' && (
          <ProgressView program={program} sessions={sessions} onOpenHistory={setHistoryFor} />
        )}

        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            setSettings={setSettings}
            sessions={sessions}
            setSessions={setSessions}
            cloud={cloud}
            onEditPlan={() => setEditing('week')}
            planIsCustom={plan.isCustom}
          />
        )}
      </main>

      <RestTimer {...timer} />

      <nav className="tabbar" aria-label="Main">
        {[
          ['workout', 'Workout', 'dumbbell'],
          ['progress', 'Progress', 'chart'],
          ['settings', 'Settings', 'gear'],
        ].map(([id, label, icon]) => (
          <button
            key={id}
            className={`tab ${tab === id ? 'is-active' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => setTab(id)}
          >
            <span className="tab-icon">
              <Icon name={icon} size={20} />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {editing && (
        <PlanEditor
          program={program}
          isCustom={plan.isCustom}
          initialTab={editing}
          onSave={plan.saveProgram}
          onReset={plan.resetProgram}
          onClose={() => setEditing(null)}
        />
      )}

      {historyFor && exerciseIndex[historyFor] && (
        <HistorySheet
          exercise={exerciseIndex[historyFor]}
          sessions={sessions}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </div>
  );
}
