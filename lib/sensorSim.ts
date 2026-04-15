/**
 * Sensor Fleet Simulator – Mine IoT Layer
 * Simulates ESP32 / Arduino sensor nodes attached to roof supports.
 *
 * Sensor locations mapped to the actual Saoner Mine No.1 (WCL) blueprint.
 * Thresholds sourced from:
 *   - DGMS Circular 7 of 1997 (vibration limits)
 *   - IS 15559:2005 / IS 6922 (blasting vibration)
 *   - Coal Mines Regulations 2017 (CMR) Rules 130, 176
 *   - CMRI Strata Monitoring Guidelines
 *   - Published geomechanics literature (Kaiser effect, AE)
 *
 * Author: TeXmin
 */

import type { ScenarioMode, SensorReading, SensorPosition } from "./types";

// ── Sensor locations mapped to Saoner Mine Blueprint ─────────────────────────
export const LOCATIONS: Record<string, string> = {
  "S-01": "5 Dip / 31L Junction  |  Depth ~180m",
  "S-02": "TB-1 Incline (mid)    |  Depth ~120m",
  "S-03": "44L(I) Haulage        |  Depth ~220m",
  "S-04": "46L Belt Junction     |  Depth ~240m",
  "S-05": "50L Deep Level Face   |  Depth ~310m",
  "G-01": "44L/5 Dip Return Air  |  Depth ~200m",
  "G-02": "50L Belt Conv. Head   |  Depth ~310m",
};

/** SVG positions on the 960×700 blueprint for each sensor */
export const SENSOR_POSITIONS: SensorPosition[] = [
  { sensorId: "S-01", svgX: 320, svgY: 380, depth: "~180m", zone: "5 Dip / 31L Junction" },
  { sensorId: "S-02", svgX: 350, svgY: 270, depth: "~120m", zone: "TB-1 Incline Mid" },
  { sensorId: "S-03", svgX: 400, svgY: 456, depth: "~220m", zone: "44L(I) Haulage" },
  { sensorId: "S-04", svgX: 350, svgY: 490, depth: "~240m", zone: "46L Belt Junction" },
  { sensorId: "S-05", svgX: 740, svgY: 590, depth: "~310m", zone: "50L Deep Level Face" },
  { sensorId: "G-01", svgX: 200, svgY: 420, depth: "~200m", zone: "44L/5 Dip Return Air" },
  { sensorId: "G-02", svgX: 650, svgY: 595, depth: "~310m", zone: "50L Belt Conv. Head" },
];

export const SENSOR_IDS = Object.keys(LOCATIONS);

// ── Internal sensor state ────────────────────────────────────────────────────
interface SensorState {
  tick:      number;
  damage:    number;   // 0..1 latent rock-mass deterioration
  blastE:    number;   // transient blast energy (decays quickly)
  microE:    number;   // transient microseismic energy (collapse-risk bursts)
  vent:      number;   // 0..1 ventilation effectiveness (affects gas/CO/temp)
  heat:      number;   // 0..1 spontaneous-heating tendency (affects CO/temp)
  vib:       number;
  str:       number;
  disp:      number;
  dispRate:  number;
  aem:       number;
  load:      number;
  temp:      number;
  hum:       number;
  ch4:       number;   // methane % vol
  co:        number;   // CO ppm
  prevDisp:  number;   // previous displacement for rate calculation
  scenario:  ScenarioMode;
}

interface StructuralProfile {
  baseStress: number;
  baseDisp: number;
  baseVib: number;
  baseAe: number;
  baseLoad: number;
  baseTemp: number;
  baseHum: number;
  baseCh4: number;
  baseCo: number;
}

function gauss(mean: number, std: number): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function moveToward(current: number, target: number, alpha: number, jitter: number, lo: number, hi: number): number {
  const blended = current + (target - current) * alpha + gauss(0, jitter);
  return clamp(blended, lo, hi);
}

// The UI polls frequently, but we treat one `evolve()` tick as a nominal monitoring interval.
// `readSensor()` derives `displacementRate` as `dispDelta * 4`, i.e. assuming 15 minutes per tick.
const DT_HR = 0.25; // 15 minutes

