import type { SensorReading } from "./types";

interface IngestSensorReading {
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
  scenario?: SensorReading["scenario"];
}

interface StoredReading extends IngestSensorReading {
  gatewayId: string;
  updatedAt: number;
}

const readingStore = new Map<string, StoredReading>();

function toClockTs(input?: string): string {
  if (!input) return new Date().toTimeString().slice(0, 8);
  if (/^\d{2}:\d{2}:\d{2}$/.test(input)) return input;
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return new Date().toTimeString().slice(0, 8);
  return parsed.toTimeString().slice(0, 8);
}

export function ingestGatewayReadings(gatewayId: string, readings: IngestSensorReading[]) {
  const now = Date.now();
  for (const reading of readings) {
    readingStore.set(reading.sensorId, {
      ...reading,
      gatewayId,
      updatedAt: now,
    });
  }
}

export function getLiveSensorReadings(maxAgeMs = 30_000): SensorReading[] {
  const now = Date.now();
  const rows: SensorReading[] = [];

  readingStore.forEach((reading) => {
    if (now - reading.updatedAt <= maxAgeMs) {
      rows.push({
        timestamp: toClockTs(reading.timestamp),
        sensorId: reading.sensorId,
        location: reading.location ?? "Live Node",
        vibrationAmplitude: reading.vibrationAmplitude,
        stressLevel: reading.stressLevel,
        displacement: reading.displacement,
        acousticEmission: reading.acousticEmission,
        supportLoad: reading.supportLoad,
        temperature: reading.temperature,
        humidity: reading.humidity,
        methane: reading.methane ?? 0,
        co: reading.co ?? 0,
        displacementRate: reading.displacementRate ?? 0,
        scenario: reading.scenario ?? "NORMAL",
      });
    }
  });

  return rows.sort((a, b) => a.sensorId.localeCompare(b.sensorId));
}

export function getIngestStats() {
  let latestUpdate = 0;
  readingStore.forEach((reading) => {
    latestUpdate = Math.max(latestUpdate, reading.updatedAt);
  });

  return {
    sensorsInMemory: readingStore.size,
    lastUpdateEpochMs: latestUpdate,
  };
}
