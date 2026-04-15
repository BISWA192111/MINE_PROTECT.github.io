// ──────────────────────────────────────────────────────────────
// Shared types for Mine Roof AI – TeXmin
// Research-backed units & thresholds (DGMS India / CMR 2017)
// ──────────────────────────────────────────────────────────────

export type RiskLabel = 0 | 1 | 2;   // 0 Safe | 1 Warning | 2 Critical

export interface SensorReading {
  timestamp:           string;
  sensorId:            string;
  location:            string;
  vibrationAmplitude:  number;   // mm/s  (PPV – Peak Particle Velocity)
  stressLevel:         number;   // MPa   (Uniaxial Compressive Stress)
  displacement:        number;   // mm    (Roof convergence / sag)
  acousticEmission:    number;   // counts / 10 s  (AE event count)
  supportLoad:         number;   // kN    (Hydraulic prop load)
  temperature:         number;   // °C    (CMR 2017 Rule 130)
  humidity:            number;   // %     (Water ingress indicator)
  methane:             number;   // % vol (CH₄ – CMR 2017 Rule 176)
  co:                  number;   // ppm   (Carbon Monoxide)
  displacementRate:    number;   // mm/hr (Convergence velocity)
  scenario:            ScenarioMode;
}

export interface PredictionResult {
  label:           RiskLabel;
  className:       string;
  probabilities:   [number, number, number];  // [safe, warn, crit]
  riskScore:       number;                    // 0 – 100
  color:           string;
  icon:            string;
  recommendation:  string;
  safetyOverride:  boolean;                   // true if rule-based override trumped ML
  overrideReason?: string;                    // which parameter triggered override
}

export interface SensorSnapshot extends SensorReading, PredictionResult {}

export type ScenarioMode =
  | "NORMAL"
  | "BLASTING"
  | "SLOW_CREEP"
  | "COLLAPSE_RISK";

export interface ThresholdConfig {
  warn:     number;
  critical: number;
  unit:     string;
  max:      number;
}

export type FeatureKey =
  | "vibrationAmplitude"
  | "stressLevel"
  | "displacement"
  | "acousticEmission"
  | "supportLoad"
  | "temperature"
  | "humidity"
  | "methane"
  | "co";

export interface AlertEntry {
  time:      string;
  sensorId:  string;
  location:  string;
  label:     RiskLabel;
  className: string;
  icon:      string;
  message:   string;
  riskScore: number;
  gasAlert?: boolean;
  overrideReason?: string;
}

export interface HistoryPoint {
  timestamp:          string;
  vibrationAmplitude: number;
  stressLevel:        number;
  displacement:       number;
  acousticEmission:   number;
  supportLoad:        number;
  temperature:        number;
  humidity:           number;
  methane:            number;
  co:                 number;
  displacementRate:   number;
  riskScore:          number;
  label:              RiskLabel;
}

/** Blueprint SVG coordinates for sensor placement */
export interface SensorPosition {
  sensorId: string;
  svgX: number;
  svgY: number;
  depth: string;        // e.g. "~180m"
  zone:  string;        // e.g. "5 Dip / 31L Junction"
}
