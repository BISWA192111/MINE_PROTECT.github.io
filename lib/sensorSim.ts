/**
 * Sensor Fleet Simulator – Mine IoT Layer
 * Simulates ESP32 / Arduino sensor nodes attached to roof supports.
 *
 * Runs server-side inside Next.js API routes (Vercel serverless).
 * State is managed in a module-level singleton that persists across
 * warm invocations within the same instance.
 *
 * Author: TeXmin
 */

import type { ScenarioMode, SensorReading } from "./types";

// ── Sensor locations ─────────────────────────────────────────────────────────
export const LOCATIONS: Record<string, string> = {
  "S-01": "Panel-A  |  Heading-3",
  "S-02": "Panel-B  |  Junction-1",
  "S-03": "Panel-C  |  Heading-7",
  "S-04": "Panel-D  |  Face-12",
  "S-05": "Panel-E  |  Intake-2",
};

export const SENSOR_IDS = Object.keys(LOCATIONS);

// ── Internal sensor state ────────────────────────────────────────────────────
interface SensorState {
  vib:  number;
  str:  number;
  disp: number;
  aem:  number;
  load: number;
  temp: number;
  hum:  number;
  scenario: ScenarioMode;
}

function gauss(mean: number, std: number): number {
  // Box-Muller
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Module-level state singleton
const _states: Record<string, SensorState> = {};

function initState(id: string): SensorState {
  return {
    vib:      clamp(gauss(2.5, 1.0),  0.5,  5.0),
    str:      clamp(gauss(18.0, 4.0), 10.0, 28.0),
    disp:     clamp(gauss(2.0, 0.7),  0.5,  4.0),
    aem:      Math.round(clamp(gauss(14, 5), 5, 35)),
    load:     clamp(gauss(45.0, 8.0), 28.0, 60.0),
    temp:     clamp(gauss(28.0, 2.5), 22.0, 34.0),
    hum:      clamp(gauss(55.0, 6.0), 40.0, 68.0),
    scenario: "NORMAL",
  };
}

function getState(id: string): SensorState {
  if (!_states[id]) _states[id] = initState(id);
  return _states[id];
}

// ── Set scenario ─────────────────────────────────────────────────────────────
export function setScenario(sensorId: string, mode: ScenarioMode): void {
  const s = getState(sensorId);
  s.scenario = mode;
}

export function getScenario(sensorId: string): ScenarioMode {
  return getState(sensorId).scenario;
}

// ── Evolve state ─────────────────────────────────────────────────────────────
function evolve(s: SensorState): void {
  const m = s.scenario;

  if (m === "NORMAL") {
    s.vib  = clamp(s.vib  + gauss(0, 0.12), 0.5,  5.0);
    s.str  = clamp(s.str  + gauss(0, 0.25), 10.0, 30.0);
    s.disp = clamp(s.disp + gauss(0, 0.06), 0.5,  4.0);
    s.aem  = Math.round(clamp(s.aem + gauss(0, 1.2), 5, 38));
    s.load = clamp(s.load + gauss(0, 0.6),  28.0, 65.0);

  } else if (m === "BLASTING") {
    s.vib  = clamp(s.vib  + Math.random() * 9 + 4,   0.5, 40.0);
    s.aem  = Math.round(clamp(s.aem + Math.random() * 80 + 30, 5, 350));
    s.str  = clamp(s.str  + Math.random() * 5 + 2,   10.0, 90.0);
    s.disp = clamp(s.disp + Math.random() * 1.5,      0.5, 30.0);

  } else if (m === "SLOW_CREEP") {
    s.vib  = clamp(s.vib  + Math.random() * 0.4 + 0.1, 0.5, 25.0);
    s.str  = clamp(s.str  + Math.random() * 0.9 + 0.3, 10.0, 100.0);
    s.disp = clamp(s.disp + Math.random() * 0.5 + 0.1, 0.5, 30.0);
    s.aem  = Math.round(clamp(s.aem + Math.random() * 10 + 3, 5, 250));
    s.load = clamp(s.load + Math.random() * 1.5 + 0.5, 28.0, 160.0);
    s.hum  = clamp(s.hum  + Math.random() * 0.3 + 0.1, 40.0, 99.0);

  } else if (m === "COLLAPSE_RISK") {
    s.vib  = clamp(s.vib  + Math.random() * 4.5 + 1.5, 0.5, 45.0);
    s.str  = clamp(s.str  + Math.random() * 7   + 2.0, 10.0, 120.0);
    s.disp = clamp(s.disp + Math.random() * 3.5 + 1.0, 0.5, 50.0);
    s.aem  = Math.round(clamp(s.aem + Math.random() * 55 + 15, 5, 350));
    s.load = clamp(s.load + Math.random() * 9   + 3.0, 28.0, 200.0);
    s.temp = clamp(s.temp + Math.random() * 0.9 + 0.2, 20.0, 60.0);
    s.hum  = clamp(s.hum  + Math.random() * 1.2 + 0.3, 40.0, 99.0);
  }
}

// ── Read one sensor ───────────────────────────────────────────────────────────
export function readSensor(id: string): SensorReading {
  const s = getState(id);
  evolve(s);

  const now = new Date();
  const ts  = now.toTimeString().slice(0, 8);

  return {
    timestamp:          ts,
    sensorId:           id,
    location:           LOCATIONS[id] ?? id,
    vibrationAmplitude: +Math.max(0.1, s.vib  + gauss(0, 0.3)).toFixed(2),
    stressLevel:        +Math.max(2.0, s.str  + gauss(0, 0.5)).toFixed(2),
    displacement:       +Math.max(0.0, s.disp + gauss(0, 0.15)).toFixed(2),
    acousticEmission:   Math.round(Math.max(0, s.aem + gauss(0, 2))),
    supportLoad:        +Math.max(5.0, s.load + gauss(0, 1.0)).toFixed(2),
    temperature:        +(s.temp + gauss(0, 0.2)).toFixed(2),
    humidity:           +clamp(s.hum + gauss(0, 0.5), 20, 99).toFixed(2),
    scenario:           s.scenario,
  };
}

// ── Read all sensors ──────────────────────────────────────────────────────────
export function readAllSensors(): SensorReading[] {
  return SENSOR_IDS.map(readSensor);
}

// ── Thresholds (DGMS India adapted) ──────────────────────────────────────────
export const THRESHOLDS = {
  vibrationAmplitude: { warn: 8.0,  critical: 16.0,  unit: "mm/s", max: 48.0  },
  stressLevel:        { warn: 35.0, critical: 65.0,  unit: "MPa",  max: 120.0 },
  displacement:       { warn: 8.0,  critical: 18.0,  unit: "mm",   max: 50.0  },
  acousticEmission:   { warn: 60,   critical: 140,   unit: "cnt",  max: 350   },
  supportLoad:        { warn: 80.0, critical: 120.0, unit: "kN",   max: 200.0 },
  temperature:        { warn: 37.0, critical: 45.0,  unit: "°C",   max: 60.0  },
  humidity:           { warn: 78.0, critical: 90.0,  unit: "%",    max: 100.0 },
};
