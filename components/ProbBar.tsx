"use client";
import { BarChart, Bar, XAxis, YAxis, Cell, Tooltip,
         ResponsiveContainer, LabelList } from "recharts";
import { Activity } from "lucide-react";

interface Props { probabilities: [number, number, number] }

const COLORS = ["#10b981", "#f59e0b", "#f43f5e"];
const LABELS = ["Safe", "Warning", "Critical"];

export default function ProbBar({ probabilities }: Props) {
  const data = LABELS.map((name, i) => ({
    name,
    value: +(probabilities[i] * 100).toFixed(1),
    color: COLORS[i],
  }));

  const dominant = data.reduce((a, b) => a.value > b.value ? a : b);

  return (
    <div style={{
      background: "#0f172a", border: "1px solid #1e293b",
      borderRadius: 14, padding: "12px 10px 8px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
        <Activity size={13} color="#64748b" strokeWidth={2} />
        <span style={{ fontSize: "0.65rem", color: "#64748b", fontWeight: 700,
                       letterSpacing: "0.1em", textTransform: "uppercase" }}>
          Class Confidence
        </span>
        <span style={{
          marginLeft: "auto",
          background: `${dominant.color}22`,
          color: dominant.color,
          fontSize: "0.62rem", fontWeight: 700,
          padding: "2px 8px", borderRadius: 20,
        }}>
          {dominant.name} {dominant.value}%
        </span>
      </div>

      {/* Horizontal progress bars */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {data.map((d) => (
          <div key={d.name}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
              <span style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 600 }}>{d.name}</span>
              <span style={{ fontSize: "0.7rem", color: d.color, fontWeight: 700 }}>{d.value}%</span>
            </div>
            <div style={{ background: "#1e293b", borderRadius: 99, height: 7, overflow: "hidden" }}>
              <div style={{
                width: `${d.value}%`, height: "100%",
                background: `linear-gradient(90deg, ${d.color}66, ${d.color})`,
                borderRadius: 99,
                transition: "width 0.6s ease",
                boxShadow: d.value > 50 ? `0 0 8px ${d.color}55` : "none",
              }} />
            </div>
          </div>
        ))}
      </div>

      {/* Mini recharts bar */}
      <div style={{ marginTop: 12, opacity: 0.8 }}>
        <ResponsiveContainer width="100%" height={52}>
          <BarChart data={data} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
            <XAxis dataKey="name" tick={{ fill: "#334155", fontSize: 8 }}
                   axisLine={false} tickLine={false} />
            <YAxis tick={false} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ background: "#1e293b", border: "1px solid #334155",
                              borderRadius: 6, fontSize: 11 }}
              itemStyle={{ color: "#e2e8f0" }}
              formatter={(v: number) => [`${v}%`]}
              cursor={{ fill: "rgba(255,255,255,0.03)" }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36}>
              <LabelList dataKey="value" position="top"
                         style={{ fill: "#334155", fontSize: 7 }}
                         formatter={(v: number) => `${v}%`} />
              {data.map((d, i) => <Cell key={i} fill={`${d.color}88`} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