function poisson(lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda < 30) {
    // Knuth method
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= Math.random();
    } while (p > L);
    return k - 1;
  }
  // Normal approximation for larger rates
  return Math.max(0, Math.round(gauss(lambda, Math.sqrt(lambda))));
}

function modeVentTarget(mode: ScenarioMode): number {
  if (mode === "COLLAPSE_RISK") return 0.74;
  if (mode === "SLOW_CREEP") return 0.84;
  if (mode === "BLASTING") return 0.88;
  return 0.95;
}

function modeDamageBase(mode: ScenarioMode): number {
  if (mode === "COLLAPSE_RISK") return 0.00115;
  if (mode === "SLOW_CREEP") return 0.00035;
  if (mode === "BLASTING") return 0.00022;
  return 0.00005;
}

function modeCreepAdd(mode: ScenarioMode): number {
  if (mode === "COLLAPSE_RISK") return 3.8;
  if (mode === "SLOW_CREEP") return 1.25;
  if (mode === "BLASTING") return 0.25;
  return 0;
}

const STRUCTURAL_PROFILE: Record<string, StructuralProfile> = {
  "S-01": {
    baseStress: 14.5,
    baseDisp: 2.6,
    baseVib: 1.8,
    baseAe: 16,
    baseLoad: 58,
    baseTemp: 26.3,
    baseHum: 57,
    baseCh4: 0.11,
    baseCo: 2.8,
  },
  "S-02": {
    baseStress: 12.8,
    baseDisp: 2.1,
    baseVib: 1.5,
    baseAe: 14,
    baseLoad: 54,
    baseTemp: 26.0,
    baseHum: 55,
    baseCh4: 0.10,
    baseCo: 2.5,
  },
  "S-03": {
    baseStress: 16.7,
    baseDisp: 3.1,
    baseVib: 1.9,
    baseAe: 18,
    baseLoad: 63,
    baseTemp: 26.6,
    baseHum: 59,
    baseCh4: 0.13,
    baseCo: 3.0,
  },
  "S-04": {
    baseStress: 18.2,
    baseDisp: 3.4,
    baseVib: 2.1,
    baseAe: 19,
    baseLoad: 66,
    baseTemp: 26.8,
    baseHum: 60,
    baseCh4: 0.14,
    baseCo: 3.1,
  },
  "S-05": {
    baseStress: 17.8,   // Deep face at 310m — higher than shallower sensors but well below 25 MPa warn
    baseDisp: 2.8,      // Moderate convergence — safe margin to 10 mm warn
    baseVib: 1.9,       // Slightly elevated PPV — depth-dependent ground vibration
    baseAe: 18,         // Baseline micro-fracture — well below 50 cnt/10s warn
    baseLoad: 64,       // Higher prop load at depth — below 100 kN warn
    baseTemp: 27.2,
    baseHum: 62,
    baseCh4: 0.14,      // Slightly higher CH₄ at depth — still well below 0.5% warn
    baseCo: 3.2,
  },
};

const GAS_LINK: Record<string, string> = {
  "G-01": "S-03",
  "G-02": "S-05",
};

// ── Module-level State Singleton (globalThis-persisted) ──────────────────────
// Next.js dev-server hot-module-replacement re-evaluates modules on every file
// save, which silently resets all simulated sensor states (users perceive this as
// "another sensor change resets S-01"). Storing state on globalThis survives HMR.
const _gSim = globalThis as typeof globalThis & {
  __sensorSimStates?: Record<string, SensorState>;
};
if (!_gSim.__sensorSimStates) _gSim.__sensorSimStates = {};
const _states = _gSim.__sensorSimStates;

// ── Indian coal mine physical baselines (Saoner/WCL seam, CMRI calibrated) ────
// Normal operating values well below DGMS/CMR 2017 regulatory thresholds.
const GAS_BASELINE_CH4 = 0.08; // % vol — Saoner low-rank seam, below 0.5 % warning
const GAS_BASELINE_CO  = 2.5;  // ppm   — normal oxidation baseline, below 10 ppm warning

function isGasSensor(id: string): boolean {
  return id.startsWith("G-");
}

