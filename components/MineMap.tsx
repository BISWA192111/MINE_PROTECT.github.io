"use client";
/**
 * Advanced SVG mine tunnel map — no emojis.
 * Shows ventilation airflow, support pillar markers, sensor nodes.
 */
import { Map } from "lucide-react";
import type { SensorSnapshot } from "@/lib/types";

interface Props { snapshots: SensorSnapshot[] }

// Mine layout positions (cx, cy) within 320x270 viewBox
const POSITIONS: Record<string, [number, number]> = {
  "S-01": [62,  135],
  "S-02": [160, 68],
  "S-03": [258, 135],
  "S-04": [160, 202],
  "S-05": [160, 135],
};

// Pillar positions
const PILLARS: [number, number][] = [
  [110, 135], [210, 135],
  [160, 101], [160, 169],
];

export default function MineMap({ snapshots }: Props) {
  const byId: Record<string, SensorSnapshot> = {};
  snapshots.forEach((s) => { byId[s.sensorId] = s; });

  const riskColors: Record<number, string> = { 0: "#10b981", 1: "#f59e0b", 2: "#f43f5e" };
  const riskLabels: Record<number, string> = { 0: "NOMINAL", 1: "WARN", 2: "CRIT" };

  return (
    <div style={{
      background: "#0f172a",
      border: "1px solid #1e293b",
      borderRadius: 14,
      padding: "12px 10px 8px",
    }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Map size={13} color="#64748b" strokeWidth={2} />
        <span style={{ fontSize: "0.65rem", color: "#64748b", fontWeight: 700,
                       letterSpacing: "0.1em", textTransform: "uppercase" }}>
          Mine Sensor Schematic
        </span>
        <span style={{ marginLeft: "auto", fontSize: "0.62rem", color: "#334155" }}>Top View</span>
      </div>

      <svg width="100%" viewBox="0 0 320 270" style={{ maxHeight: 210 }}>
        {/* Background gradient */}
        <defs>
          <radialGradient id="bgGrad" cx="50%" cy="50%" r="60%">
            <stop offset="0%"  stopColor="#0d1b2a" />
            <stop offset="100%" stopColor="#060c14" />
          </radialGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <rect x={0} y={0} width={320} height={270} rx={10} fill="url(#bgGrad)" />
        <rect x={0} y={0} width={320} height={270} rx={10}
              fill="none" stroke="#1e293b" strokeWidth={1} />

        {/* Grid pattern */}
        {Array.from({ length: 7 }, (_, i) => (
          <line key={`gh${i}`} x1={0} y1={i * 40} x2={320} y2={i * 40}
                stroke="#0d1b2a" strokeWidth={0.5} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`gv${i}`} x1={i * 40} y1={0} x2={i * 40} y2={270}
                stroke="#0d1b2a" strokeWidth={0.5} />
        ))}

        {/* Tunnel body — horizontal */}
        <rect x={40} y={118} width={240} height={34} rx={5} fill="#0f2540" stroke="#1e3a5a" strokeWidth={1} />
        {/* Tunnel body — vertical */}
        <rect x={143} y={46} width={34} height={178} rx={5} fill="#0f2540" stroke="#1e3a5a" strokeWidth={1} />

        {/* Centre cross junction highlight */}
        <ellipse cx={160} cy={135} rx={22} ry={22} fill="#152035" stroke="#1e3a5a" strokeWidth={1} />

        {/* Airflow arrows (ventilation) */}
        {[
          { x1:50, y1:135, x2:90, y2:135 },
          { x1:230, y1:135, x2:270, y2:135 },
          { x1:160, y1:56, x2:160, y2:90 },
          { x1:160, y1:180, x2:160, y2:214 },
        ].map((l, i) => (
          <g key={i}>
            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                  stroke="#1e4a8a" strokeWidth={1.2} strokeDasharray="4 3" />
            <polygon
              points={[
                l.x1 < l.x2 ? `${l.x2},${l.y1} ${l.x2-6},${l.y1-3} ${l.x2-6},${l.y1+3}` :
                l.y1 < l.y2 ? `${l.x1},${l.y2} ${l.x1-3},${l.y2-6} ${l.x1+3},${l.y2-6}` : "",
              ].join(" ")}
              fill="#1e4a8a"
            />
          </g>
        ))}

        {/* Rail tracks */}
        <line x1={42} y1={129} x2={142} y2={129} stroke="#2d4a6a" strokeWidth={1} />
        <line x1={42} y1={141} x2={142} y2={141} stroke="#2d4a6a" strokeWidth={1} />
        <line x1={178} y1={129} x2={278} y2={129} stroke="#2d4a6a" strokeWidth={1} />
        <line x1={178} y1={141} x2={278} y2={141} stroke="#2d4a6a" strokeWidth={1} />

        {/* Rail sleepers */}
        {[60, 80, 100, 190, 210, 230, 250].map((x) => (
          <line key={x} x1={x} y1={127} x2={x} y2={143} stroke="#1e3a5a" strokeWidth={1.5} />
        ))}
        {[65, 85, 105, 125, 155, 175, 195, 215].map((y) => (
          <line key={y} x1={147} y1={y} x2={163} y2={y} stroke="#1e3a5a" strokeWidth={1.5} />
        ))}

        {/* Support pillars */}
        {PILLARS.map(([px, py], i) => (
          <rect key={i} x={px - 6} y={py - 6} width={12} height={12}
                rx={2} fill="#1e3a5a" stroke="#2d4a6a" strokeWidth={1} />
        ))}

        {/* Sensor nodes */}
        {Object.entries(POSITIONS).map(([id, [cx, cy]]) => {
          const s   = byId[id];
          const lbl = s?.label ?? 0;
          const clr = riskColors[lbl] ?? "#64748b";
          const cls = riskLabels[lbl] ?? "?";
          const isCrit = lbl === 2;
          const isWarn = lbl === 1;

          return (
            <g key={id} filter={isCrit ? "url(#glow)" : undefined}>
              {/* Pulse rings */}
              {(isCrit || isWarn) && (
                <circle cx={cx} cy={cy} r={0} fill="none" stroke={clr} strokeWidth={1.5}>
                  <animate attributeName="r" values="12;24;12" dur={isCrit ? "1s" : "1.8s"}
                           repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.7;0;0.7" dur={isCrit ? "1s" : "1.8s"}
                           repeatCount="indefinite" />
                </circle>
              )}

              {/* Node body */}
              <circle cx={cx} cy={cy} r={13} fill={`${clr}22`} stroke={clr} strokeWidth={1.8} />
              <circle cx={cx} cy={cy} r={7}  fill={clr} />

              {/* ID label */}
              <text x={cx} y={cy + 0.5} textAnchor="middle" dominantBaseline="middle"
                    fill="#fff" fontSize={7} fontWeight={800} fontFamily="Inter,sans-serif">
                {id.replace("S-", "")}
              </text>

              {/* Status label */}
              <text x={cx} y={cy + 22} textAnchor="middle"
                    fill={clr} fontSize={7.5} fontWeight={700} fontFamily="Inter,sans-serif">
                {id}
              </text>
              <text x={cx} y={cy + 31} textAnchor="middle"
                    fill={clr} fontSize={6.5} fontFamily="Inter,sans-serif">
                {cls}
              </text>

              {/* Risk score badge */}
              {s && (
                <g>
                  <rect x={cx - 11} y={cy - 27} width={22} height={10} rx={2}
                        fill="#0f172a" stroke={clr} strokeWidth={0.8} />
                  <text x={cx} y={cy - 20} textAnchor="middle"
                        fill={clr} fontSize={6.5} fontWeight={700} fontFamily="Inter,sans-serif">
                    {s.riskScore}%
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Legend */}
        <rect x={4} y={250} width={130} height={16} rx={4} fill="#060c14" />
        {([["#10b981","Nominal"],["#f59e0b","Warning"],["#f43f5e","Critical"]] as [string,string][]).map(
          ([c, l], i) => (
            <g key={l} transform={`translate(${8 + i * 44}, 252)`}>
              <circle cx={5} cy={5} r={4} fill={c} />
              <text x={12} y={9} fill="#475569" fontSize={7} fontFamily="Inter,sans-serif">{l}</text>
            </g>
          )
        )}

        {/* Compass */}
        <text x={302} y={20} textAnchor="middle" fill="#334155" fontSize={9}
              fontWeight={700} fontFamily="Inter,sans-serif">N</text>
        <line x1={302} y1={22} x2={302} y2={34} stroke="#334155" strokeWidth={1} />
      </svg>
    </div>
  );
}
