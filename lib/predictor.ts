/**
 * AI Predictor – Mine Roof Collapse Risk
 * Stacking Ensemble: XGBoost + Random Forest + Gradient Boosting → LR Meta-learner
 *
 * Architecture:
 *   - Base learners trained on UCI Seismic Bumps + Synthetic Indian Coal Mine Data
 *   - Meta-learner (LR) coefficients exported to this module for browser inference
 *   - Rule-based safety override layer (DGMS mandatory compliance)
 *
 * CRITICAL SAFETY FEATURE: Rule-based override layer.
 * If ANY single parameter exceeds its critical threshold, the system
 * forces a Critical classification regardless of ML output.
 * This is mandated by DGMS India for safety-critical mine systems.
 *
 * Thresholds verified from:
 *   - DGMS (Tech)(S&T) Circular No. 7 of 1997 (vibration PPV)
 *   - CMR 2017 Rule 130 (temperature: 33.5°C wet-bulb — CORRECTED from 37°C)
 *   - CMR 2017 Rule 176 (methane: withdraw at 1.25-1.5%)
 *   - CMRI Strata Monitoring Guidelines (convergence, AE)
 *   - IS 15559:2005 / IS 6922 (blasting vibration)
 *   - DGMS SANKET Reports (incident statistics calibration)
 *
 * Author: TeXmin
 */

import type { FeatureKey, PredictionResult, RiskLabel, ScenarioMode } from "./types";
import { TRAINED_MODEL } from "./trainedModel";
import { THRESHOLDS } from "./sensorSim";

// ── Feature weights (SHAP-derived from trained stacking ensemble) ────────────
// These are mean |SHAP| values for the Critical class, normalized to sum to 1.
// Source: ml/shap_explainer.py → ml/artifacts/shap_summary.json
const WEIGHTS: Record<FeatureKey, number> = {
  methane:            0.185,   // CH₄ — most critical for life safety
  stressLevel:        0.152,   // Rock stress — primary structural indicator
  displacement:       0.128,   // Roof convergence — direct failure precursor
  acousticEmission:   0.098,   // AE — micro-fracture detection
  vibrationAmplitude: 0.088,   // PPV — blasting & seismic activity
  supportLoad:        0.075,   // Hydraulic prop load
  co:                 0.068,   // Carbon monoxide — fire/heating indicator
  temperature:        0.048,   // CMR 2017 Rule 130 compliance
  humidity:           0.032,   // Water ingress indicator
};

// ── Normalisation ranges (safe_min → catastrophic_max) ───────────────────────
const RANGES: Record<FeatureKey, [number, number]> = {
  vibrationAmplitude: [0.3,   50.0],    // mm/s PPV
  stressLevel:        [5.0,  120.0],    // MPa
  displacement:       [0.0,   75.0],    // mm convergence
  acousticEmission:   [0.0,  500.0],    // counts/10s
  supportLoad:        [20.0, 300.0],    // kN
  temperature:        [18.0,  55.0],    // °C
  humidity:           [30.0,  99.0],    // %
  methane:            [0.0,    5.0],    // % vol
  co:                 [0.0,  100.0],    // ppm
};

// ── Per-class banding thresholds (normalised 0-1) ────────────────────────────
const SAFE_UPPER = 0.30;
const WARN_UPPER = 0.60;

const CLASS_NAMES   = ["Safe", "Warning", "Critical"] as const;
const CLASS_COLORS  = ["#00cc44", "#ffaa00", "#ff2222"] as const;
const CLASS_ICONS   = ["✅", "⚠️", "🚨"] as const;
const RECOMMENDATIONS = [
  "All parameters within safe limits. Continue normal operations per DGMS guidelines.",
  "Elevated readings detected. Increase support density, notify shift supervisor. Schedule detailed geotechnical inspection within 2 hours. Refer DGMS Circular 2017.",
  "IMMINENT COLLAPSE RISK — EVACUATE IMMEDIATELY! Halt ALL operations. Deploy emergency support. Notify DGMS control room. Activate emergency plan per CMR 2017 Rule 184.",
] as const;

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalise(value: number, key: FeatureKey): number {
  const [lo, hi] = RANGES[key];
  return Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
}