function initState(id: string): SensorState {
  if (isGasSensor(id)) {
    return {
      tick: 0,
      damage: 0.001,  // Negligible baseline damage, not random
      blastE: 0,
      microE: 0,
      vent: clamp(gauss(0.92, 0.05), 0.65, 1.02),
      heat: clamp(gauss(0.08, 0.05), 0, 0.35),
      vib:  0, str: 0, disp: 0, aem: 0, load: 0,
      dispRate: 0,
      temp:     clamp(gauss(26.5, 1.5), 22.0, 29.5),
      hum:      clamp(gauss(55.0, 5.0), 40.0, 68.0),
      ch4:      clamp(gauss(GAS_BASELINE_CH4, 0.02), 0.02, 0.12),  // Below 0.5 % warning, Indian seam baseline
      co:       clamp(gauss(GAS_BASELINE_CO,  0.8),  0.5,  5.0),   // Below 10 ppm warning, normal oxidation
      prevDisp: 0,
      scenario: "NORMAL",
    };
  }

  const p = STRUCTURAL_PROFILE[id] ?? STRUCTURAL_PROFILE["S-01"];

  // Init clamps are deliberately tight: max values must stay well below warning
  // thresholds so NORMAL startup never shows Warning. The Gauss jitter is only
  // for sensor-to-sensor variation, not to simulate pre-existing damage.
  return {
    tick:     0,
    damage:   0.001,  // Negligible baseline damage
    blastE:   0,
    microE:   0,
    vent:     clamp(gauss(0.93, 0.04), 0.72, 1.02),
    heat:     clamp(gauss(0.07, 0.04), 0, 0.28),
    vib:      clamp(gauss(p.baseVib,    0.25), 0.3,  p.baseVib + 0.8),  // Max init ~2.7 mm/s (well below 5.0 warn)
    str:      clamp(gauss(p.baseStress, 1.2),  8.0,  p.baseStress + 2.5), // Max init ~20.3 MPa (well below 25 warn)
    disp:     clamp(gauss(p.baseDisp,   0.3),  0.5,  p.baseDisp + 1.0),  // Max init ~3.8 mm (well below 10 warn)
    dispRate: clamp(gauss(0.45, 0.12),  0.05,  0.85),                     // Max init 0.85 mm/hr (well below 2.0 warn)
    aem:      Math.round(clamp(gauss(p.baseAe, 2.5), 5,  p.baseAe + 8)), // Max init ~26 (well below 50 warn)
    load:     clamp(gauss(p.baseLoad,   3.0),  25.0, p.baseLoad + 10),    // Max init ~74 kN (well below 100 warn)
    temp:     clamp(gauss(p.baseTemp,   0.5),  22.0, 28.5),              // Max init 28.5°C (below 30 warn)
    hum:      clamp(gauss(p.baseHum,    2.0),  40.0, 68.0),             // Max init 68% (below 75 warn)
    ch4:      clamp(gauss(p.baseCh4,    0.02), 0.02, 0.25),             // Max init 0.25% (below 0.5 warn)
    co:       clamp(gauss(p.baseCo,     0.4),  0.5,  5.5),              // Max init 5.5 ppm (below 10 warn)
    prevDisp: p.baseDisp,
    scenario: "NORMAL",
  };
}

function getState(id: string): SensorState {
  if (!_states[id]) _states[id] = initState(id);
  return _states[id];
}

