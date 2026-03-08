"use client";
import { Bell, MapPin, ShieldAlert, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { AlertEntry } from "@/lib/types";

interface Props { alerts: AlertEntry[] }

const CLR: Record<number, string> = { 1: "#f59e0b", 2: "#f43f5e" };
const BG:  Record<number, string> = { 1: "rgba(245,158,11,0.07)", 2: "rgba(244,63,94,0.07)" };
const BORDER: Record<number, string> = { 1: "#f59e0b55", 2: "#f43f5e55" };

export default function AlertLog({ alerts }: Props) {
  if (alerts.length === 0) {
    return (
      <div style={{
        background: "#0f172a", border: "1px solid #1e293b",
        borderRadius: 14, padding: 20,
        display: "flex", flexDirection: "column",
        alignItems: "center", gap: 8, height: "100%",
        justifyContent: "center",
      }}>
        <CheckCircle2 size={28} color="#10b981" strokeWidth={1.5} />
        <p style={{ color: "#475569", fontSize: "0.82rem", fontWeight: 600 }}>
          All sensors nominal — no active alerts
        </p>
      </div>
    );
  }

  return (
    <div style={{
      background: "#0f172a", border: "1px solid #1e293b",
      borderRadius: 14, padding: 14,
      display: "flex", flexDirection: "column", gap: 8,
      overflowY: "auto", maxHeight: 360,
    }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
        <Bell size={13} color="#94a3b8" strokeWidth={2} />
        <span style={{ fontSize: "0.65rem", color: "#64748b", fontWeight: 700,
                       letterSpacing: "0.1em", textTransform: "uppercase" }}>
          Alert Log
        </span>
        <span style={{
          marginLeft: "auto",
          background: alerts.length > 0 ? "#f43f5e22" : "#10b98122",
          color: alerts.length > 0 ? "#f43f5e" : "#10b981",
          fontSize: "0.65rem", fontWeight: 700,
          padding: "2px 8px", borderRadius: 20,
        }}>
          {alerts.length} active
        </span>
      </div>

      {alerts.slice(0, 15).map((a, i) => (
        <div key={i} style={{
          background: BG[a.label] ?? "rgba(245,158,11,0.07)",
          border: `1px solid ${BORDER[a.label] ?? BORDER[1]}`,
          borderLeft: `4px solid ${CLR[a.label] ?? CLR[1]}`,
          borderRadius: 8,
          padding: "10px 12px",
          animation: a.label === 2 ? "blink 1.2s step-start infinite" : "none",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {a.label === 2
                ? <ShieldAlert size={13} color={CLR[a.label]} strokeWidth={2.5} />
                : <AlertTriangle size={13} color={CLR[a.label]} strokeWidth={2.5} />}
              <span style={{ color: CLR[a.label], fontWeight: 700, fontSize: "0.78rem" }}>
                [{a.time}]  {a.sensorId} — {a.className}
              </span>
            </div>
            <span style={{
              color: CLR[a.label], fontWeight: 700, fontSize: "0.75rem",
              background: `${CLR[a.label]}22`, padding: "2px 7px", borderRadius: 4,
            }}>
              {a.riskScore}%
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 4 }}>
            <MapPin size={10} color="#475569" strokeWidth={2} />
            <span style={{ color: "#475569", fontSize: "0.7rem" }}>{a.location}</span>
          </div>
          <p style={{ color: "#94a3b8", fontSize: "0.72rem", marginTop: 3, lineHeight: 1.4 }}>
            {a.message}
          </p>
        </div>
      ))}
    </div>
  );
}
