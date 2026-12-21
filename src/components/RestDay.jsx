import { DAY_KEYS } from '../lib/store.js';
import Mascot from './Mascot.jsx';

export default function RestDay({ workout, program, today }) {
  const tomorrowKey = DAY_KEYS[(today.getDay() + 1) % 7];
  const next = program.workouts[program.schedule[tomorrowKey]];

  return (
    <section className="rest-day">
      <div className="card rest-hero">
        <div className="rest-icon">
          <Mascot size={72} mood="sleepy" />
        </div>
        <h2>Rest &amp; recover</h2>
        <p className="muted">
          Muscle is built while you recover. Keep moving lightly today – no lifting.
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
    </section>
  );
}
