"use client";
/**
 * Emergency Evacuation Panel
 * Activates when any sensor reaches Critical (label === 2).
 * Shows countdown, DGMS-mandated checklist, and affected zones.
 * Ref: CMR 2017 Rule 184 — Emergency Action Plan
 */
import { useEffect, useState } from "react";
import { ShieldAlert, Clock, CheckSquare, Square, MapPin, Wind } from "lucide-react";
import type { SensorSnapshot } from "@/lib/types";

interface Props {
  snapshots: SensorSnapshot[];
}

const CHECKLIST = [
  { id: "evac",  text: "Evacuate all personnel from affected zone" },
  { id: "halt",  text: "Halt all mining operations immediately" },
  { id: "vent",  text: "Check ventilation system status" },
  { id: "sup",   text: "Deploy emergency roof support props" },
  { id: "dgms",  text: "Notify DGMS Control Room (Toll-Free: 1800-11-4560)" },
  { id: "first", text: "Activate first-aid and rescue teams" },
  { id: "gas",   text: "Verify gas levels at all return airways" },
  { id: "count", text: "Conduct head count at assembly point" },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pad2(v: number): string {
  return String(v).padStart(2, "0");
}

function formatEta(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return `${pad2(m)}:${pad2(s)}`;
}

function estimateCollapseEtaSec(snapshot: SensorSnapshot): number | null {
  const probs = snapshot.probabilities ?? [1, 0, 0];
  const pWarn = probs[1] ?? 0;
  const pCrit = probs[2] ?? 0;

  // Only trigger on explicit Warning (1) or Critical (2) label, not on low probabilities alone.
  // This prevents false pre-emergency alerts on safe baseline data.
  if (snapshot.label < 1) return null;

  const rateN = clamp((snapshot.displacementRate ?? 0) / 5, 0, 1);
  const stressN = clamp(snapshot.stressLevel / 50, 0, 1);
  const dispN = clamp(snapshot.displacement / 25, 0, 1);
  const gasN = clamp(Math.max((snapshot.methane ?? 0) / 1.0, (snapshot.co ?? 0) / 25), 0, 1);

  const hazard = clamp(
    pCrit * 0.52 +
    pWarn * 0.22 +
    rateN * 0.14 +
    stressN * 0.06 +
    dispN * 0.04 +
    gasN * 0.02,
    0,
    1,
  );

  if (snapshot.label === 2) {
    // Critical: sufficient evacuation window — DGMS requires ≥15 min for deep panels (>200m).
    // Range: 15 to 45 minutes depending on hazard severity.
    return Math.round(900 + (1 - hazard) * 1800);
  }

  // Warning/pre-critical: longer advanced notice (45 to 180 minutes)
  return Math.round(2700 + (1 - hazard) * 8100);
}

export default function EmergencyPanel({ snapshots }: Props) {
  const criticals = snapshots.filter(s => s.label === 2);
  const warnings = snapshots.filter(s => s.label === 1);
  const gasAlerts = snapshots.filter(s => (s.methane ?? 0) >= 1.0 || (s.co ?? 0) >= 25);
  
  // Only show emergency if there are actual critical sensors or multiple warnings
  const hasCritical = criticals.length > 0;
  const isActive = hasCritical;
  
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [countdownDeadlineMs, setCountdownDeadlineMs] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const soonest = criticals.length > 0 ? criticals[0] : null;

  useEffect(() => {
    if (!isActive) {
      setChecked({});
      setStartedAt(null);
      setCountdownDeadlineMs(null);
      return;
    }

    if (!startedAt) {
      setStartedAt(new Date().toLocaleTimeString("en-IN", { hour12: false }));
    }

    // Set countdown: 15 minutes for critical state (DGMS minimum evacuation window)
    if (!countdownDeadlineMs && isActive) {
      setCountdownDeadlineMs(Date.now() + 900000);  // 15 min = 900,000 ms
    }

    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [isActive, startedAt, countdownDeadlineMs]);

  if (!isActive) return null;

  const toggle = (id: string) => setChecked(prev => ({ ...prev, [id]: !prev[id] }));
  const completedCount = Object.values(checked).filter(Boolean).length;
  const remainingSec = Math.max(0, Math.floor(((countdownDeadlineMs ?? nowMs) - nowMs) / 1000));
  const countdownText = formatEta(remainingSec);
  const emergencyTitle = "CRITICAL COLLAPSE RISK DETECTED";
  const subTitle = "CMR 2017 Rule 184 — Immediate evacuation required";

  return (
    <div style={{
      background: "linear-gradient(135deg, #1a0505, #2a0a0a)",
      border: "2px solid #f43f5e",
      borderRadius: 14,
      padding: "14px 16px",
      animation: "blink 1.1s step-start infinite",
    }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <ShieldAlert size={20} color="#f43f5e" strokeWidth={2.5} />
        <div>
          <div style={{ color: "#f43f5e", fontWeight: 900, fontSize: "0.88rem", letterSpacing: "0.1em" }}>
            ⚠ {emergencyTitle}
          </div>
          <div style={{ color: "#fca5a5", fontSize: "0.64rem" }}>
            {subTitle}
          </div>
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Clock size={12} color="#f43f5e" />
            <span style={{ color: "#f43f5e", fontFamily: "monospace", fontSize: "1.1rem", fontWeight: 900 }}>
              {countdownText}
            </span>
          </div>
          <div style={{ color: "#fca5a5", fontSize: "0.56rem" }}>
            est. time to collapse {startedAt ? `(started ${startedAt})` : ""}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
        {/* Affected zones */}
        <div style={{ background: "#0f0505", borderRadius: 10, padding: 10, border: "1px solid #7f1d1d" }}>
          <div style={{ color: "#fca5a5", fontWeight: 700, fontSize: "0.68rem", marginBottom: 8, letterSpacing: "0.06em" }}>
            <MapPin size={11} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 4 }} />
            AFFECTED ZONES
          </div>
          {criticals.map(s => (
            <div key={s.sensorId} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "5px 8px", marginBottom: 4,
              background: "#2a0808", borderRadius: 6, border: "1px solid #7f1d1d"
            }}>
              <span style={{ color: "#fca5a5", fontSize: "0.7rem", fontWeight: 700 }}>{s.sensorId}</span>
              <span style={{ color: "#ef9a9a", fontSize: "0.64rem" }}>{s.location}</span>
              <span style={{ color: "#f43f5e", fontSize: "0.64rem", fontWeight: 700 }}>
                {s.className}
              </span>
            </div>
          ))}
          {gasAlerts.filter(g => !criticals.find(c => c.sensorId === g.sensorId)).map(s => (
            <div key={s.sensorId} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "5px 8px", marginBottom: 4,
              background: "#1a0818", borderRadius: 6, border: "1px solid #7c3aed55"
            }}>
              <span style={{ color: "#c4b5fd", fontSize: "0.7rem", fontWeight: 700 }}>
                <Wind size={10} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 3 }} />
                {s.sensorId}
              </span>
              <span style={{ color: "#a78bfa", fontSize: "0.64rem" }}>GAS ALERT</span>
              <span style={{ color: "#f43f5e", fontSize: "0.64rem", fontWeight: 700 }}>CH₄:{s.methane}% CO:{s.co}ppm</span>
            </div>
          ))}
          {criticals.length === 0 && gasAlerts.length > 0 && (
            <div style={{ color: "#c4b5fd", fontSize: "0.64rem", marginTop: 4 }}>Gas concentration exceeds CMR 2017 limits</div>
          )}
        </div>

        {/* Action checklist */}
        <div style={{ background: "#0f0505", borderRadius: 10, padding: 10, border: "1px solid #7f1d1d" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ color: "#fca5a5", fontWeight: 700, fontSize: "0.68rem", letterSpacing: "0.06em" }}>
              EVACUATION CHECKLIST
            </span>
            <span style={{
              color: completedCount === CHECKLIST.length ? "#22c55e" : "#f59e0b",
              fontSize: "0.62rem", fontWeight: 700,
              background: completedCount === CHECKLIST.length ? "#22c55e22" : "#f59e0b22",
              padding: "2px 8px", borderRadius: 99,
            }}>
              {completedCount}/{CHECKLIST.length}
            </span>
          </div>
          {CHECKLIST.map(item => (
            <button
              key={item.id}
              onClick={() => toggle(item.id)}
              style={{
                display: "flex", alignItems: "flex-start", gap: 6,
                width: "100%", padding: "5px 4px", background: "transparent",
                border: "none", cursor: "pointer", textAlign: "left",
              }}
            >
              {checked[item.id]
                ? <CheckSquare size={14} color="#22c55e" strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                : <Square size={14} color="#7f1d1d" strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
              }
              <span style={{
                color: checked[item.id] ? "#4ade80" : "#ef9a9a",
                fontSize: "0.68rem",
                textDecoration: checked[item.id] ? "line-through" : "none",
                opacity: checked[item.id] ? 0.7 : 1,
              }}>
                {item.text}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
