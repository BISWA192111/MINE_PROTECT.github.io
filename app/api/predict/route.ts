/**
 * POST /api/predict
 * Body: { vibrationAmplitude, stressLevel, displacement,
 *         acousticEmission, supportLoad, temperature, humidity,
 *         methane, co }
 * Returns: PredictionResult (with safety override info)
 * 
 * Used for manual "what-if" predictions from the frontend.
 */

import { NextRequest, NextResponse } from "next/server";
import { predict } from "@/lib/predictor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const required = [
    "vibrationAmplitude", "stressLevel", "displacement",
    "acousticEmission", "supportLoad", "temperature", "humidity",
  ];

  for (const field of required) {
    if (typeof body[field] !== "number") {
      return NextResponse.json({ error: `Missing or invalid field: ${field}` }, { status: 400 });
    }
  }

  // Gas fields default to safe values if not provided
  const input = {
    vibrationAmplitude: body.vibrationAmplitude,
    stressLevel:        body.stressLevel,
    displacement:       body.displacement,
    acousticEmission:   body.acousticEmission,
    supportLoad:        body.supportLoad,
    temperature:        body.temperature,
    humidity:           body.humidity,
    methane:            typeof body.methane === "number" ? body.methane : 0,
    co:                 typeof body.co === "number" ? body.co : 0,
    displacementRate:   typeof body.displacementRate === "number" ? body.displacementRate : undefined,
    scenario:           typeof body.scenario === "string" ? body.scenario : undefined,
  };

  const result = predict(input);
  return NextResponse.json(result);
}
