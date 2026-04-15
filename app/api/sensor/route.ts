/**
 * GET /api/sensor
 * Returns one reading per sensor node + AI prediction.
 *
 * POST /api/sensor  { sensorId, scenario }
 * Sets the scenario for a specific sensor.
 */

import { NextRequest, NextResponse } from "next/server";
import { readAllSensors, resetAllSensorsToNormal, setScenario } from "@/lib/sensorSim";
import { getLiveSensorReadings } from "@/lib/liveIngestStore";
import { predict } from "@/lib/predictor";
import type { SensorSnapshot } from "@/lib/types";

export const runtime = "nodejs";          // stateful sensor sim needs Node
export const dynamic = "force-dynamic";   // never cache

// Persist initialization flag across Next.js dev-server hot-module-replacement.
// Without globalThis, `let initialized` resets on every file-save reload, causing
// resetAllSensorsToNormal() on the next GET poll — perceived as "S-01 resets when
// another sensor is changed."
const _gRoute = globalThis as typeof globalThis & { __sensRouteInit?: boolean };

export async function GET() {
  if (!_gRoute.__sensRouteInit) {
    resetAllSensorsToNormal();
    _gRoute.__sensRouteInit = true;
  }

  const simulatedReadings = readAllSensors();
  const liveReadings = getLiveSensorReadings(30_000);

  const readingById = new Map(simulatedReadings.map((reading) => [reading.sensorId, reading]));

  for (const live of liveReadings) {
    const prior = readingById.get(live.sensorId);
    readingById.set(live.sensorId, {
      ...(prior ?? live),
      ...live,
      location: live.location || prior?.location || "Live Node",
      methane: live.methane ?? prior?.methane ?? 0,
      co: live.co ?? prior?.co ?? 0,
      displacementRate: live.displacementRate ?? prior?.displacementRate ?? 0,
      scenario: live.scenario ?? prior?.scenario ?? "NORMAL",
    });
  }

  const readings = Array.from(readingById.values()).sort((a, b) => a.sensorId.localeCompare(b.sensorId));

  const snapshots: SensorSnapshot[] = readings.map((r) => {
    const pred = predict({
      vibrationAmplitude: r.vibrationAmplitude,
      stressLevel:        r.stressLevel,
      displacement:       r.displacement,
      acousticEmission:   r.acousticEmission,
      supportLoad:        r.supportLoad,
      temperature:        r.temperature,
      humidity:           r.humidity,
      methane:            r.methane ?? 0,
      co:                 r.co ?? 0,
      displacementRate:   r.displacementRate ?? 0,
      scenario:           r.scenario,
    });
    return { ...r, ...pred };
  });

  return NextResponse.json({
    snapshots,
    ts: Date.now(),
    source: liveReadings.length ? "hybrid-live-with-sim-prior" : "simulated",
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { sensorId, scenario, resetAll } = body as { sensorId?: string; scenario?: string; resetAll?: boolean };

  if (resetAll) {
    resetAllSensorsToNormal();
    _gRoute.__sensRouteInit = true;
    return NextResponse.json({ ok: true, resetAll: true, scenario: "NORMAL" });
  }

  if (!sensorId || !scenario) {
    return NextResponse.json({ error: "sensorId and scenario required" }, { status: 400 });
  }

  setScenario(sensorId, scenario as never);
  return NextResponse.json({ ok: true, sensorId, scenario });
}