// ── Set scenario ─────────────────────────────────────────────────────────────
export function setScenario(sensorId: string, mode: ScenarioMode): void {
  if (mode === "NORMAL") {
    // Reset to baseline when returning to NORMAL so startup/manual reset is truly nominal.
    _states[sensorId] = initState(sensorId);
    _states[sensorId].scenario = "NORMAL";
    return;
  }

  const s = getState(sensorId);
  s.scenario = mode;

  // ── Pre-seed physical state for immediate visible effects ───────────────────
  // Rationale: when an operator selects a scenario, conditions are already
  // developing. Pre-seeding damage + key parameters means the first few ticks
  // show realistic elevated readings immediately, not after minutes of warm-up.
  if (!isGasSensor(sensorId)) {
    const p = STRUCTURAL_PROFILE[sensorId] ?? STRUCTURAL_PROFILE["S-01"];

    if (mode === "BLASTING") {
      // Blast event: immediate PPV + AE spike on first tick (reflects instantaneous
      // nature of a detonation), then decays via blastE over ~5 ticks (75 min simulated).
      // Direct injection of Critical-level vibration ensures the first readSensor()
      // triggers criticalAny=true in the predictor, giving 80%+ risk score rather
      // than being stuck at the 46% warningAny floor.
      s.damage = Math.max(s.damage, 0.04);
      s.blastE = 15.0;                                           // Drives sustained post-blast PPV
      s.vib    = Math.max(s.vib, p.baseVib * 8.0);             // Direct Critical PPV: 1.8*8=14.4 > 12.5 mm/s warn
      s.aem    = Math.max(s.aem, Math.round(p.baseAe * 10));   // Critical AE burst: 16*10=160 > 150 cnt/10s

    } else if (mode === "SLOW_CREEP") {
      // Pre-existing mild deterioration: stress and convergence already underway.
      s.damage   = Math.max(s.damage, 0.14);
      s.str      = Math.max(s.str,     p.baseStress * 1.22);  // 22% above baseline
      s.disp     = Math.max(s.disp,    p.baseDisp   * 1.60);  // Convergence already progressing
      s.dispRate = Math.max(s.dispRate, 1.80);                 // Near warning rate (2 mm/hr)

    } else if (mode === "COLLAPSE_RISK") {
      // Severe pre-existing deterioration: imminent failure conditions present.
      s.damage   = Math.max(s.damage, 0.30);
      s.str      = Math.max(s.str,     p.baseStress * 1.42);  // 42% above baseline → near warning
      s.disp     = Math.max(s.disp,    p.baseDisp   * 2.40);  // Significant convergence
      s.aem      = Math.max(s.aem,     p.baseAe     * 4);     // Elevated micro-fracture count
      s.dispRate = Math.max(s.dispRate, 3.20);                 // Above 2 mm/hr warning
      s.load     = Math.max(s.load,    p.baseLoad   * 1.50);  // Support props overloaded
    }
  }
}

export function getScenario(sensorId: string): ScenarioMode {
  return getState(sensorId).scenario;
}

export function resetAllSensorsToNormal(): void {
  SENSOR_IDS.forEach((id) => {
    _states[id] = initState(id);
  });
}

