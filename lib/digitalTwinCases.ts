import type { SensorSnapshot } from "./types";

export interface CaseProbability {
  id: string;
  title: string;
  probability: number;
  color: string;
  note: string;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function avg(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function normalize(v: number, lo: number, hi: number): number {
  if (hi <= lo) return 0;
  return clamp01((v - lo) / (hi - lo));
}

export function computeCaseProbabilities(snapshots: SensorSnapshot[]): CaseProbability[] {
  if (!snapshots.length) {
    return [
      {
        id: "no-data",
        title: "No Sensor Data",
        probability: 0,
        color: "#64748b",
        note: "Waiting for gateway feed or simulator tick.",
      },
    ];
  }

  const structural = snapshots.filter(s => !s.sensorId.startsWith("G-"));
  const gasSensors = snapshots.filter(s => s.sensorId.startsWith("G-"));

  const vib       = avg(structural.map(s => normalize(s.vibrationAmplitude, 0.3, 50)));
  const stress    = avg(structural.map(s => normalize(s.stressLevel, 5, 120)));
  const disp      = avg(structural.map(s => normalize(s.displacement, 0, 75)));
  const acoustic  = avg(structural.map(s => normalize(s.acousticEmission, 0, 500)));
  const support   = avg(structural.map(s => normalize(s.supportLoad, 20, 300)));
  const temp      = avg(snapshots.map(s => normalize(s.temperature, 18, 55)));
  const hum       = avg(snapshots.map(s => normalize(s.humidity, 30, 100)));
  const risk      = avg(structural.map(s => clamp01(s.riskScore / 100)));
  const dispRate  = avg(structural.map(s => normalize(s.displacementRate ?? 0, 0, 20)));

  // Gas readings (from gas sensors if available, else from structural)
  const ch4Source = gasSensors.length ? gasSensors : structural;
  const coSource  = gasSensors.length ? gasSensors : structural;
  const methane   = avg(ch4Source.map(s => normalize(s.methane ?? 0, 0, 5)));
  const co        = avg(coSource.map(s => normalize(s.co ?? 0, 0, 100)));

  // ── Case probabilities ─────────────────────────────────────────────────
  const blasting    = clamp01(0.40 * vib + 0.30 * acoustic + 0.20 * stress + 0.10 * co);
  const creep       = clamp01(0.35 * disp + 0.25 * stress + 0.20 * support + 0.20 * dispRate);
  const waterGas    = clamp01(0.25 * hum + 0.20 * temp + 0.20 * methane + 0.15 * co + 0.10 * acoustic + 0.10 * risk);
  const collapse    = clamp01(0.25 * stress + 0.20 * disp + 0.15 * acoustic + 0.15 * support + 0.10 * dispRate + 0.10 * risk + 0.05 * vib);
  const gasAccum    = clamp01(0.45 * methane + 0.30 * co + 0.15 * hum + 0.10 * temp);
  const rapidConv   = clamp01(0.50 * dispRate + 0.25 * disp + 0.15 * stress + 0.10 * acoustic);

  return [
    {
      id: "blasting",
      title: "Blasting Shock Window",
      probability: Math.round(blasting * 100),
      color: "#f59e0b",
      note: "Driven by PPV vibration and acoustic burst density. Ref: DGMS Circular 7/1997.",
    },
    {
      id: "creep",
      title: "Slow Creep Deformation",
      probability: Math.round(creep * 100),
      color: "#fb7185",
      note: "Sustained displacement drift + stress ramp. Check extensometer readings.",
    },
    {
      id: "gas-accumulation",
      title: "Gas Accumulation Risk",
      probability: Math.round(gasAccum * 100),
      color: "#a855f7",
      note: "CH₄ + CO levels rising. CMR 2017 Rule 176: evacuate at 1.5% CH₄.",
    },
    {
      id: "rapid-convergence",
      title: "Rapid Convergence",
      probability: Math.round(rapidConv * 100),
      color: "#f97316",
      note: "Displacement velocity exceeding safe rate. Precursor to sudden roof fall.",
    },
    {
      id: "water-gas",
      title: "Water/Gas Disturbance",
      probability: Math.round(waterGas * 100),
      color: "#22d3ee",
      note: "Humidity, temp, and gas ingress indicate possible water/gas inrush.",
    },
    {
      id: "collapse",
      title: "Imminent Roof Fall",
      probability: Math.round(collapse * 100),
      color: "#ef4444",
      note: "Composite from all geomechanics indicators. HIGHEST PRIORITY.",
    },
  ];
}
