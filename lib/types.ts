// ──────────────────────────────────────────────────────────────
// Shared types for Mine Roof AI – TeXmin
// ──────────────────────────────────────────────────────────────

export type RiskLabel = 0 | 1 | 2;   // 0 Safe | 1 Warning | 2 Critical

export interface SensorReading {
  timestamp:           string;
  sensorId:            string;
  location:            string;
  vibrationAmplitude:  number;   // mm/s
  stressLevel:         number;   // MPa
  displacement:        number;   // mm (roof sag)
  acousticEmission:    number;   // counts / 10 s
  supportLoad:         number;   // kN
  temperature:         number;   // °C
  humidity:            number;   // %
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
  | "humidity";

export interface AlertEntry {
  time:     string;
  sensorId: string;
  location: string;
  label:    RiskLabel;
  className:string;
  icon:     string;
  message:  string;
  riskScore:number;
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
  riskScore:          number;
  label:              RiskLabel;
}
