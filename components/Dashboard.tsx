"use client";
/**
 * Main Dashboard – AI Mine Roof Collapse Prediction System
 * Polls /api/sensor every N ms, maintains history, fires alerts.
 * Updated: Gas monitoring, emergency panel, research-backed thresholds
 * Author: TeXmin
 */

import { useCallback, useEffect, useRef, useState } from "react";
import SensorGauge       from "./SensorGauge";
import RiskMeter         from "./RiskMeter";
import TrendChart        from "./TrendChart";
import AlertLog          from "./AlertLog";
import DigitalTwinBlueprint from "./DigitalTwinBlueprint";
import ProbBar           from "./ProbBar";
import FeatureImportance from "./FeatureImportance";
import WhatIfPanel       from "./WhatIfPanel";
import StatusBar         from "./StatusBar";
import EmergencyPanel    from "./EmergencyPanel";
import ExplainabilityCard from "./ExplainabilityCard";
import {
  Play, Square, Radio, BarChart2, Cpu, TrendingUp,
  Sliders, Clock, Table2, ChevronDown, ChevronRight, LayoutDashboard, Map, Wind,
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

// Research-backed thresholds (DGMS / CMR 2017 / CMRI)
const GAUGE_CONFIGS = [
  { key: "vibrationAmplitude" as const, label: "Vibration PPV",     unit: "mm/s",    max: 50,   warn: 5,    critical: 12.5  },
  { key: "stressLevel"        as const, label: "Rock Stress",       unit: "MPa",     max: 120,  warn: 25,   critical: 50    },
  { key: "displacement"       as const, label: "Roof Convergence",  unit: "mm",      max: 75,   warn: 10,   critical: 25    },
  { key: "acousticEmission"   as const, label: "Acoustic Emission", unit: "cnt/10s", max: 500,  warn: 50,   critical: 150   },
  { key: "supportLoad"        as const, label: "Support Load",      unit: "kN",      max: 300,  warn: 100,  critical: 180   },
  { key: "temperature"        as const, label: "Temperature",       unit: "°C",      max: 55,   warn: 30,   critical: 33.5  },
  { key: "humidity"           as const, label: "Humidity",          unit: "%",       max: 100,  warn: 75,   critical: 85    },
  { key: "methane"            as const, label: "Methane CH₄",       unit: "% vol",   max: 5,    warn: 0.5,  critical: 1.0   },
  { key: "co"                 as const, label: "Carbon Monoxide",   unit: "ppm",     max: 100,  warn: 10,   critical: 25    },
];

const TREND_CONFIGS = [
  { key: "vibrationAmplitude" as const, label: "Vibration (mm/s)", warn: 5,  critical: 12.5, unit: "mm/s" },
  { key: "stressLevel"        as const, label: "Stress (MPa)",     warn: 25, critical: 50,   unit: "MPa"  },
  { key: "displacement"       as const, label: "Convergence (mm)", warn: 10, critical: 25,   unit: "mm"   },
  { key: "riskScore"          as const, label: "Risk Score (%)",   warn: 35, critical: 65,   unit: "%"    },
];

// ── Types ────────────────────────────────────────────────────────────────────
type HistoryMap  = Record<string, HistoryPoint[]>;
type ScenarioMap = Record<string, ScenarioMode>;
type LastLabelMap= Record<string, number>;
type ViewTab = "dashboard" | "digital-twin";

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
  const [activeTab,    setActiveTab]    = useState<ViewTab>("dashboard");
  const lastLabels = useRef<LastLabelMap>({});
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ensure simulator always starts from a clean NORMAL baseline on dashboard load.
  useEffect(() => {
    void fetch("/api/sensor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetAll: true }),
    }).catch(() => {
      // Ignore reset failures and rely on regular polling retries.
    });
  }, []);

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
            methane:           s.methane ?? 0,
            co:                s.co ?? 0,
            displacementRate:  s.displacementRate ?? 0,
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
              gasAlert:  (s.methane ?? 0) >= 0.5 || (s.co ?? 0) >= 10,
              overrideReason: s.overrideReason,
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
    await fetch("/api/sensor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sensorId, scenario }),
    });
  };

  // ── Derived values for selected sensor ────────────────────────────────────
  const selected = snapshots.find((s) => s.sensorId === selectedSid) ?? snapshots[0];
  const hist     = history[selectedSid] ?? [];
  const sensorIds= snapshots.length ? snapshots.map((s) => s.sensorId) : ["S-01","S-02","S-03","S-04","S-05","G-01","G-02"];
  const hasGasAlert = snapshots.some(s => (s.methane ?? 0) >= 0.5 || (s.co ?? 0) >= 10);

  const alertBannerCss: Record<number, string> = {
    0: "alert-safe", 1: "alert-warning", 2: "alert-critical",
  };
  const alertBannerClr: Record<number, string> = {
    0: "#00cc44", 1: "#ffaa00", 2: "#ff2222",
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ background: "#0d1117" }}>

      {/* ── Sidebar ──────────────────────────────────────────────────── */}
      <aside
        className="flex flex-col gap-4 p-4 border-r"
        style={{
          width: "100%", maxWidth: 228, background: "#060d1a",
          borderColor: "#1e293b", overflowY: "auto",
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 4 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 10,
            background: "linear-gradient(135deg,#0891b2,#0f766e)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={16} color="#fff" />
          </div>
          <div>
            <p style={{ fontWeight: 800, fontSize: "0.9rem", color: "#e2e8f0" }}>Mine Roof AI</p>
            <p style={{ fontSize: "0.65rem", color: "#475569" }}>TeXmin · WCL Saoner</p>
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
            <Sliders size={10} color="#14b8a6" />
            <span style={{
              fontSize: "0.66rem", color: "#14b8a6",
              fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em",
            }}>Scenario Simulator</span>
          </div>
          {sensorIds.map((sid) => (
            <div key={sid} style={{ marginBottom: 10 }}>
              <p style={{ fontSize: "0.68rem", color: "#94a3b8", marginBottom: 4 }}>
                {sid.startsWith("G-") && <Wind size={9} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 3 }} />}
                {sid}
              </p>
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
            borderLeft: "3px solid #166534",
            lineHeight: 1.6, color: "#4ade80",
            fontSize: "0.6rem",
          }}>
            DGMS India Strata<br />Monitoring Guidelines<br />CMR 2017 Compliant
          </div>
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col gap-4 p-3 lg:p-4" style={{ overflowY: "auto", minWidth: 0 }}>

        {/* Status bar */}
        <StatusBar
          activeSensors={snapshots.length}
          totalSensors={sensorIds.length}
          criticalAlerts={alerts.filter(a => a.label === 2).length}
          worstRisk={snapshots.reduce((m, s) => Math.max(m, s.riskScore), 0)}
          worstRiskColor={snapshots.find(s => s.riskScore === Math.max(...snapshots.map(x => x.riskScore)))?.color ?? "#22c55e"}
          gasAlert={hasGasAlert}
        />

        {/* Emergency Panel — shows when critical */}
        <EmergencyPanel snapshots={snapshots} />

        {/* Header */}
        <div>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#e2e8f0", letterSpacing: "-0.01em" }}>
            AI-Based Mine Roof Collapse Prediction System
          </h1>
          <p style={{ color: "#475569", fontSize: "0.78rem", marginTop: 2 }}>
            Real-Time IoT Sensor Monitoring · Saoner Mine No.1, WCL Nagpur · TeXmin · DGMS Compliant
          </p>
        </div>

        {/* Navigation tabs */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => setActiveTab("dashboard")}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              borderRadius: 999, padding: "7px 12px",
              border: `1px solid ${activeTab === "dashboard" ? "#22d3ee" : "#1e293b"}`,
              background: activeTab === "dashboard" ? "#0b2635" : "#0f172a",
              color: activeTab === "dashboard" ? "#22d3ee" : "#7f95ad",
              fontSize: "0.74rem", fontWeight: 700, cursor: "pointer",
            }}
          >
            <LayoutDashboard size={13} /> Dashboard
          </button>
          <button
            onClick={() => setActiveTab("digital-twin")}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              borderRadius: 999, padding: "7px 12px",
              border: `1px solid ${activeTab === "digital-twin" ? "#22d3ee" : "#1e293b"}`,
              background: activeTab === "digital-twin" ? "#0b2635" : "#0f172a",
              color: activeTab === "digital-twin" ? "#22d3ee" : "#7f95ad",
              fontSize: "0.74rem", fontWeight: 700, cursor: "pointer",
            }}
          >
            <Map size={13} /> Digital Twin
          </button>
        </div>

        {activeTab === "dashboard" ? (
          <>

        {/* Sensor selector */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <Cpu size={11} color="#475569" />
            <span style={{ fontSize: "0.72rem", color: "#475569", fontWeight: 600 }}>Active Sensor:</span>
          </div>
          {sensorIds.map((sid) => {
            const s   = snapshots.find((x) => x.sensorId === sid);
            const clr = s?.color ?? "#475569";
            const isGas = sid.startsWith("G-");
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
                {isGas && <Wind size={10} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 3 }} />}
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
              {selected.safetyOverride && (
                <span style={{
                  background: "#7f1d1d", padding: "2px 8px", borderRadius: 99,
                  fontSize: "0.62rem", color: "#fca5a5", fontWeight: 700,
                }}>🛡️ OVERRIDE</span>
              )}
              <span style={{ color: alertBannerClr[selected.label], fontWeight: 800, fontSize: "0.9rem" }}>
                Risk {selected.riskScore}%
              </span>
            </div>
          </div>
        )}

        {/* Row 1: Risk meter + Prob bar + selected sensor detail */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
          {selected && (
            <RiskMeter
              riskScore={selected.riskScore}
              label={selected.className}
              color={selected.color}
              icon={selected.icon}
            />
          )}
          <div>{selected && <ProbBar probabilities={selected.probabilities} />}</div>
          <div className="card" style={{ minHeight: 170 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "0.68rem", color: "#22d3ee", fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase" }}>
                Selected Sensor Context
              </span>
              <button
                onClick={() => setActiveTab("digital-twin")}
                style={{
                  border: "1px solid #1e3a5f",
                  background: "#0b2438",
                  color: "#7dd3fc",
                  borderRadius: 999,
                  fontSize: "0.66rem",
                  padding: "3px 10px",
                  cursor: "pointer",
                }}
              >
                Open Twin
              </button>
            </div>
            {selected ? (
              <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(2,minmax(90px,1fr))", gap: 8 }}>
                <MetricItem label="Location" value={selected.location.split("|")[0].trim()} color="#7dd3fc" />
                <MetricItem label="State" value={selected.className} color={selected.color} />
                <MetricItem label="Stress" value={`${selected.stressLevel} MPa`} color="#fcd34d" />
                <MetricItem label="Convergence" value={`${selected.displacement} mm`} color="#fb7185" />
                <MetricItem label="CH₄" value={`${selected.methane ?? 0}%`} color={(selected.methane ?? 0) >= 1.0 ? "#f43f5e" : "#22c55e"} />
                <MetricItem label="Conv. Rate" value={`${selected.displacementRate ?? 0} mm/hr`} color={(selected.displacementRate ?? 0) >= 5 ? "#f43f5e" : "#22c55e"} />
              </div>
            ) : (
              <div style={{ marginTop: 12, color: "#64748b", fontSize: "0.72rem" }}>Waiting for sensor stream...</div>
            )}
          </div>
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
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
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
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 14 }}>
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

        {/* Row 5: AI Explainability */}
        {selected && (
          <ExplainabilityCard snapshot={selected} />
        )}

        {/* Row 6: Feature importance + What-If */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 14 }}>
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
          Mine Roof Collapse Prediction · TeXmin · DGMS India CMR 2017 Compliant ·
          Saoner Mine No.1, WCL Nagpur · Next.js 14
        </div>
          </>
        ) : (
          <DigitalTwinBlueprint
            snapshots={snapshots}
            historyBySensor={history}
            selectedSid={selectedSid}
            onSelect={setSelectedSid}
          />
        )}

      </main>
    </div>
  );
}