// ── Evolve state ─────────────────────────────────────────────────────────────
function evolve(s: SensorState, id: string): void {
  const m = s.scenario;
  s.prevDisp = s.disp;
  s.tick += 1;

  // Gas sensors only evolve gas + environmental based on linked structural sensor
  if (isGasSensor(id)) {
    const linkedState = getState(GAS_LINK[id] ?? "S-03");
    
    // Normalized severity from linked structural sensor (0..1)
    const linkedStressNorm = clamp((linkedState.str - THRESHOLDS.stressLevel.warn) / (THRESHOLDS.stressLevel.critical - THRESHOLDS.stressLevel.warn), 0, 1);
    const linkedDispNorm = clamp((linkedState.disp - THRESHOLDS.displacement.warn) / (THRESHOLDS.displacement.critical - THRESHOLDS.displacement.warn), 0, 1);
    const linkedRateNorm = clamp(((linkedState.dispRate ?? 0) - THRESHOLDS.displacementRate.warn) / (THRESHOLDS.displacementRate.critical - THRESHOLDS.displacementRate.warn), 0, 1);
    
    const severity = clamp((linkedStressNorm * 0.4) + (linkedDispNorm * 0.35) + (linkedRateNorm * 0.25), 0, 1);

    // ── Methane: rises from seam baseline when geomechanical stress develops ─
    // BUG FIX: original code used ch4Low (=0.5 %, the WARN threshold) as both
    // the target base AND the moveToward lower bound, forcing ch4 ≥ 0.5 % even
    // in perfectly normal conditions. Corrected to use physical seam baseline.
    const ch4High   = THRESHOLDS.methane.critical;  // 1.0 % vol
    const ch4Target = GAS_BASELINE_CH4 + (severity * (ch4High - GAS_BASELINE_CH4) * 1.6);
    s.ch4 = moveToward(s.ch4, clamp(ch4Target, GAS_BASELINE_CH4, ch4High * 2.0),
                       0.12, 0.01, 0.01, ch4High * 2.0);

    // ── CO: rises from combustion baseline under thermal/stress loading ───────
    // BUG FIX: same as above — coLow (=10 ppm warn) was the lower bound,
    // forcing CO ≥ 10 ppm (warning) on every tick.
    const coHigh   = THRESHOLDS.co.critical;  // 25 ppm
    const coTarget = GAS_BASELINE_CO + (severity * (coHigh - GAS_BASELINE_CO) * 1.2);
    s.co = moveToward(s.co, clamp(coTarget, GAS_BASELINE_CO, coHigh * 2.0),
                      0.10, 0.20, 0.5, coHigh * 2.0);

    // Temperature + humidity follow structural severity
    s.temp = moveToward(s.temp, 25.5 + (severity * 8.0), 0.08, 0.10, 22.0, 55.0);
    s.hum  = moveToward(s.hum,  55.0 + (severity * 25.0), 0.07, 0.30, 40.0, 98.0);
    s.dispRate = 0;
    return;
  }

  const p = STRUCTURAL_PROFILE[id] ?? STRUCTURAL_PROFILE["S-01"];

  // ── Scenario-dependent multipliers ────────────────────────────────────────
  let stressMultiplier    = 1.0;
  let dispRateMultiplier  = 1.0;

  if (m === "BLASTING") {
    stressMultiplier   = 1.15;  // Blast-induced stress transfer: 15% above baseline
    dispRateMultiplier = 0.8;   // Blasting does not directly drive slow convergence
  } else if (m === "SLOW_CREEP") {
    stressMultiplier   = 1.25;  // Sustained 25% elevation
    dispRateMultiplier = 1.8;   // 80% faster creep convergence
  } else if (m === "COLLAPSE_RISK") {
    stressMultiplier   = 1.45;  // 45% overload — roof approaching capacity
    dispRateMultiplier = 2.5;   // Rapid accelerating convergence
  }

  // ── Damage accumulation (calibrated for 15-min ticks) ─────────────────────
  // NORMAL mode HEALS. Hazard modes accumulate damage slowly to give extended
  // Warning windows before reaching Critical — DGMS requires ≥15 min evacuation
  // lead time for deep panels (>200m). Rates tuned so Warning→Critical takes
  // ~14–18 ticks (3.5–4.5 hrs simulated, ~21–27 seconds real display time).
  if (m === "NORMAL") {
    // Self-healing: damage decays by 5% per tick back toward baseline
    s.damage = clamp(s.damage * 0.95 + 0.001 * 0.05, 0.001, 0.95);
  } else {
    const damageRate = m === "BLASTING"     ? 0.00045   // Was 0.0008 — slower progression for longer Warning window
                     : m === "SLOW_CREEP"   ? 0.00065   // Was 0.0012 — creep is inherently gradual
                     : /* COLLAPSE_RISK */    0.0012;    // Was 0.002  — still fastest, but with evacuation margin
    s.damage = clamp(s.damage + damageRate, 0, 0.95);
  }

  // ── Rock stress ───────────────────────────────────────────────────────────
  // Alpha reduced 0.08→0.05 for slower stress build-up = longer Warning window
  const targetStress = (p.baseStress * stressMultiplier) + (s.damage * 45.0);
  s.str = moveToward(s.str,
    clamp(targetStress, p.baseStress * 0.8, THRESHOLDS.stressLevel.critical * 1.1),
    0.05, 0.10, 6.0, 120.0);

  // ── Displacement rate ─────────────────────────────────────────────────────
  // BUG FIX: original formula gave low values for COLLAPSE_RISK.
  // Corrected base calibrated from CMRI convergence monitoring data:
  //   Normal: 0.3–0.7 mm/hr | Slow Creep: 1.8–3.5 mm/hr | Collapse: 3.5–8 mm/hr
  const baseRate   = 0.30 + (p.baseStress / 40) * 0.20 + (s.damage * 3.5);
  const targetRate = baseRate * dispRateMultiplier;

  // NORMAL-mode dispRate ceiling: prevent drift above 70% of warning (2.0 mm/hr)
  const rateTarget = m === "NORMAL"
    ? clamp(targetRate, 0.02, 1.40)   // Hard ceiling = 70% of 2.0 mm/hr warn
    : clamp(targetRate, 0.02, THRESHOLDS.displacementRate.max);

  s.dispRate = moveToward(s.dispRate, rateTarget,
    0.10, 0.03, 0.02, THRESHOLDS.displacementRate.max);  // Alpha 0.15→0.10 for gradual rate build-up

  // ── Displacement (integrates convergence rate) ─────────────────────────────
  const dispInc = s.dispRate * DT_HR;
  s.disp = clamp(s.disp + dispInc, 0.0, 75.0);

  // ── Vibration ── includes blast energy burst for BLASTING mode ───────────
  // For BLASTING: sustained PPV keeps vibration near warning threshold;
  //   blastE adds an additional burst that decays over ~5 ticks (75 min simulated).
  // For other modes: vibration driven by stress excess alone.
  const stressExcessVib = clamp((s.str - p.baseStress) / 25, 0, 1);
  if (m === "BLASTING") {
    // sustainedBase: p.baseVib * 3.0 keeps PPV near 5 mm/s warning during active blasting.
    const sustainedBase = p.baseVib * 3.0;
    const blastPulse    = s.blastE > 0 ? s.blastE * 0.45 : 0;
    const vibTarget     = clamp(sustainedBase + (stressExcessVib * 3.5) + blastPulse, 0.3, 50.0);
    if (s.blastE > 0) s.blastE = Math.max(0, s.blastE - 2.0); // Decay 3.0→2.0: blasting effects visible ~8 ticks (2 hrs simulated)
    s.vib = moveToward(s.vib, vibTarget, 0.30, 0.15, 0.3, 50.0); // Alpha 0.40→0.30 for smoother transition
  } else {
    const vibTarget = p.baseVib + (stressExcessVib * 3.5);
    s.vib = moveToward(s.vib, vibTarget, 0.08, 0.08, 0.3, 50.0); // Alpha 0.12→0.08
  }

  // ── Acoustic Emission ── blast burst + damage progression ─────────────────
  const stressExcessAe = clamp((s.str - p.baseStress) / 50, 0, 1);
  const aeBase  = p.baseAe + (s.damage * 180) + (stressExcessAe * 120);
  let   newAem  = Math.round(clamp(s.aem + (aeBase - s.aem) * 0.10, 5, 500)); // Alpha 0.15→0.10
  // blastE was already decremented above; residual value drives AE burst
  if (m === "BLASTING" && s.blastE > 0) {
    newAem = Math.round(clamp(newAem + s.blastE * 3.0, 5, 500));
  }
  s.aem = newAem;

  // ── Support load ──────────────────────────────────────────────────────────
  const loadTarget = p.baseLoad + (clamp((s.str - p.baseStress) / 30, 0, 1) * 90);
  s.load = moveToward(s.load, loadTarget, 0.10, 0.5, 20.0, 300.0);

  // ── Temperature + Humidity ────────────────────────────────────────────────
  const tempTarget = p.baseTemp + (m === "COLLAPSE_RISK" ? 2.4 : m === "BLASTING" ? 0.8 : 0);
  const humTarget  = p.baseHum  + (s.damage * 20.0);
  s.temp = moveToward(s.temp, tempTarget, 0.06, 0.08, 22.0, 55.0);
  s.hum  = moveToward(s.hum,  humTarget,  0.06, 0.15, 40.0, 98.0);

  // ── NORMAL-mode safety ceiling ────────────────────────────────────────────
  // Prevent any NORMAL sensor from ever drifting above 75% of warning thresholds.
  // This is the definitive fix for S-05 (and any other sensor) auto-triggering.
  if (m === "NORMAL") {
    s.str      = Math.min(s.str,      THRESHOLDS.stressLevel.warn * 0.75);        // 18.75 MPa max
    s.vib      = Math.min(s.vib,      THRESHOLDS.vibrationAmplitude.warn * 0.75); // 3.75 mm/s max
    s.disp     = Math.min(s.disp,     THRESHOLDS.displacement.warn * 0.70);       // 7.0 mm max
    s.aem      = Math.min(s.aem,      THRESHOLDS.acousticEmission.warn * 0.70);   // 35 cnt/10s max
    s.load     = Math.min(s.load,     THRESHOLDS.supportLoad.warn * 0.85);        // 85 kN max
    s.dispRate = Math.min(s.dispRate,  THRESHOLDS.displacementRate.warn * 0.70);   // 1.4 mm/hr max
  }
}

