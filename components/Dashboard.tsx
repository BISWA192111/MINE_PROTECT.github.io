"use client";
/**
 * Main Dashboard – AI Mine Roof Collapse Prediction System
 * Polls /api/sensor every N ms, maintains history, fires alerts.
 * Author: TeXmin
 */

import { useCallback, useEffect, useRef, useState } from "react";
import SensorGauge       from "./SensorGauge";
import RiskMeter         from "./RiskMeter";
import TrendChart        from "./TrendChart";
import AlertLog          from "./AlertLog";
import MineMap           from "./MineMap";
import ProbBar           from "./ProbBar";
import FeatureImportance from "./FeatureImportance";
import WhatIfPanel       from "./WhatIfPanel";
import StatusBar         from "./StatusBar";
import {
  Play, Square, Radio, BarChart2, Cpu, TrendingUp,
  Sliders, Clock, Table2, ChevronDown, ChevronRight,
} from "lucide-react";

import type {
  AlertEntry, HistoryPoint, ScenarioMode,
  SensorSnapshot,
} from "@/lib/types";

// ── Constants ────────────────────────────────────────────────────────────────
const SCENARIOS: ScenarioMode[] = ["NORMAL", "BLASTING", "SLOW_CREEP", "COLLAPSE_RISK"];
const SCENARIO_LABELS: Record<ScenarioMode, string> = {
  NORMAL:       "Normal",
  BLASTING:     "Blasting",
  SLOW_CREEP:   "Slow Creep",
  COLLAPSE_RISK:"Collapse Risk",
};

const MAX_HIST   = 80;    // history points per sensor
const POLL_MS    = 1500;  // default refresh interval

const GAUGE_CONFIGS = [
  { key: "vibrationAmplitude" as const, label: "Vibration",       unit: "mm/s", max: 48,  warn: 8,   critical: 16  },
  { key: "stressLevel"        as const, label: "Rock Stress",      unit: "MPa",  max: 120, warn: 35,  critical: 65  },
  { key: "displacement"       as const, label: "Displacement",     unit: "mm",   max: 50,  warn: 8,   critical: 18  },
  { key: "acousticEmission"   as const, label: "Acoustic Emission",unit: "cnt",  max: 350, warn: 60,  critical: 140 },
  { key: "supportLoad"        as const, label: "Support Load",     unit: "kN",   max: 200, warn: 80,  critical: 120 },
  { key: "temperature"        as const, label: "Temperature",      unit: "°C",   max: 60,  warn: 37,  critical: 45  },
  { key: "humidity"           as const, label: "Humidity",         unit: "%",    max: 100, warn: 78,  critical: 90  },
];

const TREND_CONFIGS = [
  { key: "vibrationAmplitude" as const, label: "Vibration (mm/s)", warn: 8,  critical: 16,  unit: "mm/s" },
  { key: "stressLevel"        as const, label: "Stress (MPa)",     warn: 35, critical: 65,  unit: "MPa"  },
  { key: "displacement"       as const, label: "Displacement (mm)",warn: 8,  critical: 18,  unit: "mm"   },
  { key: "riskScore"          as const, label: "Risk Score (%)",   warn: 35, critical: 65,  unit: "%"    },
];

