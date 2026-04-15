"use client";
/**
 * Interactive "What-If" panel: adjust sensor sliders → get live AI prediction.
 * Research-backed ranges from DGMS / CMR 2017 / CMRI guidelines.
 */
import { useState, useCallback } from "react";
import { Sliders, Zap, AlertTriangle, CheckCircle, ShieldAlert, Shield } from "lucide-react";
import type { PredictionResult } from "@/lib/types";

interface SliderDef {
  key: string; label: string; unit: string; min: number; max: number; step: number; def: number;
}
const SLIDERS: SliderDef[] = [
  { key: "vibrationAmplitude", label: "Vibration (PPV)",    unit: "mm/s",    min: 0,    max: 50,   step: 0.5,   def: 2 },
  { key: "stressLevel",       label: "Rock Stress",         unit: "MPa",     min: 0,    max: 120,  step: 1,     def: 15 },
  { key: "displacement",      label: "Roof Convergence",    unit: "mm",      min: 0,    max: 75,   step: 0.5,   def: 3 },
  { key: "acousticEmission",  label: "Acoustic Emission",   unit: "cnt/10s", min: 0,    max: 500,  step: 5,     def: 20 },
  { key: "supportLoad",       label: "Support Load",        unit: "kN",      min: 10,   max: 300,  step: 5,     def: 60 },
  { key: "temperature",       label: "Temperature",         unit: "°C",      min: 18,   max: 55,   step: 0.5,   def: 27 },
  { key: "humidity",          label: "Humidity",             unit: "%",       min: 20,   max: 100,  step: 1,     def: 58 },
  { key: "methane",           label: "Methane (CH₄)",       unit: "% vol",   min: 0,    max: 5,    step: 0.05,  def: 0.1 },
  { key: "co",                label: "Carbon Monoxide",     unit: "ppm",     min: 0,    max: 100,  step: 1,     def: 3 },
];

const DEFAULTS = Object.fromEntries(SLIDERS.map(s => [s.key, s.def])) as Record<string, number>;

const StatusIcon = ({ label }: { label: number }) => {
  if (label === 2) return <ShieldAlert size={16} color="#f43f5e" />;
  if (label === 1) return <AlertTriangle size={16} color="#f59e0b" />;
  return               <CheckCircle   size={16} color="#22c55e" />;
};

export default function WhatIfPanel() {
  const [vals, setVals] = useState<Record<string, number>>(DEFAULTS);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);

  const run = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vals),
      });
      setResult(await res.json());
    } catch { /* ignore */ }
    setLoading(false);
  }, [vals]);

  const reset = () => {
    setVals(DEFAULTS);
    setResult(null);
  };

  // Color-code slider based on threshold
  const sliderColor = (key: string, value: number): string => {
    const thresholds: Record<string, [number, number]> = {
      vibrationAmplitude: [5, 12.5],
      stressLevel: [25, 50],
      displacement: [10, 25],
      acousticEmission: [50, 150],
      supportLoad: [100, 180],
      temperature: [30, 33.5],   // CMR 2017 Rule 130: 33.5°C wet-bulb max
      humidity: [75, 85],
      methane: [0.5, 1.0],
      co: [10, 25],
    };
    const t = thresholds[key];
    if (!t) return "#3b82f6";
    if (value >= t[1]) return "#f43f5e";
    if (value >= t[0]) return "#f59e0b";
    return "#10b981";
  };

  return (
    <div style={{
      background: "#0a0f1e",
      border: "1px solid #1e293b",
      borderRadius: 14,
      padding: "14px 16px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 14 }}>
        <Sliders size={14} color="#3b82f6" strokeWidth={2} />
        <span style={{
          fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.08em",
          textTransform: "uppercase", color: "#3b82f6",
        }}>What-If Scenario</span>
        <span style={{
          marginLeft: "auto", fontSize: "0.62rem", color: "#475569",
        }}>Adjust sensors → predict</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {SLIDERS.map(s => {
          const color = sliderColor(s.key, vals[s.key]);
          return (
            <div key={s.key}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: "0.66rem", color: "#94a3b8", fontWeight: 600 }}>
                  {s.label}
                </span>
                <span style={{ fontSize: "0.66rem", color, fontWeight: 700 }}>
                  {vals[s.key]} {s.unit}
                </span>
              </div>
              <input
                type="range"
                min={s.min} max={s.max} step={s.step}
                value={vals[s.key]}
                onChange={e => setVals(v => ({ ...v, [s.key]: parseFloat(e.target.value) }))}
                style={{ width: "100%", accentColor: color, height: 4 }}
              />
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button
          onClick={run}
          disabled={loading}
          style={{
            flex: 1, padding: "9px 0",
            background: loading ? "#1e293b" : "linear-gradient(135deg,#0891b2,#0f766e)",
            border: "none", borderRadius: 8, cursor: loading ? "default" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            color: "#fff", fontWeight: 700, fontSize: "0.72rem", letterSpacing: "0.06em",
            transition: "opacity 0.2s",
          }}
        >
          <Zap size={12} />
          {loading ? "COMPUTING..." : "RUN PREDICTION"}
        </button>
        <button
          onClick={reset}
          style={{
            padding: "9px 14px",
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: 8,
            cursor: "pointer",
            color: "#94a3b8",
            fontWeight: 600,
            fontSize: "0.72rem",
          }}
        >
          RESET
        </button>
      </div>

      {result && (
        <div style={{
          marginTop: 12, padding: "10px 12px",
          background: "#0f172a",
          border: `1px solid ${result.color}55`,
          borderLeft: `4px solid ${result.color}`,
          borderRadius: 10,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <StatusIcon label={result.label} />
            <span style={{ fontWeight: 800, fontSize: "0.8rem", color: result.color }}>
              {result.className}
            </span>
            {result.safetyOverride && (
              <span style={{
                display: "flex", alignItems: "center", gap: 3,
                background: "#7f1d1d", padding: "2px 8px", borderRadius: 99,
                fontSize: "0.58rem", color: "#fca5a5", fontWeight: 700,
              }}>
                <Shield size={10} /> SAFETY OVERRIDE
              </span>
            )}
            <span style={{
              marginLeft: "auto", fontWeight: 800, fontSize: "1rem", color: result.color,
            }}>
              {result.riskScore}%
            </span>
          </div>
          {result.overrideReason && (
            <div style={{ color: "#fca5a5", fontSize: "0.62rem", marginBottom: 6, fontWeight: 600 }}>
              Override: {result.overrideReason}
            </div>
          )}
          <div style={{
            display: "flex", gap: 8, marginBottom: 8,
            fontSize: "0.62rem", color: "#64748b",
          }}>
            {["Safe", "Warning", "Critical"].map((lbl, i) => (
              <span key={lbl}>
                {lbl}: <strong style={{ color: ["#22c55e", "#f59e0b", "#f43f5e"][i] }}>
                  {(result.probabilities[i] * 100).toFixed(0)}%
                </strong>
              </span>
            ))}
          </div>
          <p style={{
            fontSize: "0.65rem", color: "#94a3b8", margin: 0,
            borderTop: "1px solid #1e293b", paddingTop: 7, lineHeight: 1.5,
          }}>
            {result.recommendation}
          </p>
        </div>
      )}
    </div>
  );
}