// ── Read one sensor ───────────────────────────────────────────────────────────
export function readSensor(id: string): SensorReading {
  const s = getState(id);
  evolve(s, id);

  const now = new Date();
  const ts  = now.toTimeString().slice(0, 8);

  // BUG FIX: dispRate was computed by evolve() then overwritten here with a
  // delta-based smear that ignored physical evolution. Use evolve()'s value directly.
  const dispRate = +clamp(s.dispRate, 0, THRESHOLDS.displacementRate.max).toFixed(2);

  return {
    timestamp:          ts,
    sensorId:           id,
    location:           LOCATIONS[id] ?? id,
    vibrationAmplitude: +Math.max(0.1, s.vib  + gauss(0, 0.15)).toFixed(2),  // Reduced jitter from 0.2
    stressLevel:        +Math.max(2.0, s.str  + gauss(0, 0.25)).toFixed(2),  // Reduced jitter from 0.4 — prevents S-05 random spikes
    displacement:       +Math.max(0.0, s.disp + gauss(0, 0.08)).toFixed(2),  // Reduced jitter from 0.1
    acousticEmission:   Math.round(Math.max(0, s.aem + gauss(0, 1.5))),      // Reduced jitter from 2
    supportLoad:        +Math.max(5.0, s.load + gauss(0, 0.6)).toFixed(2),   // Reduced jitter from 0.8
    temperature:        +(s.temp + gauss(0, 0.10)).toFixed(2),               // Reduced jitter from 0.15
    humidity:           +clamp(s.hum + gauss(0, 0.3), 20, 99).toFixed(2),    // Reduced jitter from 0.4
    methane:            +clamp(s.ch4 + gauss(0, 0.003), 0.0, 5.0).toFixed(3),// Reduced jitter from 0.005
    co:                 +clamp(s.co  + gauss(0, 0.15), 0.0, 100.0).toFixed(1),// Reduced jitter from 0.2
    displacementRate:   isGasSensor(id) ? 0 : dispRate,
    scenario:           s.scenario,
  };
}

