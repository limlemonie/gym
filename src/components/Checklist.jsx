import { useState } from 'react';
import { Icon } from './Icon.jsx';

export default function Checklist({ title, icon, minutes, items, checked, onToggle }) {
  const done = items.filter((_, i) => checked[i]).length;
  const complete = items.length > 0 && done === items.length;
  const [open, setOpen] = useState(!complete);

  if (!items.length) return null;

  return (
    <div className={`card checklist ${complete ? 'is-complete' : ''}`}>
      <button className="checklist-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="checklist-title">
          <Icon name={icon} size={18} />
          {title}
          {minutes ? <span className="chip">{minutes} min</span> : null}
        </span>
        <span className="checklist-count">
          {complete ? <Icon name="check" size={18} /> : `${done}/${items.length}`}
          <Icon name="chevron" size={16} className={`chev ${open ? 'is-open' : ''}`} />
        </span>
      </button>
      {open && (
        <ul className="checklist-items">
          {items.map((item, i) => (
            <li key={i}>
              <label className={`check-row ${checked[i] ? 'is-checked' : ''}`}>
                <input type="checkbox" checked={!!checked[i]} onChange={() => onToggle(i)} />
                <span className="box" aria-hidden="true">
                  <Icon name="check" size={14} strokeWidth={3} />
                </span>
                <span>{item}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