// ── Types ────────────────────────────────────────────────────────────────────
type HistoryMap  = Record<string, HistoryPoint[]>;
type ScenarioMap = Record<string, ScenarioMode>;
type LastLabelMap= Record<string, number>;

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [snapshots,    setSnapshots]    = useState<SensorSnapshot[]>([]);
  const [history,      setHistory]      = useState<HistoryMap>({});
  const [alerts,       setAlerts]       = useState<AlertEntry[]>([]);
  const [scenarios,    setScenarios]    = useState<ScenarioMap>({});
  const [selectedSid,  setSelectedSid]  = useState<string>("S-01");
  const [running,      setRunning]      = useState(true);
  const [intervalMs,   setIntervalMs]   = useState(POLL_MS);
  const [tick,         setTick]         = useState(0);
  const lastLabels = useRef<LastLabelMap>({});
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Fetch one tick of data ─────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      const res  = await fetch("/api/sensor", { cache: "no-store" });
      const json = await res.json() as { snapshots: SensorSnapshot[] };
      const snaps: SensorSnapshot[] = json.snapshots ?? [];

      setSnapshots(snaps);
      setTick((t) => t + 1);

      // Update history
      setHistory((prev) => {
        const next = { ...prev };
        snaps.forEach((s) => {
          const hist: HistoryPoint[] = next[s.sensorId] ?? [];
          const point: HistoryPoint = {
            timestamp:         s.timestamp,
            vibrationAmplitude:s.vibrationAmplitude,
            stressLevel:       s.stressLevel,
            displacement:      s.displacement,
            acousticEmission:  s.acousticEmission,
            supportLoad:       s.supportLoad,
            temperature:       s.temperature,
            humidity:          s.humidity,
            riskScore:         s.riskScore,
            label:             s.label,
          };
          next[s.sensorId] = [...hist.slice(-(MAX_HIST - 1)), point];
        });
        return next;
      });

      // Fire alerts on label escalation
      snaps.forEach((s) => {
        if (s.label >= 1) {
          const prev = lastLabels.current[s.sensorId] ?? 0;
          if (s.label !== prev) {
            const entry: AlertEntry = {
              time:      s.timestamp,
              sensorId:  s.sensorId,
              location:  s.location,
              label:     s.label,
              className: s.className,
              icon:      s.icon,
              message:   s.recommendation,
              riskScore: s.riskScore,
            };
            setAlerts((prev) => [entry, ...prev].slice(0, 40));
          }
        }
        lastLabels.current[s.sensorId] = s.label;
      });
    } catch {
      // Silently ignore – will retry next tick
    }
  }, []);

  // ── Poll loop ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!running) return;
    const fire = async () => {
      await fetchData();
      timerRef.current = setTimeout(fire, intervalMs);
    };
    timerRef.current = setTimeout(fire, 0);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [running, intervalMs, fetchData]);

  // ── Set scenario ───────────────────────────────────────────────────────────
  const changeScenario = async (sensorId: string, scenario: ScenarioMode) => {
    setScenarios((prev) => ({ ...prev, [sensorId]: scenario }));
    await fetch("/api/scenario", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sensorId, scenario }),
    });
  };

  // ── Derived values for selected sensor ────────────────────────────────────
  const selected = snapshots.find((s) => s.sensorId === selectedSid) ?? snapshots[0];
  const hist     = history[selectedSid] ?? [];
  const sensorIds= snapshots.length ? snapshots.map((s) => s.sensorId) : ["S-01","S-02","S-03","S-04","S-05"];

  const alertBannerCss: Record<number, string> = {
    0: "alert-safe", 1: "alert-warning", 2: "alert-critical",
  };
  const alertBannerClr: Record<number, string> = {
    0: "#00cc44", 1: "#ffaa00", 2: "#ff2222",
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen" style={{ background: "#0d1117" }}>

      {/* ── Sidebar ──────────────────────────────────────────────────── */}
      <aside
        className="flex flex-col gap-4 p-4 border-r"
        style={{
          width: 228, minWidth: 228, background: "#060d1a",
          borderColor: "#1e293b", overflowY: "auto",
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 4 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 10,
            background: "linear-gradient(135deg,#1d4ed8,#7c3aed)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={16} color="#fff" />
          </div>
          <div>
            <p style={{ fontWeight: 800, fontSize: "0.9rem", color: "#e2e8f0" }}>Mine Roof AI</p>
            <p style={{ fontSize: "0.65rem", color: "#475569" }}>TeXmin · India</p>
          </div>
        </div>

        <hr style={{ borderColor: "#1e293b" }} />

        {/* Run/Stop */}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => setRunning(true)}
            disabled={running}
            style={{
              flex: 1, padding: "7px 0", borderRadius: 8,
              background: running ? "#0f2d1f" : "linear-gradient(135deg,#166534,#15803d)",
              color: running ? "#2d4a37" : "#fff",
              border: "none", fontWeight: 700, cursor: running ? "default" : "pointer",
              fontSize: "0.76rem", display: "flex", alignItems: "center",
              justifyContent: "center", gap: 5,
            }}
          >
            <Play size={11} />Start
          </button>
          <button
            onClick={() => setRunning(false)}
            disabled={!running}
            style={{
              flex: 1, padding: "7px 0", borderRadius: 8,
              background: !running ? "#2d0a0a" : "linear-gradient(135deg,#991b1b,#dc2626)",
              color: !running ? "#5a2a2a" : "#fff",
              border: "none", fontWeight: 700, cursor: !running ? "default" : "pointer",
              fontSize: "0.76rem", display: "flex", alignItems: "center",
              justifyContent: "center", gap: 5,
            }}
          >
            <Square size={11} />Stop
          </button>
        </div>

        {/* Refresh interval */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 5 }}>
            <Clock size={10} color="#475569" />
            <span style={{ fontSize: "0.68rem", color: "#475569" }}>
              Refresh: <strong style={{ color: "#94a3b8" }}>{intervalMs} ms</strong>
            </span>
          </div>
          <input
            type="range" min={500} max={5000} step={250}
            value={intervalMs}
            onChange={(e) => setIntervalMs(+e.target.value)}
            style={{ width: "100%", accentColor: "#3b82f6" }}
          />
        </div>

        <hr style={{ borderColor: "#1e293b" }} />

        {/* Scenario selectors */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>
            <Sliders size={10} color="#8b5cf6" />
            <span style={{
              fontSize: "0.66rem", color: "#8b5cf6",
              fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em",
            }}>Scenario Simulator</span>
          </div>
          {sensorIds.map((sid) => (
            <div key={sid} style={{ marginBottom: 10 }}>
              <p style={{ fontSize: "0.68rem", color: "#94a3b8", marginBottom: 4 }}>{sid}</p>
              <select
                value={scenarios[sid] ?? "NORMAL"}
                onChange={(e) => changeScenario(sid, e.target.value as ScenarioMode)}
                style={{
                  width: "100%", background: "#0f172a", color: "#e2e8f0",
                  border: "1px solid #1e293b", borderRadius: 6, padding: "4px 6px",
                  fontSize: "0.75rem", cursor: "pointer",
                }}
              >
                {SCENARIOS.map((s) => (
                  <option key={s} value={s}>{SCENARIO_LABELS[s]}</option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <hr style={{ borderColor: "#1e293b" }} />

        {/* Stats */}
        <div style={{ fontSize: "0.68rem", color: "#475569", display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Poll Ticks</span>
            <span style={{ color: "#94a3b8", fontWeight: 700 }}>{tick}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Active Alerts</span>
            <span style={{ color: alerts.length ? "#f43f5e" : "#22c55e", fontWeight: 700 }}>
              {alerts.length}
            </span>
          </div>
          <div style={{
            marginTop: 6, padding: "6px 8px",
            background: "#0f172a", borderRadius: 6,
            borderLeft: "3px solid #1e293b",
            lineHeight: 1.6, color: "#334155",
          }}>
            DGMS India Strata<br />Monitoring Guidelines
          </div>
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col gap-4 p-4" style={{ overflowY: "auto", minWidth: 0 }}>

        {/* Status bar */}
        <StatusBar
          activeSensors={snapshots.length}
          totalSensors={sensorIds.length}
          criticalAlerts={alerts.filter(a => a.label === 2).length}
          worstRisk={snapshots.reduce((m, s) => Math.max(m, s.riskScore), 0)}
          worstRiskColor={snapshots.find(s => s.riskScore === Math.max(...snapshots.map(x => x.riskScore)))?.color ?? "#22c55e"}
        />

        {/* Header */}
        <div>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#e2e8f0", letterSpacing: "-0.01em" }}>
            AI-Based Mine Roof Collapse Prediction System
          </h1>
          <p style={{ color: "#475569", fontSize: "0.78rem", marginTop: 2 }}>
            Real-Time IoT Sensor Monitoring · Underground Coal Mines, India · TeXmin
          </p>
        </div>

        {/* Sensor selector */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <Cpu size={11} color="#475569" />
            <span style={{ fontSize: "0.72rem", color: "#475569", fontWeight: 600 }}>Active Sensor:</span>
          </div>
          {sensorIds.map((sid) => {
            const s   = snapshots.find((x) => x.sensorId === sid);
            const clr = s?.color ?? "#475569";
            return (
              <button
                key={sid}
                onClick={() => setSelectedSid(sid)}
                style={{
                  padding: "4px 14px", borderRadius: 20, border: "1.5px solid",
                  borderColor: selectedSid === sid ? clr : "#1e293b",
                  background: selectedSid === sid ? `${clr}18` : "#0f172a",
                  color: selectedSid === sid ? clr : "#475569",
                  fontWeight: 700, fontSize: "0.76rem", cursor: "pointer",
                  transition: "all 0.2s",
                }}
              >
                {sid}
              </button>
            );
          })}
        </div>

        {/* Status banner */}
        {selected && (
          <div className={alertBannerCss[selected.label] ?? "alert-safe"}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <strong style={{ color: alertBannerClr[selected.label], fontSize: "1rem" }}>
                {selected.className.toUpperCase()}
              </strong>
              <span style={{ color: "#94a3b8", fontSize: "0.82rem", flex: 1 }}>
                {selected.recommendation}
              </span>
              <span style={{ color: alertBannerClr[selected.label], fontWeight: 800, fontSize: "0.9rem" }}>
                Risk {selected.riskScore}%
              </span>
            </div>
          </div>
        )}

        {/* Row 1: Risk meter + Prob bar + Mine map */}
        <div style={{ display: "grid", gridTemplateColumns: "200px 1fr 1fr", gap: 14 }}>
          {selected && (
            <RiskMeter
              riskScore={selected.riskScore}
              label={selected.className}
              color={selected.color}
              icon={selected.icon}
            />
          )}
          <div>{selected && <ProbBar probabilities={selected.probabilities} />}</div>
          <MineMap snapshots={snapshots} />
        </div>

        {/* Row 2: Sensor gauges */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
            <Radio size={11} color="#3b82f6" />
            <span style={{
              fontSize: "0.68rem", color: "#3b82f6",
              fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em",
            }}>Live Sensor Readings — {selectedSid}</span>
          </div>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
            {GAUGE_CONFIGS.map((cfg) => (
              <SensorGauge
                key={cfg.key}
                value={selected ? +(selected as never)[cfg.key] : 0}
                max={cfg.max}
                warn={cfg.warn}
                critical={cfg.critical}
                unit={cfg.unit}
                label={cfg.label}
              />
            ))}
          </div>
        </div>

        {/* Row 3: Trend charts */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
            <TrendingUp size={11} color="#06b6d4" />
            <span style={{
              fontSize: "0.68rem", color: "#06b6d4",
              fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em",
            }}>Historical Trends — {selectedSid}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
            {TREND_CONFIGS.map((cfg) => (
              <TrendChart
                key={cfg.key}
                data={hist}
                feature={cfg.key}
                label={cfg.label}
                warn={cfg.warn}
                critical={cfg.critical}
                unit={cfg.unit}
                color={cfg.key === "riskScore" ? "#f43f5e" : "#3b82f6"}
              />
            ))}
          </div>
        </div>

        {/* Row 4: All-sensor risk + Alert log */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div className="card">
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
              <BarChart2 size={11} color="#f43f5e" />
              <span style={{
                fontSize: "0.68rem", color: "#f43f5e",
                fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em",
              }}>Risk Score — All Sensors</span>
            </div>
            <TrendChart
              data={history[selectedSid] ?? []}
              feature="riskScore"
              label="Risk Score (%)"
              warn={35}
              critical={65}
              unit="%"
              color="#f43f5e"
            />
          </div>
          <AlertLog alerts={alerts} />
        </div>

        {/* Row 5: Feature importance + What-If */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <FeatureImportance />
          <WhatIfPanel />
        </div>

        {/* Row 6: All-sensor data table (collapsible) */}
        <TableSection snapshots={snapshots} />

        {/* Footer */}
        <div style={{
          textAlign: "center", color: "#1e293b",
          fontSize: "0.68rem", paddingTop: 8, paddingBottom: 16,
        }}>
          Mine Roof Collapse Prediction · TeXmin · DGMS India Strata Monitoring Compliant ·
          Next.js 14 · Deployed on Vercel
        </div>

      </main>
    </div>
  );
}

// ── Collapsible table section ─────────────────────────────────────────────────
function TableSection({ snapshots }: { snapshots: SensorSnapshot[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: "flex", alignItems: "center", gap: 6,
          background: "none", border: "none", cursor: "pointer",
          color: "#475569", fontSize: "0.76rem", padding: "4px 0", marginBottom: 6,
        }}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Table2 size={11} />
        <span style={{ fontWeight: 600 }}>Current Readings — All Sensors</span>
      </button>
      {open && (
        <div className="card" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.75rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #1e293b", color: "#475569" }}>
                {["Sensor","Location","Status","Risk %","Vib","Stress","Disp","Acoustic","Load","Temp","Hum"].map((h) => (
                  <th key={h} style={{ padding: "6px 10px", textAlign: "left", fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.sensorId} style={{ borderBottom: "1px solid #0f172a" }}>
                  <td style={{ padding: "6px 10px", color: s.color, fontWeight: 700 }}>{s.sensorId}</td>
                  <td style={{ padding: "6px 10px", color: "#475569" }}>{s.location}</td>
                  <td style={{ padding: "6px 10px" }}>
                    <span style={{ color: s.color, fontWeight: 700 }}>{s.className}</span>
                  </td>
                  <td style={{ padding: "6px 10px", color: s.color, fontWeight: 700 }}>{s.riskScore}%</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.vibrationAmplitude}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.stressLevel}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.displacement}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.acousticEmission}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.supportLoad}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.temperature}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.humidity}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