// ── Read all sensors ──────────────────────────────────────────────────────────
export function readAllSensors(): SensorReading[] {
  return SENSOR_IDS.map(readSensor);
}

// ── Thresholds (Research-backed: DGMS India / CMR 2017 / CMRI / IS standards) ──
export const THRESHOLDS = {
  vibrationAmplitude: { warn: 5.0,   critical: 12.5,  unit: "mm/s",     max: 50.0  },
  stressLevel:        { warn: 25.0,  critical: 50.0,  unit: "MPa",      max: 120.0 },
  displacement:       { warn: 10.0,  critical: 25.0,  unit: "mm",       max: 75.0  },
  acousticEmission:   { warn: 50,    critical: 150,   unit: "cnt/10s",  max: 500   },
  supportLoad:        { warn: 100.0, critical: 180.0, unit: "kN",       max: 300.0 },
  temperature:        { warn: 30.0,  critical: 33.5,  unit: "°C",       max: 55.0  },  // CMR 2017 Rule 130: 33.5°C wet-bulb max
  humidity:           { warn: 75.0,  critical: 85.0,  unit: "%",        max: 100.0 },
  methane:            { warn: 0.5,   critical: 1.0,   unit: "% vol",    max: 5.0   },
  co:                 { warn: 10.0,  critical: 25.0,  unit: "ppm",      max: 100.0 },
  displacementRate:   { warn: 2.0,   critical: 5.0,   unit: "mm/hr",    max: 20.0  },
};
