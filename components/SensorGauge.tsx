"use client";
/**
 * Advanced SVG radial gauge — no emojis, Lucide-icon status badge.
 */

interface Props {
  value:    number;
  max:      number;
  warn:     number;
  critical: number;
  unit:     string;
  label:    string;
}

export default function SensorGauge({ value, max, warn, critical, unit, label }: Props) {
  const pct  = Math.min(1, Math.max(0, value / max));
  const R    = 50;
  const CX   = 62;
  const CY   = 66;
  const ARC  = 220;
  const START = 90 + (360 - ARC) / 2;

  function polar(deg: number, r: number) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
  }

  function arc(from: number, to: number, r: number) {
    if (Math.abs(to - from) < 0.01) return "";
    const s = polar(from, r), e = polar(to, r);
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${e.x} ${e.y}`;
  }

  const endAngle  = START + ARC * pct;
  const warnAngle = START + ARC * (warn     / max);
  const critAngle = START + ARC * (critical / max);

  const color =
    value >= critical ? "#f43f5e" :
    value >= warn     ? "#f59e0b" : "#10b981";

  const glowColor =
    value >= critical ? "rgba(244,63,94,0.25)"  :
    value >= warn     ? "rgba(245,158,11,0.18)" : "rgba(16,185,129,0.12)";

  const tw1 = polar(warnAngle, R + 9); const tw2 = polar(warnAngle, R - 3);
  const tc1 = polar(critAngle, R + 9); const tc2 = polar(critAngle, R - 3);
  const dot  = pct > 0.01 ? polar(endAngle, R) : null;

  const statusLabel =
    value >= critical ? "CRITICAL" :
    value >= warn     ? "WARNING"  : "NOMINAL";

  return (
    <div style={{
      background: "#0f172a",
      border: `1px solid ${value >= critical ? "#f43f5e66" : value >= warn ? "#f59e0b44" : "#1e293b"}`,
      borderRadius: 14,
      padding: "10px 6px 8px",
      minWidth: 116,
      flex: "0 0 auto",
      boxShadow: value >= critical ? `0 0 20px ${glowColor}` : "none",
      transition: "border-color 0.5s, box-shadow 0.5s",
    }}>
      <svg width={124} height={90} viewBox="0 0 124 90">
        {/* Glow bg */}
        <circle cx={CX} cy={CY} r={R - 6} fill={glowColor} />

        {/* Track segments */}
        <path d={arc(START, warnAngle, R)}
              fill="none" stroke="#1e3a2f" strokeWidth={8} strokeLinecap="round" />
        <path d={arc(warnAngle, critAngle, R)}
              fill="none" stroke="#3d2e00" strokeWidth={8} strokeLinecap="round" />
        <path d={arc(critAngle, START + ARC, R)}
              fill="none" stroke="#3d0f0f" strokeWidth={8} strokeLinecap="round" />

        {/* Value arc */}
        {pct > 0.01 && (
          <path d={arc(START, endAngle, R)}
                fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" />
        )}

        {/* Threshold ticks */}
        <line x1={tw1.x} y1={tw1.y} x2={tw2.x} y2={tw2.y} stroke="#f59e0b" strokeWidth={2} />
        <line x1={tc1.x} y1={tc1.y} x2={tc2.x} y2={tc2.y} stroke="#f43f5e" strokeWidth={2} />

        {/* Arc tip dot */}
        {dot && <circle cx={dot.x} cy={dot.y} r={4.5} fill={color} stroke="#0f172a" strokeWidth={2} />}

        {/* Centre value */}
        <text x={CX} y={CY + 2} textAnchor="middle"
              fill={color} fontSize={17} fontWeight={800} fontFamily="Inter,sans-serif">
          {value}
        </text>
        <text x={CX} y={CY + 15} textAnchor="middle"
              fill="#475569" fontSize={9} fontFamily="Inter,sans-serif">
          {unit}
        </text>
      </svg>

      {/* Status pill */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
        <span style={{
          display: "inline-block",
          background: `${color}22`,
          color,
          fontSize: "0.6rem",
          fontWeight: 700,
          letterSpacing: "0.08em",
          borderRadius: 4,
          padding: "2px 6px",
        }}>{statusLabel}</span>
        <p style={{
          fontSize: "0.65rem", color: "#64748b", textAlign: "center",
          fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase",
          marginTop: 1,
        }}>{label}</p>
      </div>
    </div>
  );
}
