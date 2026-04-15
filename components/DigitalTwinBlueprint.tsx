"use client";

import { useMemo } from "react";
import type { HistoryPoint, SensorSnapshot } from "@/lib/types";
import { SENSOR_POSITIONS } from "@/lib/sensorSim";

interface Props {
  snapshots: SensorSnapshot[];
  historyBySensor?: Record<string, HistoryPoint[]>;
  selectedSid?: string;
  onSelect?: (sensorId: string) => void;
}

function chipForRisk(risk: number) {
  if (risk >= 70) return { border: "#7f1d1d", bg: "#2b1013" };
  if (risk >= 40) return { border: "#713f12", bg: "#2a1c0f" };
  return { border: "#134e4a", bg: "#0f2320" };
}

function sparklinePath(values: number[], width = 150, height = 44): string {
  if (!values.length) return "";
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = Math.max(max - min, 1);

  return values
    .map((v, idx) => {
      const x = (idx / Math.max(values.length - 1, 1)) * width;
      const y = height - ((v - min) / range) * height;
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function riskColor(label: number): string {
  if (label >= 2) return "#f43f5e";
  if (label >= 1) return "#f59e0b";
  return "#10b981";
}

export default function DigitalTwinBlueprint({ snapshots, historyBySensor = {}, selectedSid, onSelect }: Props) {

  const orderedSensors = useMemo(() => {
    const ranked = [...snapshots].sort((a, b) => b.riskScore - a.riskScore);
    const selected = ranked.find((s) => s.sensorId === selectedSid);
    if (selected) return [selected, ...ranked.filter((s) => s.sensorId !== selected.sensorId)];
    return ranked;
  }, [snapshots, selectedSid]);

  const modelSensor = orderedSensors[0] ?? null;

  // Build lookup for sensor data by ID
  const sensorById = useMemo(() => {
    const map: Record<string, SensorSnapshot> = {};
    snapshots.forEach(s => { map[s.sensorId] = s; });
    return map;
  }, [snapshots]);

  // Check if any sensor is critical for evacuation highlight
  const hasCritical = snapshots.some(s => s.label === 2);

  return (
    <div
      style={{
        background: "linear-gradient(180deg,#071321,#08192a)",
        border: "1px solid #1e3a5f",
        borderRadius: 14,
        padding: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <div>
          <div style={{ color: "#7dd3fc", fontWeight: 700, fontSize: "0.82rem", letterSpacing: "0.06em" }}>
            SAONER MINE NO.1 — DIGITAL TWIN
          </div>
          <div style={{ color: "#5f7f9e", fontSize: "0.68rem" }}>WCL Nagpur · Live sensor overlays on engineering blueprint · DGMS Compliant</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {orderedSensors.map((s) => {
            const chip = chipForRisk(s.riskScore);
            const isGas = s.sensorId.startsWith("G-");
            return (
              <button
                key={s.sensorId}
                onClick={() => onSelect?.(s.sensorId)}
                style={{
                  border: `1px solid ${selectedSid === s.sensorId ? s.color : chip.border}`,
                  background: chip.bg,
                  color: selectedSid === s.sensorId ? s.color : "#9fb3c8",
                  borderRadius: 999,
                  fontSize: "0.66rem",
                  padding: "3px 10px",
                  cursor: "pointer",
                }}
              >
                {isGas ? "🔥" : "📡"} {s.sensorId} {s.riskScore}%
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 12,
          alignItems: "start",
        }}
      >
        {/* ── INLINE BLUEPRINT SVG WITH LIVE SENSOR OVERLAYS ─────────── */}
        <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: "1px solid #1e3a5f", minHeight: 560 }}>
          <svg width="100%" viewBox="0 0 960 700" xmlns="http://www.w3.org/2000/svg" role="img" style={{ display: "block", background: "#091525" }}>
            <title>Saoner Mine No.1 — Live Digital Twin</title>

            {/* ── DEFS ──────────────────────────────────────── */}
            <defs>
              <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </marker>
              <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#0d2240" strokeWidth="0.5"/>
              </pattern>
              <pattern id="grid100" width="100" height="100" patternUnits="userSpaceOnUse">
                <rect width="100" height="100" fill="url(#grid)"/>
                <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#122a4a" strokeWidth="1"/>
              </pattern>
              <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="#1e4a7a" strokeWidth="2"/>
              </pattern>
              {/* Sensor glow filter */}
              <filter id="sensorGlow">
                <feGaussianBlur stdDeviation="4" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="critGlow">
                <feGaussianBlur stdDeviation="6" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>

            {/* Background grid */}
            <rect width="960" height="700" fill="#091525"/>
            <rect width="960" height="700" fill="url(#grid100)"/>

            {/* ── SURFACE LINE ──────────────────────────────── */}
            <line x1="60" y1="165" x2="780" y2="165" stroke="#2a6496" strokeWidth="1.5" strokeDasharray="8 4"/>
            <text x="66" y="158" fontSize="9" fill="#4a8ab5" letterSpacing="2">SURFACE</text>

            {/* ── SURFACE SUBSTATION ────────────────────────── */}
            <g>
              <rect x="28" y="100" width="46" height="46" rx="3" fill="#0d1f3c" stroke="#e53935" strokeWidth="1.2"/>
              <text x="51" y="115" textAnchor="middle" fontSize="8" fill="#ef9a9a">⚡</text>
              <rect x="34" y="119" width="34" height="20" rx="2" fill="#1a0a0a" stroke="#c62828" strokeWidth="0.8"/>
              <text x="51" y="131" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/S</text>
              <text x="51" y="156" textAnchor="middle" fontSize="8" fill="#78a8cc">Surface S/s</text>
            </g>

            {/* ── POULTRY FARM ──────────────────────────────── */}
            <rect x="95" y="130" width="58" height="26" rx="2" fill="none" stroke="#1e3d5c" strokeWidth="0.8" strokeDasharray="3 2"/>
            <text x="124" y="144" textAnchor="middle" fontSize="8" fill="#4a7a9b">POULTRY</text>
            <text x="124" y="154" textAnchor="middle" fontSize="8" fill="#4a7a9b">FARM</text>

            {/* ── BOREHOLES ─────────────────────────────────── */}
            <line x1="82" y1="165" x2="82" y2="580" stroke="#2a6496" strokeWidth="2" strokeDasharray="4 3"/>
            <text x="70" y="370" textAnchor="middle" fontSize="7.5" fill="#4a8ab5" transform="rotate(-90,70,370)">Through Bore Hole 8&quot;</text>
            <line x1="108" y1="165" x2="108" y2="440" stroke="#2a6496" strokeWidth="1.5" strokeDasharray="4 3"/>
            <text x="96" y="305" textAnchor="middle" fontSize="7.5" fill="#4a8ab5" transform="rotate(-90,96,305)">Through Bore Hole 6&quot;</text>

            {/* ── BORJHON NALLAH ────────────────────────────── */}
            <path d="M 155 135 Q 160 150 158 165" fill="none" stroke="#1e4a7a" strokeWidth="1" strokeDasharray="2 2"/>
            <text x="160" y="132" fontSize="8" fill="#4a7a9b">Borjhon</text>
            <text x="160" y="142" fontSize="8" fill="#4a7a9b">Nallah</text>

            {/* ── GUPTA DHABA ──────────────────────────────── */}
            <text x="200" y="155" fontSize="8" fill="#4a7a9b">Gupta Dhaba</text>

            {/* ── WATER FILTER / PUMP SUMP ─────────────────── */}
            <rect x="238" y="130" width="62" height="28" rx="3" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1"/>
            <text x="269" y="141" textAnchor="middle" fontSize="7" fill="#81d4fa">Water Filter</text>
            <text x="269" y="151" textAnchor="middle" fontSize="7" fill="#81d4fa">Pump Sump</text>

            {/* ── SURFACE C.H.P. ───────────────────────────── */}
            <rect x="290" y="105" width="50" height="32" rx="3" fill="#0d1f3c" stroke="#ffd54f" strokeWidth="1"/>
            <text x="315" y="119" textAnchor="middle" fontSize="8" fill="#ffe082">Surface</text>
            <text x="315" y="130" textAnchor="middle" fontSize="8" fill="#ffe082">C.H.P.</text>

            {/* ── SURFACE HAULAGE + MAN RIDER ──────────────── */}
            <rect x="382" y="76" width="56" height="30" rx="3" fill="#0d1f3c" stroke="#26c6da" strokeWidth="1"/>
            <text x="410" y="90" textAnchor="middle" fontSize="8" fill="#80deea">Surface</text>
            <text x="410" y="101" textAnchor="middle" fontSize="8" fill="#80deea">Haulage</text>
            <line x1="410" y1="106" x2="410" y2="165" stroke="#ff8f00" strokeWidth="2.5" strokeDasharray="6 3"/>
            <circle cx="410" cy="108" r="8" fill="#ff8f00" opacity="0.2"/>
            <circle cx="410" cy="108" r="4" fill="#ff8f00"/>
            <text x="425" y="112" fontSize="8" fill="#ffcc80">Man Rider</text>

            {/* ── INCLINES ─────────────────────────────────── */}
            <line x1="316" y1="137" x2="316" y2="165" stroke="#4dd0e1" strokeWidth="1.5"/>
            <line x1="330" y1="137" x2="330" y2="165" stroke="#4dd0e1" strokeWidth="1.5"/>
            <text x="323" y="185" textAnchor="middle" fontSize="7.5" fill="#80deea">Incline</text>
            <text x="323" y="194" textAnchor="middle" fontSize="7.5" fill="#80deea">2</text>
            <line x1="380" y1="137" x2="380" y2="165" stroke="#4dd0e1" strokeWidth="1.5"/>
            <line x1="394" y1="137" x2="394" y2="165" stroke="#4dd0e1" strokeWidth="1.5"/>
            <text x="387" y="185" textAnchor="middle" fontSize="7.5" fill="#80deea">Incline</text>
            <text x="387" y="194" textAnchor="middle" fontSize="7.5" fill="#80deea">1</text>

            {/* ── TB-1 & TB-2 ──────────────────────────────── */}
            <line x1="380" y1="165" x2="316" y2="380" stroke="#4dd0e1" strokeWidth="2"/>
            <line x1="394" y1="165" x2="330" y2="380" stroke="#4dd0e1" strokeWidth="2"/>
            <rect x="348" y="225" width="28" height="16" rx="2" fill="#0d1f3c" stroke="#4dd0e1" strokeWidth="0.8"/>
            <text x="362" y="236" textAnchor="middle" fontSize="8" fill="#80deea">TB-1</text>
            <line x1="316" y1="165" x2="270" y2="350" stroke="#4dd0e1" strokeWidth="2"/>
            <line x1="330" y1="165" x2="284" y2="350" stroke="#4dd0e1" strokeWidth="2"/>
            <rect x="288" y="245" width="28" height="16" rx="2" fill="#0d1f3c" stroke="#4dd0e1" strokeWidth="0.8"/>
            <text x="302" y="256" textAnchor="middle" fontSize="8" fill="#80deea">TB-2</text>
            <line x1="268" y1="165" x2="268" y2="350" stroke="#2a6496" strokeWidth="1.5" strokeDasharray="4 3"/>
            <text x="255" y="258" textAnchor="middle" fontSize="7" fill="#4a8ab5" transform="rotate(-90,255,258)">Bore Hole 4&quot;</text>

            {/* ── 5 DIP LEVEL ──────────────────────────────── */}
            <line x1="130" y1="380" x2="600" y2="380" stroke="#29b6f6" strokeWidth="2"/>
            <text x="138" y="372" fontSize="8" fill="#81d4fa">5 Dip</text>
            <text x="148" y="364" fontSize="8" fill="#80deea">28L Haulage</text>
            <text x="526" y="372" fontSize="8" fill="#80deea">0 Dip/31L</text>

            {/* ── CONVEYOR BELTS ────────────────────────────── */}
            <line x1="200" y1="490" x2="490" y2="490" stroke="#e0e0e0" strokeWidth="5"/>
            <line x1="200" y1="490" x2="490" y2="490" stroke="#0d1f3c" strokeWidth="3" strokeDasharray="12 4"/>
            <text x="290" y="483" textAnchor="middle" fontSize="8" fill="#bdbdbd">46L(I) Belt</text>
            <text x="230" y="502" fontSize="8" fill="#bdbdbd">26 Dip-Belt</text>
            <line x1="350" y1="490" x2="600" y2="490" stroke="#e0e0e0" strokeWidth="5"/>
            <line x1="350" y1="490" x2="600" y2="490" stroke="#0d1f3c" strokeWidth="3" strokeDasharray="12 4"/>
            <text x="480" y="483" textAnchor="middle" fontSize="8" fill="#bdbdbd">46L(II) Belt</text>
            <line x1="610" y1="590" x2="880" y2="590" stroke="#e0e0e0" strokeWidth="5"/>
            <line x1="610" y1="590" x2="880" y2="590" stroke="#0d1f3c" strokeWidth="3" strokeDasharray="12 4"/>
            <text x="740" y="583" textAnchor="middle" fontSize="8" fill="#bdbdbd">50L(I) Belt</text>
            <line x1="610" y1="615" x2="880" y2="615" stroke="#9e9e9e" strokeWidth="4"/>
            <line x1="610" y1="615" x2="880" y2="615" stroke="#0d1f3c" strokeWidth="2" strokeDasharray="10 4"/>
            <text x="740" y="630" textAnchor="middle" fontSize="8" fill="#9e9e9e">50L(II) Belt</text>

            {/* ── HAULAGE LINES ─────────────────────────────── */}
            <line x1="200" y1="456" x2="600" y2="456" stroke="#43a047" strokeWidth="1.5" strokeDasharray="8 3"/>
            <text x="370" y="448" textAnchor="middle" fontSize="8" fill="#81c784">44L(I) Haulage</text>
            <line x1="430" y1="456" x2="625" y2="456" stroke="#43a047" strokeWidth="1.5" strokeDasharray="8 3"/>
            <line x1="620" y1="380" x2="695" y2="456" stroke="#43a047" strokeWidth="1.5" strokeDasharray="8 3"/>
            <text x="666" y="412" fontSize="8" fill="#81c784">71D</text>
            <text x="666" y="422" fontSize="8" fill="#81c784">Haulage</text>
            <line x1="625" y1="420" x2="695" y2="490" stroke="#43a047" strokeWidth="1.5" strokeDasharray="8 3"/>
            <text x="643" y="444" fontSize="8" fill="#81c784">45L Cut</text>
            <text x="643" y="454" fontSize="8" fill="#81c784">Haulage</text>
            <text x="725" y="495" fontSize="8" fill="#81c784">61R</text>
            <line x1="700" y1="540" x2="880" y2="540" stroke="#43a047" strokeWidth="1.5" strokeDasharray="8 3"/>
            <text x="780" y="533" textAnchor="middle" fontSize="8" fill="#81c784">49L(I)D Haulage</text>

            {/* ── VERTICAL CONNECTIONS ──────────────────────── */}
            <line x1="200" y1="380" x2="200" y2="456" stroke="#29b6f6" strokeWidth="1.5"/>
            <line x1="200" y1="456" x2="200" y2="490" stroke="#29b6f6" strokeWidth="1.5"/>
            <text x="160" y="422" fontSize="8" fill="#81d4fa">44L/5 dip</text>

            {/* ── PUMPS ─────────────────────────────────────── */}
            <circle cx="230" cy="400" r="9" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.5"/>
            <circle cx="230" cy="400" r="4" fill="#29b6f6" opacity="0.6"/>
            <text x="230" y="418" textAnchor="middle" fontSize="7.5" fill="#81d4fa">4D/31L</text>
            <text x="230" y="426" textAnchor="middle" fontSize="7.5" fill="#81d4fa">Pump</text>
            <circle cx="258" cy="400" r="9" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.5"/>
            <circle cx="258" cy="400" r="4" fill="#29b6f6" opacity="0.6"/>
            <text x="258" y="418" textAnchor="middle" fontSize="7.5" fill="#81d4fa">3D/31L</text>
            <text x="258" y="426" textAnchor="middle" fontSize="7.5" fill="#81d4fa">Pump</text>
            <circle cx="140" cy="530" r="9" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.5"/>
            <circle cx="140" cy="530" r="4" fill="#29b6f6" opacity="0.6"/>
            <text x="140" y="548" textAnchor="middle" fontSize="7.5" fill="#81d4fa">8D/47L</text>
            <text x="140" y="556" textAnchor="middle" fontSize="7.5" fill="#81d4fa">Pump</text>
            <circle cx="110" cy="568" r="9" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.5"/>
            <circle cx="110" cy="568" r="4" fill="#29b6f6" opacity="0.6"/>
            <text x="110" y="586" textAnchor="middle" fontSize="7.5" fill="#81d4fa">HIO-44L</text>
            <text x="110" y="594" textAnchor="middle" fontSize="7.5" fill="#81d4fa">Pump</text>
            <circle cx="720" cy="508" r="8" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.5"/>
            <circle cx="720" cy="508" r="3.5" fill="#29b6f6" opacity="0.6"/>
            <text x="720" y="524" textAnchor="middle" fontSize="7" fill="#81d4fa">81 Dip</text>
            <text x="720" y="533" textAnchor="middle" fontSize="7" fill="#81d4fa">RSMQ-3</text>

            {/* ── SUBSTATIONS ──────────────────────────────── */}
            <g><rect x="155" y="444" width="32" height="22" rx="2" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/><text x="171" y="458" textAnchor="middle" fontSize="8" fill="#ef9a9a">45L</text><text x="171" y="467" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/s</text></g>
            <g><rect x="308" y="478" width="32" height="22" rx="2" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/><text x="324" y="492" textAnchor="middle" fontSize="8" fill="#ef9a9a">36R</text><text x="324" y="501" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/s</text></g>
            <g><rect x="500" y="478" width="32" height="22" rx="2" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/><text x="516" y="492" textAnchor="middle" fontSize="8" fill="#ef9a9a">69R</text><text x="516" y="501" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/s</text></g>
            <g><rect x="678" y="404" width="32" height="22" rx="2" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/><text x="694" y="418" textAnchor="middle" fontSize="8" fill="#ef9a9a">39R</text><text x="694" y="427" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/s</text></g>
            <g><rect x="668" y="578" width="32" height="22" rx="2" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/><text x="684" y="592" textAnchor="middle" fontSize="8" fill="#ef9a9a">83R</text><text x="684" y="601" textAnchor="middle" fontSize="7" fill="#ef9a9a">S/s</text></g>

            {/* ── BUNKERS ──────────────────────────────────── */}
            <rect x="620" y="370" width="30" height="30" rx="2" fill="url(#hatch)" stroke="#ffd54f" strokeWidth="1"/>
            <text x="635" y="367" textAnchor="middle" fontSize="7.5" fill="#ffe082">61R Belt</text>
            <rect x="610" y="408" width="28" height="24" rx="2" fill="url(#hatch)" stroke="#ffd54f" strokeWidth="1"/>
            <text x="624" y="446" textAnchor="middle" fontSize="7.5" fill="#ffe082">45L Belt</text>
            <rect x="598" y="528" width="24" height="24" rx="2" fill="url(#hatch)" stroke="#ffd54f" strokeWidth="1"/>
            <text x="610" y="546" textAnchor="middle" fontSize="7" fill="#ffe082">720</text>

            {/* ── LHDs ─────────────────────────────────────── */}
            <g>
              <rect x="650" y="300" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <text x="651" y="298" fontSize="7" fill="#aed581">LHD</text>
              <rect x="680" y="295" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="710" y="305" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="680" y="320" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
            </g>
            <g>
              <rect x="800" y="548" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="828" y="548" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="856" y="548" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="812" y="570" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="840" y="570" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <rect x="868" y="570" width="22" height="14" rx="2" fill="#33691e" stroke="#8bc34a" strokeWidth="0.8"/>
              <text x="840" y="598" textAnchor="middle" fontSize="7" fill="#aed581">LHD Group 82 Dip / MLA-2</text>
            </g>

            {/* ── DEEP LEVEL ───────────────────────────────── */}
            <line x1="625" y1="432" x2="610" y2="540" stroke="#4dd0e1" strokeWidth="1.5"/>
            <line x1="648" y1="432" x2="634" y2="540" stroke="#4dd0e1" strokeWidth="1.5"/>
            <line x1="600" y1="490" x2="600" y2="552" stroke="#29b6f6" strokeWidth="1.5"/>
            <line x1="770" y1="508" x2="800" y2="548" stroke="#29b6f6" strokeWidth="1"/>
            <text x="790" y="524" fontSize="7" fill="#81d4fa">82 Dip</text>
            <text x="788" y="533" fontSize="7" fill="#81d4fa">MLA-2</text>

            {/* ── UDM ──────────────────────────────────────── */}
            <g>
              <rect x="800" y="624" width="18" height="12" rx="1" fill="#1a237e" stroke="#7986cb" strokeWidth="0.8"/>
              <rect x="826" y="624" width="18" height="12" rx="1" fill="#1a237e" stroke="#7986cb" strokeWidth="0.8"/>
              <rect x="852" y="624" width="18" height="12" rx="1" fill="#1a237e" stroke="#7986cb" strokeWidth="0.8"/>
              <text x="840" y="650" textAnchor="middle" fontSize="7" fill="#9fa8da">UDM</text>
            </g>

            {/* ── DEPTH MARKERS ─────────────────────────────── */}
            <text x="50" y="168" textAnchor="end" fontSize="7.5" fill="#2a6496">0m</text>
            <text x="50" y="385" textAnchor="end" fontSize="7.5" fill="#2a6496">~180m</text>
            <text x="50" y="462" textAnchor="end" fontSize="7.5" fill="#2a6496">~220m</text>
            <text x="50" y="494" textAnchor="end" fontSize="7.5" fill="#2a6496">~240m</text>
            <text x="50" y="596" textAnchor="end" fontSize="7.5" fill="#2a6496">~310m</text>
            <line x1="57" y1="165" x2="57" y2="620" stroke="#1e3a5f" strokeWidth="0.8"/>
            <text x="43" y="393" textAnchor="middle" fontSize="7.5" fill="#1e4a7a" transform="rotate(-90,43,393)">DEPTH</text>

            {/* ── NORTH ARROW ──────────────────────────────── */}
            <g transform="translate(905,54)">
              <circle cx="0" cy="0" r="14" fill="none" stroke="#1e3a5f" strokeWidth="0.8"/>
              <path d="M0 -11 L4 0 L0 3 L-4 0Z" fill="#4fc3f7"/>
              <path d="M0 11 L4 0 L0 -3 L-4 0Z" fill="#0d2a44"/>
              <text x="0" y="-16" textAnchor="middle" fontSize="9" fill="#4fc3f7" fontWeight="600">N</text>
            </g>

            {/* ── EVACUATION ROUTE HIGHLIGHT (when critical) ─ */}
            {hasCritical && (
              <g opacity="0.6">
                <line x1="320" y1="380" x2="350" y2="270" stroke="#ff2222" strokeWidth="3" strokeDasharray="10 5">
                  <animate attributeName="strokeDashoffset" values="0;-30" dur="1s" repeatCount="indefinite"/>
                </line>
                <line x1="350" y1="270" x2="387" y2="165" stroke="#ff2222" strokeWidth="3" strokeDasharray="10 5">
                  <animate attributeName="strokeDashoffset" values="0;-30" dur="1s" repeatCount="indefinite"/>
                </line>
                <text x="395" y="210" fontSize="8" fill="#ff6666" fontWeight="700">⬆ EVACUATION ROUTE</text>
              </g>
            )}

            {/* ── LEGEND BOX ───────────────────────────────── */}
            <rect x="795" y="92" width="152" height="230" rx="4" fill="#091525" stroke="#1e4a7a" strokeWidth="1"/>
            <rect x="795" y="92" width="152" height="18" rx="4" fill="#0d1f3c"/>
            <text x="871" y="104" textAnchor="middle" fontSize="9" fill="#4fc3f7" letterSpacing="1">LEGEND</text>
            <rect x="807" y="118" width="16" height="14" rx="1" fill="#0d1f3c" stroke="#e53935" strokeWidth="1"/>
            <text x="830" y="129" fontSize="8" fill="#cfd8dc">Sub Station</text>
            <line x1="807" y1="148" x2="823" y2="148" stroke="#ff8f00" strokeWidth="3" strokeDasharray="5 2"/>
            <text x="830" y="152" fontSize="8" fill="#cfd8dc">Man Rider</text>
            <line x1="807" y1="168" x2="823" y2="168" stroke="#e0e0e0" strokeWidth="4"/>
            <text x="830" y="172" fontSize="8" fill="#cfd8dc">Conv. Belt 1000mm</text>
            <line x1="807" y1="186" x2="823" y2="186" stroke="#9e9e9e" strokeWidth="3"/>
            <text x="830" y="190" fontSize="8" fill="#cfd8dc">Conv. Belt 800mm</text>
            <line x1="807" y1="204" x2="823" y2="204" stroke="#43a047" strokeWidth="1.5" strokeDasharray="6 3"/>
            <text x="830" y="208" fontSize="8" fill="#cfd8dc">Haulage</text>
            <circle cx="815" cy="220" r="6" fill="#0d1f3c" stroke="#29b6f6" strokeWidth="1.2"/>
            <circle cx="815" cy="220" r="3" fill="#29b6f6" opacity="0.6"/>
            <text x="830" y="224" fontSize="8" fill="#cfd8dc">Pump</text>
            <line x1="807" y1="238" x2="823" y2="238" stroke="#2a6496" strokeWidth="1.5" strokeDasharray="3 2"/>
            <text x="830" y="242" fontSize="8" fill="#cfd8dc">Bore-hole delivery</text>
            {/* Sensor legend */}
            <circle cx="815" cy="258" r="6" fill="#10b981"/>
            <text x="830" y="262" fontSize="8" fill="#cfd8dc">Sensor (Safe)</text>
            <circle cx="815" cy="276" r="6" fill="#f59e0b"/>
            <text x="830" y="280" fontSize="8" fill="#cfd8dc">Sensor (Warning)</text>
            <circle cx="815" cy="294" r="6" fill="#f43f5e"/>
            <text x="830" y="298" fontSize="8" fill="#cfd8dc">Sensor (Critical)</text>
            <circle cx="815" cy="312" r="5" fill="#a855f7"/>
            <text x="830" y="316" fontSize="8" fill="#cfd8dc">Gas Sensor</text>

            {/* ── TITLE BLOCK ──────────────────────────────── */}
            <rect x="795" y="335" width="152" height="68" rx="3" fill="#091525" stroke="#1e4a7a" strokeWidth="1"/>
            <line x1="795" y1="347" x2="947" y2="347" stroke="#1e4a7a" strokeWidth="0.5"/>
            <text x="871" y="344" textAnchor="middle" fontSize="8" fill="#4fc3f7">WESTERN COALFIELDS LTD</text>
            <text x="871" y="359" textAnchor="middle" fontSize="7.5" fill="#81d4fa">Saoner Mine No.1</text>
            <text x="871" y="371" textAnchor="middle" fontSize="7" fill="#78a8cc">Digital Twin — Live Monitoring</text>
            <line x1="795" y1="379" x2="947" y2="379" stroke="#1e4a7a" strokeWidth="0.5"/>
            <text x="820" y="389" fontSize="7" fill="#4a7a9b">DRG:</text>
            <text x="838" y="389" fontSize="7" fill="#78a8cc">WCL/SM/ML-01</text>
            <text x="820" y="398" fontSize="7" fill="#4a7a9b">STATUS:</text>
            <text x="852" y="398" fontSize="7" fill={hasCritical ? "#ff4444" : "#22c55e"}>{hasCritical ? "⚠ ALERT" : "● NOMINAL"}</text>

            {/* ══════════════════════════════════════════════════ */}
            {/* ── LIVE SENSOR OVERLAY DOTS ──────────────────── */}
            {/* ══════════════════════════════════════════════════ */}
            {SENSOR_POSITIONS.map((pos) => {
              const sensor = sensorById[pos.sensorId];
              if (!sensor) return null;

              const clr = riskColor(sensor.label);
              const isCrit = sensor.label === 2;
              const isWarn = sensor.label === 1;
              const isGas = pos.sensorId.startsWith("G-");
              const isSelected = selectedSid === pos.sensorId;
              const r = isGas ? 10 : 14;

              return (
                <g key={pos.sensorId}
                   filter={isCrit ? "url(#critGlow)" : isWarn ? "url(#sensorGlow)" : undefined}
                   style={{ cursor: "pointer" }}
                   onClick={() => onSelect?.(pos.sensorId)}>

                  {/* Pulse rings for warning/critical */}
                  {(isCrit || isWarn) && (
                    <>
                      <circle cx={pos.svgX} cy={pos.svgY} r={0} fill="none" stroke={clr} strokeWidth="2">
                        <animate attributeName="r" values={`${r};${r+18};${r}`} dur={isCrit ? "0.8s" : "1.6s"} repeatCount="indefinite"/>
                        <animate attributeName="opacity" values="0.8;0;0.8" dur={isCrit ? "0.8s" : "1.6s"} repeatCount="indefinite"/>
                      </circle>
                      <circle cx={pos.svgX} cy={pos.svgY} r={0} fill="none" stroke={clr} strokeWidth="1.5">
                        <animate attributeName="r" values={`${r};${r+28};${r}`} dur={isCrit ? "1.2s" : "2s"} repeatCount="indefinite"/>
                        <animate attributeName="opacity" values="0.5;0;0.5" dur={isCrit ? "1.2s" : "2s"} repeatCount="indefinite"/>
                      </circle>
                    </>
                  )}

                  {/* Selection ring */}
                  {isSelected && (
                    <circle cx={pos.svgX} cy={pos.svgY} r={r + 6} fill="none" stroke="#22d3ee" strokeWidth="2" strokeDasharray="4 3">
                      <animate attributeName="strokeDashoffset" values="0;-14" dur="1s" repeatCount="indefinite"/>
                    </circle>
                  )}

                  {/* Node body */}
                  <circle cx={pos.svgX} cy={pos.svgY} r={r} fill={`${clr}22`} stroke={clr} strokeWidth="2"/>
                  <circle cx={pos.svgX} cy={pos.svgY} r={r - 4} fill={clr}/>

                  {/* Gas sensor icon */}
                  {isGas ? (
                    <text x={pos.svgX} y={pos.svgY + 3} textAnchor="middle" fontSize="10" fill="#fff">🔥</text>
                  ) : (
                    <text x={pos.svgX} y={pos.svgY + 3} textAnchor="middle" dominantBaseline="middle"
                          fill="#fff" fontSize="9" fontWeight="800" fontFamily="Inter,sans-serif">
                      {pos.sensorId.replace("S-", "")}
                    </text>
                  )}

                  {/* ID label */}
                  <text x={pos.svgX} y={pos.svgY + r + 12} textAnchor="middle"
                        fill={clr} fontSize="8" fontWeight="700" fontFamily="Inter,sans-serif">
                    {pos.sensorId}
                  </text>

                  {/* Risk score badge */}
                  <rect x={pos.svgX - 16} y={pos.svgY - r - 16} width="32" height="14" rx="3"
                        fill="#0a1628" stroke={clr} strokeWidth="1"/>
                  <text x={pos.svgX} y={pos.svgY - r - 7} textAnchor="middle"
                        fill={clr} fontSize="8" fontWeight="800" fontFamily="Inter,sans-serif">
                    {sensor.riskScore}%
                  </text>

                  {/* Safety override indicator */}
                  {sensor.safetyOverride && (
                    <g>
                      <rect x={pos.svgX + r + 2} y={pos.svgY - 6} width="36" height="12" rx="2"
                            fill="#7f1d1d" stroke="#f43f5e" strokeWidth="0.8"/>
                      <text x={pos.svgX + r + 20} y={pos.svgY + 2} textAnchor="middle"
                            fill="#fca5a5" fontSize="6" fontWeight="700">OVERRIDE</text>
                    </g>
                  )}

                  {/* Zone label */}
                  <text x={pos.svgX} y={pos.svgY + r + 22} textAnchor="middle"
                        fill="#5f7f9e" fontSize="6.5" fontFamily="Inter,sans-serif">
                    {pos.zone}
                  </text>
                </g>
              );
            })}

          </svg>
        </div>

        {/* ── RIGHT PANEL: Model Output + Cases ─────────────── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div
            style={{
              border: `1px solid ${modelSensor?.color ?? "#1e3a5f"}55`,
              background: "linear-gradient(165deg,#071425,#0c1d31)",
              borderRadius: 12,
              padding: 12,
            }}
          >
            <div style={{ color: "#7dd3fc", fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Prediction Model Output
            </div>
            {modelSensor ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginTop: 8 }}>
                  <div>
                    <div style={{ color: modelSensor.color, fontSize: "1rem", fontWeight: 800 }}>{modelSensor.className}</div>
                    <div style={{ color: "#829ab1", fontSize: "0.68rem" }}>{modelSensor.location}</div>
                    {modelSensor.safetyOverride && (
                      <div style={{ color: "#fca5a5", fontSize: "0.6rem", marginTop: 2, fontWeight: 700 }}>
                        🛡️ SAFETY OVERRIDE: {modelSensor.overrideReason}
                      </div>
                    )}
                  </div>
                  <div style={{ color: modelSensor.color, fontSize: "1.3rem", fontWeight: 900 }}>{modelSensor.riskScore}%</div>
                </div>
                <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                  {[
                    { label: "Safe", value: modelSensor.probabilities[0], color: "#22c55e" },
                    { label: "Warning", value: modelSensor.probabilities[1], color: "#f59e0b" },
                    { label: "Critical", value: modelSensor.probabilities[2], color: "#ef4444" },
                  ].map((item) => (
                    <div key={item.label} style={{ display: "grid", gridTemplateColumns: "72px 1fr 36px", gap: 8, alignItems: "center" }}>
                      <span style={{ color: "#7b95ae", fontSize: "0.66rem" }}>{item.label}</span>
                      <div style={{ height: 8, borderRadius: 999, background: "#0b1627", overflow: "hidden" }}>
                        <div style={{ width: `${item.value * 100}%`, height: "100%", background: item.color, transition: "width 0.5s ease" }} />
                      </div>
                      <span style={{ color: item.color, fontSize: "0.66rem", fontWeight: 700, textAlign: "right" }}>{Math.round(item.value * 100)}%</span>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 10, color: "#9cb4c8", fontSize: "0.66rem", lineHeight: 1.6 }}>
                  {modelSensor.recommendation}
                </div>

                {/* Gas readings summary */}
                {modelSensor.methane !== undefined && (
                  <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <div style={{
                      padding: "6px 8px", borderRadius: 8,
                      background: modelSensor.methane >= 1.0 ? "#7f1d1d22" : "#0b1627",
                      border: `1px solid ${modelSensor.methane >= 1.0 ? "#f43f5e55" : "#1e3a5f"}`,
                    }}>
                      <div style={{ fontSize: "0.58rem", color: "#7b95ae" }}>CH₄ Methane</div>
                      <div style={{
                        fontSize: "0.82rem", fontWeight: 800,
                        color: modelSensor.methane >= 1.0 ? "#f43f5e" : modelSensor.methane >= 0.5 ? "#f59e0b" : "#22c55e"
                      }}>{modelSensor.methane}%</div>
                    </div>
                    <div style={{
                      padding: "6px 8px", borderRadius: 8,
                      background: modelSensor.co >= 25 ? "#7f1d1d22" : "#0b1627",
                      border: `1px solid ${modelSensor.co >= 25 ? "#f43f5e55" : "#1e3a5f"}`,
                    }}>
                      <div style={{ fontSize: "0.58rem", color: "#7b95ae" }}>CO</div>
                      <div style={{
                        fontSize: "0.82rem", fontWeight: 800,
                        color: modelSensor.co >= 25 ? "#f43f5e" : modelSensor.co >= 10 ? "#f59e0b" : "#22c55e"
                      }}>{modelSensor.co} ppm</div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div style={{ marginTop: 10, color: "#8095ab", fontSize: "0.72rem" }}>Waiting for sensor stream...</div>
            )}
          </div>
        </div>
      </div>

      {/* ── SENSOR GRAPHS ──────────────────────────────────── */}
      <div style={{ marginTop: 12 }}>
        <div style={{ color: "#7dd3fc", fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>
          Sensor Trend Graphs
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
          {orderedSensors.map((sensor) => {
            const history = historyBySensor[sensor.sensorId] ?? [];
            const riskLine = sparklinePath(history.slice(-20).map((p) => p.riskScore), 180, 54);
            const isGas = sensor.sensorId.startsWith("G-");

            return (
              <div
                key={sensor.sensorId}
                style={{
                  border: `1px solid ${sensor.color}44`,
                  background: "linear-gradient(165deg,#071425,#0c1d31)",
                  borderRadius: 12,
                  padding: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <button
                    onClick={() => onSelect?.(sensor.sensorId)}
                    style={{ border: "none", background: "transparent", color: sensor.color, fontSize: "0.74rem", fontWeight: 800, cursor: "pointer", padding: 0 }}
                  >
                    {isGas ? "🔥" : "📡"} {sensor.sensorId}
                  </button>
                  <span style={{ color: sensor.color, fontSize: "0.66rem", fontWeight: 700 }}>{sensor.riskScore}% risk</span>
                </div>
                <div style={{ color: "#7b95ae", fontSize: "0.62rem", marginTop: 2 }}>{sensor.location}</div>
                {sensor.safetyOverride && (
                  <div style={{ color: "#fca5a5", fontSize: "0.56rem", marginTop: 2 }}>🛡️ Override: {sensor.overrideReason}</div>
                )}
                <svg width="100%" height="58" viewBox="0 0 180 54" style={{ marginTop: 8, display: "block" }}>
                  <path d={riskLine} fill="none" stroke="#f43f5e" strokeWidth="1.8" />
                </svg>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: "0.58rem", color: "#89a3bd" }}>
                  <span style={{ color: "#f43f5e" }}>risk</span>
                  {isGas && <span>CH₄: {sensor.methane}%</span>}
                  {isGas && <span>CO: {sensor.co}ppm</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