function MetricItem({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ border: "1px solid #1e293b", borderRadius: 10, padding: "8px 10px", background: "#0a1628" }}>
      <div style={{ fontSize: "0.6rem", color: "#64748b", letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: "0.74rem", fontWeight: 700, color, marginTop: 2 }}>{value}</div>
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
                {["Sensor","Location","Status","Risk %","Vib","Stress","Disp","AE","Load","Temp","Hum","CH₄","CO"].map((h) => (
                  <th key={h} style={{ padding: "6px 10px", textAlign: "left", fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.sensorId} style={{ borderBottom: "1px solid #0f172a" }}>
                  <td style={{ padding: "6px 10px", color: s.color, fontWeight: 700 }}>
                    {s.sensorId.startsWith("G-") ? "🔥 " : ""}{s.sensorId}
                  </td>
                  <td style={{ padding: "6px 10px", color: "#475569" }}>{s.location.split("|")[0].trim()}</td>
                  <td style={{ padding: "6px 10px" }}>
                    <span style={{ color: s.color, fontWeight: 700 }}>{s.className}</span>
                    {s.safetyOverride && <span style={{ color: "#fca5a5", fontSize: "0.6rem", marginLeft: 4 }}>🛡️</span>}
                  </td>
                  <td style={{ padding: "6px 10px", color: s.color, fontWeight: 700 }}>{s.riskScore}%</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.vibrationAmplitude}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.stressLevel}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.displacement}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.acousticEmission}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.supportLoad}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.temperature}</td>
                  <td style={{ padding: "6px 10px", color: "#94a3b8" }}>{s.humidity}%</td>
                  <td style={{ padding: "6px 10px", color: (s.methane ?? 0) >= 1.0 ? "#f43f5e" : "#94a3b8", fontWeight: (s.methane ?? 0) >= 0.5 ? 700 : 400 }}>{s.methane ?? 0}%</td>
                  <td style={{ padding: "6px 10px", color: (s.co ?? 0) >= 25 ? "#f43f5e" : "#94a3b8", fontWeight: (s.co ?? 0) >= 10 ? 700 : 400 }}>{s.co ?? 0}ppm</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
