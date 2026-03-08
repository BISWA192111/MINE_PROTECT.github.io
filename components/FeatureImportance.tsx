"use client";
/**
 * Shows the AI predictor's feature weights as horizontal bars.
 */
import { Brain } from "lucide-react";

const FEATURES = [
  { key: "stressLevel",       label: "Stress Level",        weight: 0.28, color: "#f43f5e" },
  { key: "displacement",      label: "Displacement",         weight: 0.22, color: "#f97316" },
  { key: "acousticEmission",  label: "Acoustic Emission",    weight: 0.18, color: "#f59e0b" },
  { key: "supportLoad",       label: "Support Load",         weight: 0.14, color: "#3b82f6" },
  { key: "vibrationAmplitude",label: "Vibration Amplitude",  weight: 0.10, color: "#8b5cf6" },
  { key: "humidity",          label: "Humidity",             weight: 0.05, color: "#06b6d4" },
  { key: "temperature",       label: "Temperature",          weight: 0.03, color: "#10b981" },
];

export default function FeatureImportance() {
  return (
    <div style={{
      background: "#0a0f1e",
      border: "1px solid #1e293b",
      borderRadius: 14,
      padding: "14px 16px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 14 }}>
        <Brain size={14} color="#8b5cf6" strokeWidth={2} />
        <span style={{
          fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.08em",
          textTransform: "uppercase", color: "#8b5cf6",
        }}>AI Feature Weights</span>
        <span style={{
          marginLeft: "auto", fontSize: "0.62rem", color: "#475569",
        }}>RF + GB ensemble</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {FEATURES.map(f => (
          <div key={f.key}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: "0.66rem", color: "#94a3b8", fontWeight: 600 }}>
                {f.label}
              </span>
              <span style={{ fontSize: "0.66rem", color: f.color, fontWeight: 700 }}>
                {(f.weight * 100).toFixed(0)}%
              </span>
            </div>
            <div style={{
              height: 6, borderRadius: 99,
              background: "#1e293b", overflow: "hidden",
            }}>
              <div style={{
                height: "100%",
                width: `${f.weight * 100}%`,
                background: `linear-gradient(90deg, ${f.color}88, ${f.color})`,
                borderRadius: 99,
                boxShadow: `0 0 8px ${f.color}55`,
                transition: "width 0.4s ease",
              }} />
            </div>
          </div>
        ))}
      </div>

      <div style={{
        marginTop: 12, padding: "7px 10px",
        background: "#0f172a", borderRadius: 8,
        fontSize: "0.62rem", color: "#475569",
        borderLeft: "3px solid #334155",
      }}>
        Weights derived from DGMS India mine safety parameters.
        Stress + Displacement = 50% of risk score.
      </div>
    </div>
  );
}
