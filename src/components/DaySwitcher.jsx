import { DAY_LABELS, WEEK_ORDER } from '../lib/store.js';

export default function DaySwitcher({ program, selected, today, onSelect }) {
  return (
    <div className="day-switcher" role="tablist" aria-label="Day of week">
      {WEEK_ORDER.map((key) => {
        const w = program.workouts[program.schedule[key]];
        const isSel = key === selected;
        return (
          <button
            key={key}
            role="tab"
            aria-selected={isSel}
            className={`day-chip ${isSel ? 'is-selected' : ''} ${w?.type === 'rest' ? 'is-rest' : ''}`}
            onClick={() => onSelect(key)}
          >
            <span className="day-chip-day">{DAY_LABELS[key]}</span>
            <span className="day-chip-name">{w?.type === 'rest' ? 'Rest' : w?.name.split(' ')[0]}</span>
            {key === today && <span className="today-dot" aria-label="today" />}
          </button>
        );
      })}
    </div>
  );
}