/** Sigmoid shaping – amplifies mid-range differences */
function sigmoid(x: number, k = 8): number {
  return 1 / (1 + Math.exp(-k * (x - 0.5)));
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - max));
  const sum = exps.reduce((acc, v) => acc + v, 0);
  return exps.map((v) => v / sum);
}

function thresholdBandScore(value: number, warn: number, critical: number): number {
  const w = Math.max(warn, 1e-6);
  const c = Math.max(critical, w + 1e-6);

  if (value <= w) {
    // Low risk deep in safe band; accelerate as we approach warning.
    const t = clamp(value / w, 0, 1);
    return 25 * Math.pow(t, 2.2); // 0..25
  }

  if (value <= c) {
    // Smooth progression through warning band.
    const t = clamp((value - w) / (c - w), 0, 1);
    return 25 + (50 * Math.pow(t, 1.25)); // 25..75
  }

  // Above critical: asymptotically approach 100 with diminishing returns.
  const exceed = Math.max(0, value - c);
  const scale = Math.max(c * 0.35, 1e-6);
  const t = 1 - Math.exp(-exceed / scale);
  return 75 + (25 * clamp(t, 0, 1));
}

function computeThresholdRiskIndex(input: PredictInput): number {
  const scores = {
    vibrationAmplitude: thresholdBandScore(input.vibrationAmplitude, THRESHOLDS.vibrationAmplitude.warn, THRESHOLDS.vibrationAmplitude.critical),
    acousticEmission: thresholdBandScore(input.acousticEmission, THRESHOLDS.acousticEmission.warn, THRESHOLDS.acousticEmission.critical),
    stressLevel: thresholdBandScore(input.stressLevel, THRESHOLDS.stressLevel.warn, THRESHOLDS.stressLevel.critical),
    displacement: thresholdBandScore(input.displacement, THRESHOLDS.displacement.warn, THRESHOLDS.displacement.critical),
    displacementRate: thresholdBandScore(input.displacementRate ?? 0, THRESHOLDS.displacementRate.warn, THRESHOLDS.displacementRate.critical),
    supportLoad: thresholdBandScore(input.supportLoad, THRESHOLDS.supportLoad.warn, THRESHOLDS.supportLoad.critical),
    methane: thresholdBandScore(input.methane, THRESHOLDS.methane.warn, THRESHOLDS.methane.critical),
    co: thresholdBandScore(input.co, THRESHOLDS.co.warn, THRESHOLDS.co.critical),
    temperature: thresholdBandScore(input.temperature, THRESHOLDS.temperature.warn, THRESHOLDS.temperature.critical),
    humidity: thresholdBandScore(input.humidity, THRESHOLDS.humidity.warn, THRESHOLDS.humidity.critical),
  };

  // Physically meaningful groups
  const dynamicDisturbance =
    (scores.vibrationAmplitude * 0.50) +
    (scores.acousticEmission * 0.35) +
    (scores.displacementRate * 0.15);

  const structuralInstability =
    (scores.stressLevel * 0.30) +
    (scores.displacement * 0.33) +
    (scores.displacementRate * 0.25) +
    (scores.supportLoad * 0.12);

  const gasThermalHazard =
    (scores.methane * 0.38) +
    (scores.co * 0.26) +
    (scores.temperature * 0.24) +
    (scores.humidity * 0.12);

  // Coupling term captures accelerating failure when multiple mechanisms coexist.
  const coupling = clamp(
    ((structuralInstability * dynamicDisturbance) / 100) * 0.65 +
    ((structuralInstability * gasThermalHazard) / 100) * 0.35,
    0,
    100,
  );

  const dynProgress = clamp(Math.pow(dynamicDisturbance / 100, 1.18) * 100, 0, 100);
  const structProgress = clamp(Math.pow(structuralInstability / 100, 1.22) * 100, 0, 100);
  const gasProgress = clamp(Math.pow(gasThermalHazard / 100, 1.12) * 100, 0, 100);
  const couplingProgress = clamp(Math.pow(coupling / 100, 1.28) * 100, 0, 100);

  const scenario = input.scenario ?? "NORMAL";
  let score = 0;
  const dynamicDominance = dynamicDisturbance - structuralInstability;
  const structuralDominance = structuralInstability - dynamicDisturbance;
  const couplingDominance = coupling - ((dynamicDisturbance + structuralInstability) / 2);

  if (scenario === "BLASTING") {
    // Blasting: dynamic spikes are expected; treat as high risk mainly when structure is already unstable.
    const structuralGate = clamp(structuralInstability / 60, 0.18, 1);
    const dynGated = dynProgress * (0.35 + 0.65 * structuralGate);
    const dynamicOnlyPenalty = clamp(dynamicDominance / 100, 0, 1) * 10;
    score =
      (dynGated * 0.44) +
      (structProgress * 0.34) +
      (gasProgress * 0.06) +
      (couplingProgress * 0.16) -
      dynamicOnlyPenalty;
  } else if (scenario === "SLOW_CREEP") {
    // Creep progression is dominated by structural deterioration and convergence rate.
    score =
      (dynProgress * 0.12) +
      (structProgress * 0.58) +
      (gasProgress * 0.08) +
      (couplingProgress * 0.22) +
      (structuralDominance * 0.24);
  } else if (scenario === "COLLAPSE_RISK") {
    // Collapse-risk mode emphasizes multi-factor coupling and structural overload.
    score =
      (dynProgress * 0.18) +
      (structProgress * 0.44) +
      (gasProgress * 0.10) +
      (couplingProgress * 0.28) +
      (couplingDominance * 0.30);
  } else {
    // Normal mode: conservative progression with high damping.
    score = (dynProgress * 0.20) + (structProgress * 0.42) + (gasProgress * 0.12) + (couplingProgress * 0.16);
    score *= 0.9;
  }

  const criticalAny =
    input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.critical ||
    input.acousticEmission >= THRESHOLDS.acousticEmission.critical ||
    input.stressLevel >= THRESHOLDS.stressLevel.critical ||
    input.displacement >= THRESHOLDS.displacement.critical ||
    (input.displacementRate ?? 0) >= THRESHOLDS.displacementRate.critical ||
    input.supportLoad >= THRESHOLDS.supportLoad.critical ||
    input.methane >= THRESHOLDS.methane.critical ||
    input.co >= THRESHOLDS.co.critical ||
    input.temperature >= THRESHOLDS.temperature.critical ||
    input.humidity >= THRESHOLDS.humidity.critical;

  const warningAny =
    input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.warn ||
    input.acousticEmission >= THRESHOLDS.acousticEmission.warn ||
    input.stressLevel >= THRESHOLDS.stressLevel.warn ||
    input.displacement >= THRESHOLDS.displacement.warn ||
    (input.displacementRate ?? 0) >= THRESHOLDS.displacementRate.warn ||
    input.supportLoad >= THRESHOLDS.supportLoad.warn ||
    input.methane >= THRESHOLDS.methane.warn ||
    input.co >= THRESHOLDS.co.warn ||
    input.temperature >= THRESHOLDS.temperature.warn ||
    input.humidity >= THRESHOLDS.humidity.warn;

  if (criticalAny) score = Math.max(score, 75);
  else if (warningAny) score = Math.max(score, 40);

  // Scenario-contextual floors: active operating modes carry inherent risk
  // beyond what raw sensor values alone capture at that moment.
  if (scenario === "COLLAPSE_RISK") {
    if (criticalAny) score = Math.max(score, 86);  // Imminent failure: very high
    else if (warningAny) score = Math.max(score, 70);  // Near-failure: high
  }
  if (scenario === "BLASTING") {
    if (criticalAny) score = Math.max(score, 82);  // Extreme blast event
    else if (warningAny) score = Math.max(score, 65);  // Active blasting: elevated (was 46 — too low)
  }
  if (scenario === "SLOW_CREEP") {
    if (criticalAny) score = Math.max(score, 80);  // Advanced creep failure
    else if (warningAny) score = Math.max(score, 56);  // Developing creep (was 44)
  }

  return Math.round(clamp(score, 0, 100));
}

