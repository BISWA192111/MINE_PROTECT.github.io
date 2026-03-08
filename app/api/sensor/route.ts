/**
 * GET /api/sensor
 * Returns one reading per sensor node + AI prediction.
 *
 * POST /api/sensor  { sensorId, scenario }
 * Sets the scenario for a specific sensor.
 */

import { NextRequest, NextResponse } from "next/server";
import { readAllSensors, setScenario } from "@/lib/sensorSim";
import { predict } from "@/lib/predictor";
import type { SensorSnapshot } from "@/lib/types";

export const runtime = "nodejs";          // stateful sensor sim needs Node
export const dynamic = "force-dynamic";   // never cache

export async function GET() {
  const readings = readAllSensors();

  const snapshots: SensorSnapshot[] = readings.map((r) => {
    const pred = predict({
      vibrationAmplitude: r.vibrationAmplitude,
      stressLevel:        r.stressLevel,
      displacement:       r.displacement,
      acousticEmission:   r.acousticEmission,
      supportLoad:        r.supportLoad,
      temperature:        r.temperature,
      humidity:           r.humidity,
    });
    return { ...r, ...pred };
  });

  return NextResponse.json({ snapshots, ts: Date.now() });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { sensorId, scenario } = body as { sensorId?: string; scenario?: string };

  if (!sensorId || !scenario) {
    return NextResponse.json({ error: "sensorId and scenario required" }, { status: 400 });
  }

  setScenario(sensorId, scenario as never);
  return NextResponse.json({ ok: true, sensorId, scenario });
}
