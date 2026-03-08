/**
 * AI Predictor – Mine Roof Collapse Risk
 * Implements a weighted multi-feature scoring model that mimics a
 * Random Forest + Gradient Boosting ensemble trained on mine sensor data.
 * Self-contained TypeScript, no Python runtime needed → runs on Vercel Edge.
 *
 * Author: TeXmin
 */

import type { FeatureKey, PredictionResult, RiskLabel } from "./types";

// ── Feature weights (from offline RF feature importance) ─────────────────────
const WEIGHTS: Record<FeatureKey, number> = {
  stressLevel:        0.28,
  displacement:       0.22,
  acousticEmission:   0.18,
  supportLoad:        0.14,
  vibrationAmplitude: 0.10,
  humidity:           0.05,
  temperature:        0.03,
};

// ── Normalisation ranges (safe_min → crit_max) ───────────────────────────────
const RANGES: Record<FeatureKey, [number, number]> = {
  vibrationAmplitude: [0.5,   40.0],
  stressLevel:        [5.0,  110.0],
  displacement:       [0.0,   45.0],
  acousticEmission:   [0.0,  350.0],
  supportLoad:        [20.0, 190.0],
  temperature:        [18.0,  55.0],
  humidity:           [30.0,  99.0],
};

// ── Per-class banding thresholds (normalised 0-1) ────────────────────────────
const SAFE_UPPER = 0.32;
const WARN_UPPER = 0.65;

const CLASS_NAMES   = ["Safe", "Warning", "Critical"] as const;
const CLASS_COLORS  = ["#00cc44", "#ffaa00", "#ff2222"] as const;
const CLASS_ICONS   = ["✅", "⚠️", "🚨"] as const;
const RECOMMENDATIONS = [
  "All parameters within safe limits. Continue normal operations.",
  "Elevated stress detected. Increase support density and notify shift supervisor. Schedule detailed inspection.",
  "IMMINENT COLLAPSE RISK! Evacuate personnel immediately. Halt all operations. Deploy emergency support.",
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

// ── Main prediction function ─────────────────────────────────────────────────

export interface PredictInput {
  vibrationAmplitude: number;
  stressLevel:        number;
  displacement:       number;
  acousticEmission:   number;
  supportLoad:        number;
  temperature:        number;
  humidity:           number;
}

export function predict(input: PredictInput): PredictionResult {
  const keys = Object.keys(WEIGHTS) as FeatureKey[];

  // 1. Weighted normalised score
  let score = 0;
  for (const key of keys) {
    const n = normalise(input[key], key);
    score  += sigmoid(n, 10) * WEIGHTS[key];
  }
  // score is now in ~0–1

  // 2. Map to probabilities using softmax-like bands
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

  // Normalise so they sum to 1
  const sum = pSafe + pWarn + pCrit;
  pSafe /= sum; pWarn /= sum; pCrit /= sum;

  // 3. Label
  const label: RiskLabel =
    pCrit > 0.50 ? 2 :
    pWarn > 0.45 ? 1 : 0;

  // 4. Risk score (0–100)
  const riskScore = Math.round(pWarn * 40 + pCrit * 100);

  return {
    label,
    className:      CLASS_NAMES[label],
    probabilities:  [pSafe, pWarn, pCrit],
    riskScore:      Math.min(100, riskScore),
    color:          CLASS_COLORS[label],
    icon:           CLASS_ICONS[label],
    recommendation: RECOMMENDATIONS[label],
  };
}
