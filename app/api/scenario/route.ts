/**
 * GET  /api/scenario          – returns current scenario per sensor
 * POST /api/scenario  { sensorId, scenario }  – sets scenario
 */

import { NextRequest, NextResponse } from "next/server";
import { getScenario, SENSOR_IDS, setScenario } from "@/lib/sensorSim";
import type { ScenarioMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_SCENARIOS: ScenarioMode[] = [
  "NORMAL", "BLASTING", "SLOW_CREEP", "COLLAPSE_RISK",
];

export async function GET() {
  const scenarios: Record<string, ScenarioMode> = {};
  SENSOR_IDS.forEach((id) => { scenarios[id] = getScenario(id); });
  return NextResponse.json({ scenarios });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { sensorId, scenario } = body as { sensorId?: string; scenario?: string };

  if (!sensorId || !SENSOR_IDS.includes(sensorId)) {
    return NextResponse.json({ error: `Invalid sensorId. Valid: ${SENSOR_IDS.join(", ")}` }, { status: 400 });
  }
  if (!scenario || !VALID_SCENARIOS.includes(scenario as ScenarioMode)) {
    return NextResponse.json(
      { error: `scenario must be one of: ${VALID_SCENARIOS.join(", ")}` },
      { status: 400 }
    );
  }

  setScenario(sensorId, scenario as ScenarioMode);
  return NextResponse.json({ ok: true });
}
