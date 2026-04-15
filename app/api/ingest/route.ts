import { NextRequest, NextResponse } from "next/server";
import { getIngestStats, ingestGatewayReadings } from "@/lib/liveIngestStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface IngestPayload {
  gatewayId: string;
  readings: Array<{
    timestamp?: string;
    sensorId: string;
    location?: string;
    vibrationAmplitude: number;
    stressLevel: number;
    displacement: number;
    acousticEmission: number;
    supportLoad: number;
    temperature: number;
    humidity: number;
    methane?: number;
    co?: number;
    displacementRate?: number;
    scenario?: "NORMAL" | "BLASTING" | "SLOW_CREEP" | "COLLAPSE_RISK";
  }>;
}

const numericFields = [
  "vibrationAmplitude",
  "stressLevel",
  "displacement",
  "acousticEmission",
  "supportLoad",
  "temperature",
  "humidity",
] as const;

function hasValidApiKey(req: NextRequest): boolean {
  const requiredApiKey = process.env.INGEST_API_KEY;
  if (!requiredApiKey) return true;

  const fromHeader = req.headers.get("x-api-key") ?? "";
  return fromHeader === requiredApiKey;
}

function isPayloadValid(body: unknown): body is IngestPayload {
  if (!body || typeof body !== "object") return false;
  const parsed = body as Partial<IngestPayload>;

  if (!parsed.gatewayId || typeof parsed.gatewayId !== "string") return false;
  if (!Array.isArray(parsed.readings) || parsed.readings.length === 0) return false;

  for (const row of parsed.readings) {
    if (!row || typeof row !== "object") return false;
    if (typeof row.sensorId !== "string" || row.sensorId.length < 2) return false;

    for (const field of numericFields) {
      const value = row[field];
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
    }

    if (row.methane !== undefined && (typeof row.methane !== "number" || !Number.isFinite(row.methane))) {
      return false;
    }

    if (row.co !== undefined && (typeof row.co !== "number" || !Number.isFinite(row.co))) {
      return false;
    }

    if (
      row.displacementRate !== undefined &&
      (typeof row.displacementRate !== "number" || !Number.isFinite(row.displacementRate))
    ) {
      return false;
    }
  }

  return true;
}

export async function POST(req: NextRequest) {
  if (!hasValidApiKey(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!isPayloadValid(body)) {
    return NextResponse.json(
      { error: "Invalid payload. Expected gatewayId and numeric sensor readings." },
      { status: 400 }
    );
  }

  ingestGatewayReadings(body.gatewayId, body.readings);

  return NextResponse.json({
    ok: true,
    ingested: body.readings.length,
    gatewayId: body.gatewayId,
    stats: getIngestStats(),
  });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    stats: getIngestStats(),
    ingestPath: "/api/ingest",
    auth: process.env.INGEST_API_KEY ? "x-api-key required" : "open (set INGEST_API_KEY to lock)",
  });
}
