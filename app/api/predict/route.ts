/**
 * POST /api/predict
 * Body: { vibrationAmplitude, stressLevel, displacement,
 *         acousticEmission, supportLoad, temperature, humidity }
 * Returns: PredictionResult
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

  const result = predict(body);
  return NextResponse.json(result);
}
