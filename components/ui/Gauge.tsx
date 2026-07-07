import { cn } from "@/lib/utils";

/**
 * Analog VU-style score dial — engraved ticks, a glowing phosphor arc, and a
 * tabular-mono readout. NOT a flat progress ring. Low scores bleed toward oxide
 * so a weak verdict reads warm/rust rather than alarm-red.
 */
const TAU = Math.PI * 2;
const START = 0.75 * TAU; // 270° — bottom-left
const SWEEP = 0.75 * TAU; // 270° clockwise to bottom-right

// Round to fixed precision so server and client render byte-identical SVG
// (avoids float-drift hydration mismatches from the trig below).
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function polar(cx: number, cy: number, r: number, a: number) {
  return { x: r3(cx + r * Math.cos(a)), y: r3(cy + r * Math.sin(a)) };
}

function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p0 = polar(cx, cy, r, a0);
  const p1 = polar(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
}

export function Gauge({
  value,
  max = 10,
  size = 132,
  label,
  className,
}: {
  value: number;
  max?: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const ratio = Math.max(0, Math.min(1, value / max));
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 12;
  const end = START + SWEEP * ratio;
  const color = ratio >= 0.5 ? "var(--color-phosphor)" : "var(--color-oxide)";

  const ticks = Array.from({ length: 11 }, (_, i) => {
    const a = START + (SWEEP * i) / 10;
    const inner = polar(cx, cy, r - 5, a);
    const outer = polar(cx, cy, r + 1, a);
    return { i, ...{ x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y } };
  });

  return (
    <div className={cn("relative inline-grid place-items-center", className)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        {/* engraved track */}
        <path
          d={arcPath(cx, cy, r, START, START + SWEEP)}
          fill="none"
          stroke="#000"
          strokeWidth={7}
          strokeLinecap="butt"
        />
        <path
          d={arcPath(cx, cy, r, START, START + SWEEP)}
          fill="none"
          stroke="var(--color-well)"
          strokeWidth={5}
        />
        {/* lit value arc */}
        {ratio > 0 && (
          <path
            d={arcPath(cx, cy, r, START, end)}
            fill="none"
            stroke={color}
            strokeWidth={5}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${color})` }}
          />
        )}
        {/* ticks */}
        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke="#000"
            strokeWidth={1}
            opacity={0.8}
          />
        ))}
      </svg>
      <div className="absolute flex flex-col items-center">
        <span
          className="numerals leading-none text-paper"
          style={{ fontSize: size * 0.26 }}
        >
          {Number.isInteger(value) ? value : value.toFixed(1)}
        </span>
        {label && <span className="label mt-1">{label}</span>}
      </div>
    </div>
  );
}
