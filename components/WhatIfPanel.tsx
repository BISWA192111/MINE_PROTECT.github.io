"use client";
/**
 * Interactive "What-If" panel: adjust sensor sliders → get live AI prediction.
 */
import { useState, useCallback } from "react";
import { Sliders, Zap, AlertTriangle, CheckCircle, ShieldAlert } from "lucide-react";
import type { PredictionResult } from "@/lib/types";

interface SliderDef {
  key: string; label: string; unit: string; min: number; max: number; step: number; def: number;
}
const SLIDERS: SliderDef[] = [
  { key: "vibrationAmplitude", label: "Vibration",        unit: "mm/s",  min: 0,  max: 12,  step: 0.1,  def: 2 },
  { key: "stressLevel",       label: "Stress Level",      unit: "MPa",   min: 0,  max: 30,  step: 0.5,  def: 8 },
  { key: "displacement",      label: "Displacement",      unit: "mm",    min: 0,  max: 20,  step: 0.5,  def: 5 },
  { key: "acousticEmission",  label: "Acoustic Emission", unit: "dB",    min: 40, max: 110, step: 1,    def: 60 },
  { key: "supportLoad",       label: "Support Load",      unit: "kN",    min: 10, max: 150, step: 1,    def: 60 },
  { key: "humidity",          label: "Humidity",          unit: "%",     min: 30, max: 100, step: 1,    def: 65 },
  { key: "temperature",       label: "Temperature",       unit: "C",     min: 20, max: 45,  step: 0.5,  def: 28 },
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
        {SLIDERS.map(s => (
          <div key={s.key}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
              <span style={{ fontSize: "0.66rem", color: "#94a3b8", fontWeight: 600 }}>
                {s.label}
              </span>
              <span style={{ fontSize: "0.66rem", color: "#38bdf8", fontWeight: 700 }}>
                {vals[s.key]} {s.unit}
              </span>
            </div>
            <input
              type="range"
              min={s.min} max={s.max} step={s.step}
              value={vals[s.key]}
              onChange={e => setVals(v => ({ ...v, [s.key]: parseFloat(e.target.value) }))}
              style={{ width: "100%", accentColor: "#3b82f6", height: 4 }}
            />
          </div>
        ))}
      </div>

      <button
        onClick={run}
        disabled={loading}
        style={{
          marginTop: 14, width: "100%", padding: "9px 0",
          background: loading ? "#1e293b" : "linear-gradient(135deg,#1d4ed8,#7c3aed)",
          border: "none", borderRadius: 8, cursor: loading ? "default" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          color: "#fff", fontWeight: 700, fontSize: "0.72rem", letterSpacing: "0.06em",
          transition: "opacity 0.2s",
        }}
      >
        <Zap size={12} />
        {loading ? "COMPUTING..." : "RUN PREDICTION"}
      </button>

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
              {result.label}
            </span>
            <span style={{
              marginLeft: "auto", fontWeight: 800, fontSize: "1rem", color: result.color,
            }}>
              {result.riskScore.toFixed(1)}
            </span>
          </div>
          <div style={{
            display: "flex", gap: 8, marginBottom: 8,
            fontSize: "0.62rem", color: "#64748b",
          }}>
            {["STABLE","UNSTABLE","COLLAPSE_RISK"].map((lbl, i) => (
              <span key={lbl}>
                {lbl}: <strong style={{ color: "#94a3b8" }}>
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
