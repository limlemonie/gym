import { DAY_KEYS } from '../lib/store.js';
import Mascot from './Mascot.jsx';
import { Icon } from './Icon.jsx';

export default function RestDay({ workout, program, today, onEdit }) {
  const tomorrowKey = DAY_KEYS[(today.getDay() + 1) % 7];
  const next = program.workouts[program.schedule[tomorrowKey]];

  return (
    <section className="rest-day">
      <div className="card rest-hero">
        <div className="rest-icon">
          <Mascot size={72} mood="sleepy" />
        </div>
        <h2>{workout.name && workout.name !== 'Rest' ? workout.name : 'Rest & recover'}</h2>
        <p className="muted">
          {workout.name && workout.name !== 'Rest'
            ? 'No lifting today – get moving and enjoy it.'
            : 'Muscle is built while you recover. Keep moving lightly today – no lifting.'}
        </p>
      </div>

      <h2 className="section-title">Today's suggestions</h2>
      <ul className="suggestions">
        {workout.suggestions.map((s) => (
          <li key={s.title} className="card suggestion">
            <h3>{s.title}</h3>
            <p className="muted">{s.detail}</p>
          </li>
        ))}
      </ul>

      {next && next.type !== 'rest' && (
        <p className="next-up card">
          <span className="muted">Up next:</span> <strong>{next.name}</strong> – {next.focus}
        </p>
      )}

      <button type="button" className="btn btn-ghost btn-block edit-plan-btn" onClick={onEdit}>
        <Icon name="edit" size={18} /> Edit plan
      </button>
    </section>
  );
}
