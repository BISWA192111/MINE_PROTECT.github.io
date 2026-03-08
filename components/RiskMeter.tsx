"use client";
/**
 * Advanced circular risk meter — no emojis, pulse ring on critical.
 */
import { AlertTriangle, CheckCircle, ShieldAlert } from "lucide-react";

interface Props {
  riskScore: number;
  label:     string;
  color:     string;
  icon:      string;   // kept for API compat but unused visually
}

const StatusIcon = ({ label, color }: { label: string; color: string }) => {
  const size = 18;
  if (label === "Critical") return <ShieldAlert size={size} color={color} strokeWidth={2.5} />;
  if (label === "Warning")  return <AlertTriangle size={size} color={color} strokeWidth={2.5} />;
  return <CheckCircle size={size} color={color} strokeWidth={2.5} />;
};

export default function RiskMeter({ riskScore, label, color }: Props) {
  const pct  = Math.min(1, riskScore / 100);
  const R    = 70;
  const CX   = 88;
  const CY   = 88;
  const START = 135;
  const SWEEP = 270;

  function polar(deg: number) {
    const r = ((deg - 90) * Math.PI) / 180;
    return { x: CX + R * Math.cos(r), y: CY + R * Math.sin(r) };
  }
  function arc(from: number, to: number) {
    if (Math.abs(to - from) < 0.01) return "";
    const s = polar(from), e = polar(to);
    return `M ${s.x} ${s.y} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${e.x} ${e.y}`;
  }

  const end  = START + SWEEP * pct;
  const w35  = START + SWEEP * 0.35;
  const w65  = START + SWEEP * 0.65;
  const glow = label === "Critical" ? `0 0 28px ${color}55` : "none";

  // Segment tick marks
  const ticks = [0, 25, 50, 75, 100].map((v) => {
    const d = START + SWEEP * (v / 100);
    const o = polar(d), i = polar(d);
    const ro = R + 12, ri = R + 6;
    const ox = CX + ro * Math.cos(((d - 90) * Math.PI) / 180);
    const oy = CY + ro * Math.sin(((d - 90) * Math.PI) / 180);
    const ix = CX + ri * Math.cos(((d - 90) * Math.PI) / 180);
    const iy = CY + ri * Math.sin(((d - 90) * Math.PI) / 180);
    void o; void i;
    return { ox, oy, ix, iy, v };
  });

  return (
    <div style={{
      background: "#0f172a",
      border: `1px solid ${color}44`,
      borderRadius: 16,
      padding: "14px 12px 10px",
      minWidth: 196,
      boxShadow: glow,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 6,
      transition: "box-shadow 0.5s",
    }}>
      <p style={{ fontSize: "0.65rem", color: "#475569", fontWeight: 700,
                  letterSpacing: "0.1em", textTransform: "uppercase" }}>
        Collapse Risk Index
      </p>
      <svg width={176} height={176} viewBox="0 0 176 176">
        {/* Inner glow circle */}
        <circle cx={CX} cy={CY} r={R - 20} fill={`${color}0d`} />

        {/* Zone track */}
        <path d={arc(START, w35)}       fill="none" stroke="#0d2818" strokeWidth={12} />
        <path d={arc(w35, w65)}         fill="none" stroke="#2a1e00" strokeWidth={12} />
        <path d={arc(w65, START+SWEEP)} fill="none" stroke="#2a0808" strokeWidth={12} />

        {/* Track outline */}
        <path d={arc(START, START + SWEEP)}
              fill="none" stroke="#1e293b" strokeWidth={14} strokeLinecap="round" />
        <path d={arc(START, w35)}       fill="none" stroke="#0d2818" strokeWidth={12} strokeLinecap="round" />
        <path d={arc(w35, w65)}         fill="none" stroke="#2a1e00" strokeWidth={12} strokeLinecap="round" />
        <path d={arc(w65, START+SWEEP)} fill="none" stroke="#2a0808" strokeWidth={12} strokeLinecap="round" />

        {/* Value fill */}
        {pct > 0.005 && (
          <path d={arc(START, end)}
                fill="none" stroke={color} strokeWidth={12} strokeLinecap="round" />
        )}

        {/* Tick marks at 0/25/50/75/100 */}
        {ticks.map(({ ox, oy, ix, iy, v }) => (
          <g key={v}>
            <line x1={ix} y1={iy} x2={ox} y2={oy} stroke="#334155" strokeWidth={1.5} />
            <text
              x={CX + (R + 22) * Math.cos(((START + SWEEP * v / 100 - 90) * Math.PI) / 180)}
              y={CY + (R + 22) * Math.sin(((START + SWEEP * v / 100 - 90) * Math.PI) / 180)}
              textAnchor="middle" dominantBaseline="middle"
              fill="#334155" fontSize={7} fontFamily="Inter,sans-serif"
            >
              {v}
            </text>
          </g>
        ))}

        {/* Arc tip dot */}
        {pct > 0.01 && (() => {
          const d = polar(end);
          return <circle cx={d.x} cy={d.y} r={6} fill={color} stroke="#0f172a" strokeWidth={2} />;
        })()}

        {/* Score text */}
        <text x={CX} y={CY - 8} textAnchor="middle"
              fill={color} fontSize={34} fontWeight={900} fontFamily="Inter,sans-serif">
          {riskScore}%
        </text>
        <text x={CX} y={CY + 14} textAnchor="middle"
              fill={color} fontSize={11} fontWeight={700} letterSpacing="0.08em"
              fontFamily="Inter,sans-serif">
          {label.toUpperCase()}
        </text>
        {/* Low / High */}
        <text x={22}  y={158} fill="#334155" fontSize={8} fontFamily="Inter,sans-serif">LOW</text>
        <text x={142} y={158} fill="#334155" fontSize={8} fontFamily="Inter,sans-serif">HIGH</text>
      </svg>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <StatusIcon label={label} color={color} />
        <span style={{ color, fontSize: "0.8rem", fontWeight: 700 }}>{label}</span>
      </div>
    </div>
  );
}