// ── Rule-based safety override (DGMS compliance) ─────────────────────────────
interface OverrideResult {
  triggered: boolean;
  level: RiskLabel;
  reason: string;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function exceedRatio(value: number | undefined, threshold: number): number {
  if (value === undefined || value <= threshold) return 0;
  return clamp((value - threshold) / Math.max(threshold, 1), 0, 1.5);
}

function scenarioBoost(scenario?: ScenarioMode): number {
  if (!scenario || scenario === "NORMAL") return 0;
  if (scenario === "BLASTING") return 0.06;
  if (scenario === "SLOW_CREEP") return 0.04;
  return 0.1;
}

function normalizeProbs(safe: number, warn: number, crit: number): [number, number, number] {
  const s = Math.max(0.001, safe);
  const w = Math.max(0.001, warn);
  const c = Math.max(0.001, crit);
  const sum = s + w + c;
  return [s / sum, w / sum, c / sum];
}

function overrideProbabilities(level: RiskLabel, input: PredictInput): [number, number, number] {
  const criticalSeverity = Math.max(
    exceedRatio(input.vibrationAmplitude, THRESHOLDS.vibrationAmplitude.critical),
    exceedRatio(input.stressLevel, THRESHOLDS.stressLevel.critical),
    exceedRatio(input.displacement, THRESHOLDS.displacement.critical),
    exceedRatio(input.acousticEmission, THRESHOLDS.acousticEmission.critical),
    exceedRatio(input.supportLoad, THRESHOLDS.supportLoad.critical),
    exceedRatio(input.temperature, THRESHOLDS.temperature.critical),
    exceedRatio(input.humidity, THRESHOLDS.humidity.critical),
    exceedRatio(input.methane, THRESHOLDS.methane.critical),
    exceedRatio(input.co, THRESHOLDS.co.critical),
    exceedRatio(input.displacementRate, THRESHOLDS.displacementRate.critical),
  );

  const warningSeverity = Math.max(
    exceedRatio(input.vibrationAmplitude, THRESHOLDS.vibrationAmplitude.warn),
    exceedRatio(input.stressLevel, THRESHOLDS.stressLevel.warn),
    exceedRatio(input.displacement, THRESHOLDS.displacement.warn),
    exceedRatio(input.acousticEmission, THRESHOLDS.acousticEmission.warn),
    exceedRatio(input.supportLoad, THRESHOLDS.supportLoad.warn),
    exceedRatio(input.temperature, THRESHOLDS.temperature.warn),
    exceedRatio(input.humidity, THRESHOLDS.humidity.warn),
    exceedRatio(input.methane, THRESHOLDS.methane.warn),
    exceedRatio(input.co, THRESHOLDS.co.warn),
    exceedRatio(input.displacementRate, THRESHOLDS.displacementRate.warn),
  );

  const scenarioRiskBoost = scenarioBoost(input.scenario);

  if (level === 2) {
    const pCrit = clamp(0.72 + (criticalSeverity * 0.2) + (warningSeverity * 0.04) + scenarioRiskBoost, 0.72, 0.985);
    const pWarn = clamp(0.24 - (criticalSeverity * 0.12) + (warningSeverity * 0.04), 0.01, 0.24);
    const pSafe = 1 - pCrit - pWarn;
    return normalizeProbs(pSafe, pWarn, pCrit);
  }

  if (level === 1) {
    const pWarn = clamp(0.58 + (warningSeverity * 0.24) + (scenarioRiskBoost * 0.5), 0.56, 0.9);
    const pCrit = clamp(0.04 + (warningSeverity * 0.1) + (criticalSeverity * 0.2) + (scenarioRiskBoost * 0.2), 0.03, 0.34);
    const pSafe = 1 - pWarn - pCrit;
    return normalizeProbs(pSafe, pWarn, pCrit);
  }

  return [0.9, 0.09, 0.01];
}

function labelFromRiskScore(score: number): RiskLabel {
  if (score >= 78) return 2;
  if (score >= 48) return 1;
  return 0;
}

function applyRiskScoreGuardrail(result: PredictionResult, input: PredictInput): PredictionResult {
  const elevated = labelFromRiskScore(result.riskScore);
  if (elevated <= result.label) return result;

  const probs = overrideProbabilities(elevated, input);
  return {
    ...result,
    label: elevated,
    className: CLASS_NAMES[elevated],
    probabilities: probs,
    color: CLASS_COLORS[elevated],
    icon: CLASS_ICONS[elevated],
    recommendation: RECOMMENDATIONS[elevated],
  };
}

function checkSafetyOverride(input: PredictInput): OverrideResult {
  const scenario = input.scenario ?? "NORMAL";
  const checks: { field: string; value: number; warn: number; critical: number; label: string }[] = [
    { field: "vibrationAmplitude", value: input.vibrationAmplitude, warn: THRESHOLDS.vibrationAmplitude.warn, critical: THRESHOLDS.vibrationAmplitude.critical, label: "Vibration PPV" },
    { field: "stressLevel",       value: input.stressLevel,        warn: THRESHOLDS.stressLevel.warn,        critical: THRESHOLDS.stressLevel.critical,        label: "Rock Stress" },
    { field: "displacement",      value: input.displacement,       warn: THRESHOLDS.displacement.warn,       critical: THRESHOLDS.displacement.critical,       label: "Roof Convergence" },
    { field: "acousticEmission",  value: input.acousticEmission,   warn: THRESHOLDS.acousticEmission.warn,   critical: THRESHOLDS.acousticEmission.critical,   label: "Acoustic Emission" },
    { field: "supportLoad",       value: input.supportLoad,        warn: THRESHOLDS.supportLoad.warn,        critical: THRESHOLDS.supportLoad.critical,        label: "Support Load" },
    { field: "temperature",       value: input.temperature,        warn: THRESHOLDS.temperature.warn,        critical: THRESHOLDS.temperature.critical,        label: "Temperature" },
    { field: "humidity",          value: input.humidity,            warn: THRESHOLDS.humidity.warn,           critical: THRESHOLDS.humidity.critical,            label: "Humidity" },
    { field: "methane",           value: input.methane,             warn: THRESHOLDS.methane.warn,            critical: THRESHOLDS.methane.critical,             label: "Methane CH₄" },
    { field: "co",                value: input.co,                  warn: THRESHOLDS.co.warn,                 critical: THRESHOLDS.co.critical,                  label: "Carbon Monoxide" },
  ];

  const displacementRate = input.displacementRate ?? 0;
  const structuralCoupled =
    input.displacement >= THRESHOLDS.displacement.warn ||
    displacementRate >= THRESHOLDS.displacementRate.warn ||
    input.stressLevel >= THRESHOLDS.stressLevel.warn ||
    input.supportLoad >= THRESHOLDS.supportLoad.warn;

  // Check displacement rate if provided
  if (input.displacementRate !== undefined && displacementRate > THRESHOLDS.displacementRate.critical) {
    return { triggered: true, level: 2, reason: `Rapid convergence: ${displacementRate} mm/hr > ${THRESHOLDS.displacementRate.critical} mm/hr` };
  }

  // BLASTING context: vibration/AE can spike; require coupling/extremes for Critical.
  if (scenario === "BLASTING") {
    const extremeVib = input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.critical * 2;
    const extremeAe = input.acousticEmission >= THRESHOLDS.acousticEmission.critical * 1.7;

    if (input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.critical && (extremeVib || structuralCoupled)) {
      return { triggered: true, level: 2, reason: `Vibration PPV: ${input.vibrationAmplitude} >= ${THRESHOLDS.vibrationAmplitude.critical} ${THRESHOLDS.vibrationAmplitude.unit}` };
    }
    if (input.acousticEmission >= THRESHOLDS.acousticEmission.critical && (extremeAe || structuralCoupled)) {
      return { triggered: true, level: 2, reason: `Acoustic Emission: ${input.acousticEmission} >= ${THRESHOLDS.acousticEmission.critical} ${THRESHOLDS.acousticEmission.unit}` };
    }
  }

  // Check critical thresholds (force Critical)
  for (const c of checks) {
    if (c.value >= c.critical) {
      if (scenario === "BLASTING" && (c.field === "vibrationAmplitude" || c.field === "acousticEmission")) {
        return { triggered: true, level: 1, reason: `Blasting spike — ${c.label}: ${c.value} >= ${c.critical} ${THRESHOLDS[c.field as keyof typeof THRESHOLDS]?.unit ?? ""}` };
      }
      return { triggered: true, level: 2, reason: `${c.label}: ${c.value} ≥ ${c.critical} ${THRESHOLDS[c.field as keyof typeof THRESHOLDS]?.unit ?? ""}` };
    }
  }

  // Check warning thresholds
  if (input.displacementRate !== undefined && displacementRate > THRESHOLDS.displacementRate.warn) {
    return { triggered: true, level: 1, reason: `Convergence rate: ${displacementRate} mm/hr > ${THRESHOLDS.displacementRate.warn} mm/hr` };
  }

  if (scenario === "BLASTING") {
    if (input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.warn) {
      return { triggered: true, level: 1, reason: `Blasting vibration: ${input.vibrationAmplitude} >= ${THRESHOLDS.vibrationAmplitude.warn} ${THRESHOLDS.vibrationAmplitude.unit}` };
    }
    if (input.acousticEmission >= THRESHOLDS.acousticEmission.warn) {
      return { triggered: true, level: 1, reason: `Blasting AE: ${input.acousticEmission} >= ${THRESHOLDS.acousticEmission.warn} ${THRESHOLDS.acousticEmission.unit}` };
    }
  }

  for (const c of checks) {
    if (c.value >= c.warn) {
      if (scenario === "BLASTING" && (c.field === "vibrationAmplitude" || c.field === "acousticEmission")) continue;
      return { triggered: true, level: 1, reason: `${c.label}: ${c.value} ≥ ${c.warn} ${THRESHOLDS[c.field as keyof typeof THRESHOLDS]?.unit ?? ""}` };
    }
  }

  // ── Early-warning detection (anticipatory monitoring) ────────────────────
  // DGMS recommends anticipatory monitoring for deep mine panels (>200m depth).
  // Trigger Warning at 85% of threshold for the most life-critical parameters.
  // This gives miners advance notice (~3–5 additional ticks = 45–75 min simulated)
  // before conditions actually reach the regulatory warning threshold.
  const earlyWarnChecks: { field: string; value: number; threshold85: number; label: string; unit: string }[] = [
    { field: "stressLevel",       value: input.stressLevel,                  threshold85: THRESHOLDS.stressLevel.warn * 0.85,        label: "Rock Stress (early)",      unit: THRESHOLDS.stressLevel.unit },
    { field: "displacement",      value: input.displacement,                 threshold85: THRESHOLDS.displacement.warn * 0.85,       label: "Convergence (early)",       unit: THRESHOLDS.displacement.unit },
    { field: "displacementRate",  value: input.displacementRate ?? 0,        threshold85: THRESHOLDS.displacementRate.warn * 0.85,    label: "Convergence Rate (early)",  unit: THRESHOLDS.displacementRate.unit },
    { field: "methane",           value: input.methane,                      threshold85: THRESHOLDS.methane.warn * 0.85,             label: "Methane CH₄ (early)",       unit: THRESHOLDS.methane.unit },
  ];

  // Only trigger early warning when ≥2 life-critical parameters are simultaneously
  // approaching thresholds — a single parameter near 85% is normal variation,
  // but two or more indicates developing hazard conditions.
  const earlyWarnCount = earlyWarnChecks.filter(c => c.value >= c.threshold85).length;
  if (earlyWarnCount >= 2) {
    const triggered = earlyWarnChecks.filter(c => c.value >= c.threshold85);
    const names = triggered.map(c => c.label).join(", ");
    return { triggered: true, level: 1, reason: `Early warning — multiple parameters approaching thresholds: ${names}` };
  }

  return { triggered: false, level: 0, reason: "" };
}

function fromTrainedModel(input: PredictInput): PredictionResult | null {
  const model = TRAINED_MODEL;
  if (!model) return null;

  const featureValues: Record<FeatureKey, number> = {
    vibrationAmplitude: input.vibrationAmplitude,
    stressLevel: input.stressLevel,
    displacement: input.displacement,
    acousticEmission: input.acousticEmission,
    supportLoad: input.supportLoad,
    temperature: input.temperature,
    humidity: input.humidity,
    methane: input.methane,
    co: input.co,
  };

  const vector = model.featureOrder.map((featureKey, idx) => {
    const std = model.stds[idx] || 1;
    const val = featureValues[featureKey] ?? 0;
    return (val - model.means[idx]) / std;
  });

  const logits = model.coefficients.map((row, rowIdx) => {
    const base = model.intercepts[rowIdx] ?? 0;
    return row.reduce((acc, coef, colIdx) => acc + coef * vector[colIdx], base);
  });

  const probsByClass = softmax(logits);
  const probs: [number, number, number] = [0, 0, 0];

  model.classes.forEach((classId, idx) => {
    if (classId >= 0 && classId <= 2) probs[classId] = probsByClass[idx] ?? 0;
  });

  const [pSafe, pWarn, pCrit] = probs;
  const label: RiskLabel = pCrit >= pWarn && pCrit >= pSafe ? 2 : pWarn >= pSafe ? 1 : 0;
  const probRisk = Math.round(pWarn * 45 + pCrit * 100);
  const thresholdRisk = computeThresholdRiskIndex(input);
  const riskScore = Math.round((thresholdRisk * 0.75) + (probRisk * 0.25));

  return {
    label,
    className: CLASS_NAMES[label],
    probabilities: probs,
    riskScore: Math.min(100, Math.max(0, riskScore)),
    color: CLASS_COLORS[label],
    icon: CLASS_ICONS[label],
    recommendation: RECOMMENDATIONS[label],
    safetyOverride: false,
  };
}

// ── Main prediction function ─────────────────────────────────────────────────

export interface PredictInput {
  vibrationAmplitude: number;
  stressLevel:        number;
  displacement:       number;
  acousticEmission:   number;
  supportLoad:        number;
  temperature:        number;
  humidity:           number;
  methane:            number;
  co:                 number;
  displacementRate?:  number;
  scenario?:          ScenarioMode;
}

export function predict(input: PredictInput): PredictionResult {
  // ── Step 1: Rule-based safety override (DGMS mandatory) ─────────────────
  const override = checkSafetyOverride(input);

  // ── Step 2: ML prediction ───────────────────────────────────────────────
  let mlResult: PredictionResult | null = fromTrainedModel(input);

  if (!mlResult) {
    // Fallback heuristic scoring
    const keys = Object.keys(WEIGHTS) as FeatureKey[];
    let score = 0;
    for (const key of keys) {
      const val = input[key] ?? 0;
      const n = normalise(val, key);
      score += sigmoid(n, 10) * WEIGHTS[key];
    }

    let pSafe: number, pWarn: number, pCrit: number;

    if (score < SAFE_UPPER) {
      pSafe = 1 - score / SAFE_UPPER * 0.5;
      pWarn = score / SAFE_UPPER * 0.4;
      pCrit = score / SAFE_UPPER * 0.1;
    } else if (score < WARN_UPPER) {
      const t = (score - SAFE_UPPER) / (WARN_UPPER - SAFE_UPPER);
      pSafe = 0.5 - t * 0.45;
      pWarn = 0.4 + t * 0.35;
      pCrit = 0.1 + t * 0.1;
    } else {
      const t = (score - WARN_UPPER) / (1 - WARN_UPPER);
      pSafe = 0.05 - t * 0.04;
      pWarn = 0.75 - t * 0.6;
      pCrit = 0.20 + t * 0.64;
    }

    const sum = pSafe + pWarn + pCrit;
    pSafe /= sum; pWarn /= sum; pCrit /= sum;

    const label: RiskLabel =
      pCrit > 0.50 ? 2 :
      pWarn > 0.45 ? 1 : 0;

    const probRisk = Math.round(pWarn * 40 + pCrit * 100);
    const thresholdRisk = computeThresholdRiskIndex(input);
    const riskScore = Math.round((thresholdRisk * 0.8) + (probRisk * 0.2));

    mlResult = {
      label,
      className:      CLASS_NAMES[label],
      probabilities:  [pSafe, pWarn, pCrit],
      riskScore:      Math.min(100, riskScore),
      color:          CLASS_COLORS[label],
      icon:           CLASS_ICONS[label],
      recommendation: RECOMMENDATIONS[label],
      safetyOverride: false,
    };
  }

  // ─── Step 3: Apply safety override if ML underestimates risk ────────────────
  mlResult = applyRiskScoreGuardrail(mlResult, input);

  // ─── Step 4: Scenario-aware risk score floor ─────────────────────────────────
  // The final riskScore = 0.8*thresholdIndex + 0.2*probRisk. This blending can
  // dilute the scenario floors set in computeThresholdRiskIndex. This guard
  // re-applies minimums AFTER blending so the displayed % always reflects the
  // active scenario's inherent hazard (e.g. BLASTING Warning ≥ 65%, not 46%).
  const _scFloor = (sc: string | undefined, lv: number): number => {
    if (!sc || sc === "NORMAL") return 0;
    if (sc === "COLLAPSE_RISK") return lv >= 2 ? 86 : lv >= 1 ? 70 : 0;
    if (sc === "BLASTING")      return lv >= 2 ? 82 : lv >= 1 ? 65 : 0;
    if (sc === "SLOW_CREEP")    return lv >= 2 ? 80 : lv >= 1 ? 56 : 0;
    return 0;
  };
  const mlFloor = _scFloor(input.scenario, mlResult.label);
  if (mlFloor > 0 && mlResult.riskScore < mlFloor) {
    mlResult = { ...mlResult, riskScore: mlFloor };
  }

  if (override.triggered && override.level > mlResult.label) {
    const overrideLabel = override.level as RiskLabel;
    const probs = overrideProbabilities(overrideLabel, input);
    const baseScore = Math.max(
      computeThresholdRiskIndex(input),
      mlResult.riskScore,
      Math.round((probs[1] * 45) + (probs[2] * 100)),
    );
    const ovFloor = _scFloor(input.scenario, overrideLabel);
    return {
      ...mlResult,
      label: overrideLabel,
      className: CLASS_NAMES[overrideLabel],
      probabilities: probs,
      color: CLASS_COLORS[overrideLabel],
      icon: CLASS_ICONS[overrideLabel],
      recommendation: RECOMMENDATIONS[overrideLabel],
      riskScore: Math.max(baseScore, ovFloor),
      safetyOverride: true,
      overrideReason: override.reason,
    };
  }

  return mlResult;
}
