"use client";
/**
 * Advanced area chart with gradient fill + threshold lines. No emojis.
 */
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine,
  ResponsiveContainer, CartesianGrid,
} from "recharts";
import type { HistoryPoint, FeatureKey } from "@/lib/types";
import { TrendingUp } from "lucide-react";

interface Props {
  data:      HistoryPoint[];
  feature:   FeatureKey | "riskScore";
  label:     string;
  warn?:     number;
  critical?: number;
  unit?:     string;
  color?:    string;
  compact?:  boolean;
}

export default function TrendChart({
  data, feature, label, warn, critical,
  unit = "", color = "#3b82f6", compact = false,
}: Props) {
  const gradId  = `grad_${feature}`;
  const last    = data[data.length - 1];
  const lastVal = last ? (last as never)[feature] as number : 0;

  const lineColor =
    critical && lastVal >= critical ? "#f43f5e" :
    warn     && lastVal >= warn     ? "#f59e0b" : color;

  return (
    <div style={{
      background: "#0f172a",
      border: "1px solid #1e293b",
      borderRadius: 12,
      padding: compact ? "8px 6px 4px" : "10px 8px 6px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 6 }}>
        <TrendingUp size={11} color="#475569" strokeWidth={2} />
        <span style={{
          fontSize: "0.64rem", color: "#64748b",
          fontWeight: 700, letterSpacing: "0.06em",
          textTransform: "uppercase", flex: 1,
        }}>{label}</span>
        {last && (
          <span style={{ fontSize: "0.72rem", color: lineColor, fontWeight: 700 }}>
            {lastVal} {unit}
          </span>
        )}
      </div>

      <ResponsiveContainer width="100%" height={compact ? 90 : 128}>
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -26, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"   stopColor={lineColor} stopOpacity={0.28} />
              <stop offset="95%"  stopColor={lineColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="timestamp"
            tick={{ fill: "#334155", fontSize: 8 }}
            tickLine={false} axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "#334155", fontSize: 8 }}
            tickLine={false} axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "#1e293b", border: "1px solid #334155",
              borderRadius: 8, fontSize: 11,
            }}
            labelStyle={{ color: "#64748b", fontSize: 10 }}
            itemStyle={{ color: lineColor, fontWeight: 600 }}
            formatter={(val: number) => [`${val} ${unit}`, label]}
            cursor={{ stroke: lineColor, strokeWidth: 1, strokeDasharray: "3 3" }}
          />
          {warn && (
            <ReferenceLine y={warn} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1.2}
              label={{ value: `W${warn}`, fill: "#f59e0b", fontSize: 7, position: "insideTopLeft" }} />
          )}
          {critical && (
            <ReferenceLine y={critical} stroke="#f43f5e" strokeDasharray="4 3" strokeWidth={1.2}
              label={{ value: `C${critical}`, fill: "#f43f5e", fontSize: 7, position: "insideTopLeft" }} />
          )}
          <Area
            type="monotone"
            dataKey={feature}
            stroke={lineColor}
            strokeWidth={2}
            fill={`url(#${gradId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}


