"use client";
/**
 * Top status bar: live clock, mine name, fleet status summary.
 * Updated: Correct location (Saoner, Nagpur — WCL Maharashtra)
 */
import { useEffect, useState } from "react";
import { Clock, Shield, AlertCircle, Radio, Wind, Award } from "lucide-react";

interface Props {
  activeSensors:  number;
  totalSensors:   number;
  criticalAlerts: number;
  worstRisk:      number;
  worstRiskColor: string;
  gasAlert?:      boolean;
}

export default function StatusBar({
  activeSensors, totalSensors, criticalAlerts,
  worstRisk, worstRiskColor, gasAlert = false,
}: Props) {
  const [now, setNow] = useState<Date | null>(null);
  const [blink, setBlink] = useState(true);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => { setNow(new Date()); setBlink(b => !b); }, 1000);
    return () => clearInterval(t);
  }, []);

  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-IN", { hour12: false }) + " IST";

  const overallStatus =
    criticalAlerts > 0 ? { label: "ALERT", color: "#f43f5e" } :
    gasAlert           ? { label: "GAS WARN", color: "#a855f7" } :
    worstRisk > 60     ? { label: "CAUTION", color: "#f59e0b" } :
                         { label: "NOMINAL", color: "#22c55e" };

  return (
    <div style={{
      display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12,
      background: "#060d1a",
      border: "1px solid #1e293b",
      borderRadius: 12,
      padding: "8px 16px",
      fontSize: "0.68rem",
    }}>
      {/* Mine name */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Shield size={12} color="#3b82f6" strokeWidth={2} />
        <span style={{ fontWeight: 800, color: "#e2e8f0", letterSpacing: "0.05em" }}>
          MINE ROOF AI
        </span>
        <span style={{ color: "#334155", fontSize: "0.6rem" }}>|</span>
        <span style={{ color: "#475569" }}>Saoner Mine No.1, Nagpur — WCL Maharashtra</span>
      </div>

      {/* Divider */}
      <div style={{ flex: 1 }} />

      {/* DGMS Compliance badge */}
      <div style={{
        display: "flex", alignItems: "center", gap: 4,
        background: "#0f291a",
        border: "1px solid #166534",
        borderRadius: 99,
        padding: "2px 10px",
      }}>
        <Award size={10} color="#22c55e" />
        <span style={{ color: "#4ade80", fontSize: "0.58rem", fontWeight: 700, letterSpacing: "0.04em" }}>
          DGMS COMPLIANT
        </span>
      </div>

      {/* Sensor fleet */}
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <Radio size={11} color="#3b82f6" />
        <span style={{ color: "#64748b" }}>Fleet:</span>
        <span style={{ color: "#38bdf8", fontWeight: 700 }}>
          {activeSensors}/{totalSensors}
        </span>
        <span style={{ color: "#475569" }}>online</span>
      </div>

      {/* Gas alert */}
      {gasAlert && (
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <Wind size={11} color="#a855f7" />
          <span style={{ color: "#a855f7", fontWeight: 700 }}>
            GAS ALERT
          </span>
        </div>
      )}

      {/* Critical alerts */}
      {criticalAlerts > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <AlertCircle size={11} color="#f43f5e" />
          <span style={{ color: "#f43f5e", fontWeight: 700 }}>
            {criticalAlerts} CRITICAL
          </span>
        </div>
      )}

      {/* Worst risk */}
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <span style={{ color: "#475569" }}>Max Risk:</span>
        <span style={{ color: worstRiskColor, fontWeight: 800 }}>
          {worstRisk.toFixed(0)}
        </span>
      </div>

      {/* Overall status pill */}
      <div style={{
        padding: "2px 10px",
        background: `${overallStatus.color}18`,
        border: `1px solid ${overallStatus.color}55`,
        borderRadius: 99,
        color: overallStatus.color,
        fontWeight: 800,
        letterSpacing: "0.08em",
        fontSize: "0.65rem",
      }}>
        {overallStatus.label}
      </div>

      {/* Live clock */}
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <Clock size={11} color="#475569" />
        <span style={{ color: "#475569", fontFamily: "monospace" }}>
          {now ? fmt(now) : "--:--:--"}
        </span>
        <span style={{
          width: 6, height: 6, borderRadius: "50%",
          background: blink ? "#22c55e" : "transparent",
          transition: "background 0.2s",
          display: "inline-block",
        }} />
      </div>
    </div>
  );
}
