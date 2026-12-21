import { useRef, useState } from 'react';
import { formatDate } from '../lib/store.js';

const W = 340;
const H = 180;
const PAD = { l: 40, r: 14, t: 14, b: 26 };

function niceTicks(min, max, count = 3) {
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    min -= d;
    max += d;
  }
  const span = max - min;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6));
  return { lo, hi, ticks };
}

const fmtVal = (v) =>
  v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : Number.isInteger(v) ? String(v) : v.toFixed(1);

/** Single-series line chart with a crosshair + tooltip on hover / tap. */
export default function ProgressChart({ points, unit, label }) {
  const [active, setActive] = useState(null);
  const svgRef = useRef(null);

  if (!points.length) return null;

  const times = points.map((p) => new Date(p.date + 'T00:00').getTime());
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const { lo, hi, ticks } = niceTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)));

  const x = (t) =>
    tMax === tMin ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((t - tMin) / (tMax - tMin)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);

  const coords = points.map((p, i) => ({ ...p, cx: x(times[i]), cy: y(p.value) }));
  const path = coords.map((c, i) => `${i ? 'L' : 'M'}${c.cx.toFixed(1)},${c.cy.toFixed(1)}`).join(' ');

  const pick = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    coords.forEach((c, i) => {
      if (Math.abs(c.cx - px) < Math.abs(coords[best].cx - px)) best = i;
    });
    setActive(best);
  };

  const a = active != null ? coords[active] : null;

  return (
    <figure className="viz-root chart">
      <div className="chart-plot">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${label} over time, ${points.length} sessions`}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="axis-label" x={PAD.l - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {fmtVal(t)}
              </text>
            </g>
          ))}
          <text className="axis-label" x={coords[0].cx} y={H - 6} textAnchor={coords.length > 1 ? 'start' : 'middle'}>
            {formatDate(points[0].date)}
          </text>
          {coords.length > 1 && (
            <text className="axis-label" x={coords[coords.length - 1].cx} y={H - 6} textAnchor="end">
              {formatDate(points[points.length - 1].date)}
            </text>
          )}

          {a && <line className="crosshair" x1={a.cx} x2={a.cx} y1={PAD.t} y2={H - PAD.b} />}
          {coords.length > 1 && <path className="series-line" d={path} />}
          {coords.map((c, i) => (
            <circle key={c.date} className={`series-dot ${i === active ? 'is-active' : ''}`} cx={c.cx} cy={c.cy} r={i === active ? 5.5 : 4} />
          ))}
          {/* Generous transparent hit area */}
          <rect x={PAD.l - 10} y={0} width={W - PAD.l - PAD.r + 20} height={H} fill="transparent" />
        </svg>

        {a && (
          <div
            className="chart-tooltip"
            style={{
              left: `${(a.cx / W) * 100}%`,
              top: `${(a.cy / H) * 100}%`,
              transform: `translate(${a.cx > W * 0.65 ? '-100%' : a.cx < W * 0.35 ? '0' : '-50%'}, ${a.cy < H * 0.5 ? '12px' : 'calc(-100% - 12px)'})`,
            }}
          >
            <span className="tt-date">{formatDate(a.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <span className="tt-value">
              {fmtVal(a.value)} {unit}
            </span>
            {a.detail && <span className="tt-detail">{a.detail}</span>}
          </div>
        )}
      </div>
      {points.length === 1 && <figcaption className="muted small">Log one more session to see a trend line.</figcaption>}
    </figure>
  );
}
