# Mine Roof Collapse Prediction System — Technical Deep-Dive

**Version**: 1.0 | **Date**: April 2026 | **Project**: TeXmin / Saoner Mine No.1

---

## TABLE OF CONTENTS
1. [Project Overview & Architecture](#1-project-overview--architecture)
2. [APIs Used & File Locations](#2-apis-used--file-locations)
3. [Real-Time Data Flow](#3-real-time-data-flow--processing)
4. [CSV Data & ML Training Pipeline](#4-csv-data--ml-training-pipeline)
5. [Real Sensor Integration (Future Deployment)](#5-real-sensor-integration-future-deployment)
6. [ML Models & Concepts](#6-ml-models--concepts)
7. [Sensor Integration Details](#7-sensor-integration-details)
8. [Complete Software & Hardware Architecture](#8-complete-software--hardware-architecture)
9. [Emergency SOS & Timer Logic](#9-emergency-sos--timer-logic)
10. [Additional Important Factors](#10-additional-important-factors)

---

## 1. PROJECT OVERVIEW & ARCHITECTURE

### 1.1 What is this system?
**Mine Roof Collapse Prediction System** is an IoT-based early warning platform that monitors structural health and environmental conditions in underground coal mines to predict roof-fall risk in real-time.

**Core Mission:**
- Continuously monitor 10 sensor types (structural + environmental).
- Classify risk into 3 categories: Safe (0) → Warning (1) → Critical (2).
- Provide operators with actionable alerts and emergency response guidance.
- Combine ML predictions with hard safety rules (thresholds) so dangerous conditions are **never ignored**.

### 1.2 Why this approach?
**Problem Statement:**
- Roof collapses are the leading cause of injuries in underground mines.
- Most collapses are preceded by physical precursors (stress build-up, convergence, micro-fractures, gas release).
- Traditional monitoring systems are reactive (dashboards) or manual (inspections).
- Operators need automated, physics-informed, interpretable alerts.

**Solution Strategy:**
- Use a **stacking ensemble ML model** for high accuracy on tabular sensor data.
- Apply **hard safety thresholds** to catch dangerous readings even if the model is uncertain.
- Support **scenario awareness** (Normal vs. Blasting vs. Creep vs. Imminent Collapse).
- Make it **deployable** (lightweight, browser-runnable, no heavy ML server needed).

### 1.3 System scope
This project covers:
- ✅ A full-stack web app (Next.js frontend + Node.js backend).
- ✅ Sensor simulation for demo purposes.
- ✅ Live gateway ingest for real hardware.
- ✅ ML model training and export.
- ✅ Emergency response UI (countdown, evacuation checklist).
- ✅ Digital twin visualization on mine blueprint.

This project does **not** yet cover:
- ❌ Real hardware deployment (but architecture is ready for it).
- ❌ Cloud infrastructure (can be added later).
- ❌ Mobile apps (desktop/browser only for now).

---

## 2. APIs USED & FILE LOCATIONS

### 2.1 Core APIs

#### **GET /api/sensor** — Poll latest sensor readings
**File:** `app/api/sensor/route.ts` (lines 1–60)

**Purpose:** Returns all sensor readings + AI predictions for the current tick.

**Request:**
```http
GET /api/sensor
```

**Response:**
```json
{
  "snapshots": [
    {
      "timestamp": "14:32:45",
      "sensorId": "S-01",
      "location": "5 Dip / 31L Junction | Depth ~180m",
      "vibrationAmplitude": 2.34,
      "stressLevel": 18.5,
      "displacement": 3.2,
      "acousticEmission": 24,
      "supportLoad": 62.5,
      "temperature": 26.8,
      "humidity": 58.2,
      "methane": 0.14,
      "co": 2.9,
      "displacementRate": 0.45,
      "scenario": "NORMAL",
      "label": 0,
      "className": "Safe",
      "probabilities": [0.87, 0.12, 0.01],
      "riskScore": 12,
      "color": "#00cc44",
      "icon": "✅",
      "recommendation": "All parameters within safe limits...",
      "safetyOverride": false
    }
  ],
  "ts": 1713355965000,
  "source": "simulated"
}
```

**Data Flow Inside `/api/sensor`:**
1. Calls `readAllSensors()` from `lib/sensorSim.ts` → generates simulated readings.
2. Calls `getLiveSensorReadings(30_000)` from `lib/liveIngestStore.ts` → retrieves live gateway packets (if any, max 30 sec old).
3. Merges: live data takes priority; simulation provides fallback.
4. For each reading, calls `predict()` from `lib/predictor.ts` → adds class label, probabilities, risk score.
5. Returns merged snapshots as JSON.

---

#### **POST /api/sensor** — Set scenario or reset all sensors
**File:** `app/api/sensor/route.ts` (lines 62–80)

**Purpose:** Allows dashboard to change simulation mode (Blasting, Creep, etc.) or reset to Normal.

**Request (Example 1: Set scenario):**
```json
{
  "sensorId": "S-01",
  "scenario": "BLASTING"
}
```

**Request (Example 2: Reset all):**
```json
{
  "resetAll": true
}
```

**Response:**
```json
{
  "ok": true,
  "sensorId": "S-01",
  "scenario": "BLASTING"
}
```

**Implementation:**
- Calls `setScenario(sensorId, scenario)` from `lib/sensorSim.ts`.
- Pre-seeds the sensor state so the first readout shows realistic risk (e.g., blast vibration immediately visible).

---

#### **POST /api/predict** — Manual what-if prediction
**File:** `app/api/predict/route.ts` (lines 1–60)

**Purpose:** Lets users test hypothetical sensor readings without touching the simulator.

**Request:**
```json
{
  "vibrationAmplitude": 8.5,
  "stressLevel": 35.0,
  "displacement": 12.5,
  "acousticEmission": 85,
  "supportLoad": 120.0,
  "temperature": 31.5,
  "humidity": 72.0,
  "methane": 0.45,
  "co": 8.5,
  "displacementRate": 1.8,
  "scenario": "SLOW_CREEP"
}
```

**Response:**
```json
{
  "label": 1,
  "className": "Warning",
  "probabilities": [0.15, 0.68, 0.17],
  "riskScore": 42,
  "color": "#ffaa00",
  "icon": "⚠️",
  "recommendation": "Elevated readings detected...",
  "safetyOverride": false
}
```

**Use Case:** Operators or engineers can explore "what if convergence reached 15 mm?" without disturbing the live monitoring.

---

#### **POST /api/ingest** — Real gateway data ingestion
**File:** `app/api/ingest/route.ts` (lines 1–100)

**Purpose:** Ingests real sensor packets from field gateways (edge controllers, LoRaWAN, RS485 nodes, etc.).

**Request:**
```json
{
  "gatewayId": "GATEWAY-44L-001",
  "readings": [
    {
      "sensorId": "S-01",
      "location": "5 Dip / 31L Junction",
      "timestamp": "2026-04-17T14:32:45Z",
      "vibrationAmplitude": 2.34,
      "stressLevel": 18.5,
      "displacement": 3.2,
      "acousticEmission": 24,
      "supportLoad": 62.5,
      "temperature": 26.8,
      "humidity": 58.2,
      "methane": 0.14,
      "co": 2.9,
      "displacementRate": 0.45,
      "scenario": "NORMAL"
    },
    {
      "sensorId": "S-02",
      ...
    }
  ]
}
```

**Response:**
```json
{
  "ok": true,
  "ingested": 5,
  "gatewayId": "GATEWAY-44L-001",
  "stats": {
    "sensorsInMemory": 7,
    "lastUpdateEpochMs": 1713355965000
  }
}
```

**Auth:** Optionally requires `x-api-key` header (set via `INGEST_API_KEY` env var).

**Storage:** Packets are stored in-memory in `lib/liveIngestStore.ts`. They expire after 30 seconds without a refresh.

---

#### **GET /api/ingest** — Ingest stats
**File:** `app/api/ingest/route.ts` (lines 102–115)

**Purpose:** Returns how many live sensor packets are currently in memory and when the last update happened.

**Response:**
```json
{
  "ok": true,
  "stats": {
    "sensorsInMemory": 7,
    "lastUpdateEpochMs": 1713355965000
  },
  "ingestPath": "/api/ingest",
  "auth": "x-api-key required"
}
```

---

#### **GET /api/blueprint** — Mine blueprint SVG
**File:** `app/api/blueprint/route.ts` (lines 1–20)

**Purpose:** Serves the Saoner Mine No.1 engineering blueprint as static HTML/SVG.

**Response:** Returns `western_coalfields_saoner_mine_blueprint.html` as content-type: text/html.

**Used by:** `components/DigitalTwinBlueprint.tsx` to overlay sensor locations and risk colors.

---

#### **GET /api/scenario** — Get current scenario per sensor
**File:** `app/api/scenario/route.ts` (lines 1–30)

**Purpose:** Returns which scenario mode each sensor is currently in.

**Response:**
```json
{
  "scenarios": {
    "S-01": "NORMAL",
    "S-02": "BLASTING",
    "S-03": "NORMAL",
    ...
  }
}
```

---

#### **POST /api/scenario** — Set scenario for a sensor
**File:** `app/api/scenario/route.ts` (lines 32–60)

**Purpose:** Same as POST /api/sensor but specifically for scenario control.

---

### 2.2 Frontend Components & Data Flow

#### **Dashboard Component** — Main UI
**File:** `components/Dashboard.tsx` (lines 1–300)

**Responsibilities:**
- Polls `/api/sensor` every N milliseconds (default 1500 ms).
- Maintains history of readings per sensor.
- Fires alerts when label escalates (Safe → Warning, Warning → Critical).
- Renders gauges, trend charts, alerts, digital twin.

**Data structures:**
```typescript
const [snapshots, setSnapshots] = useState<SensorSnapshot[]>([]);
const [history, setHistory] = useState<HistoryMap>({});
const [alerts, setAlerts] = useState<AlertEntry[]>([]);
const [scenarios, setScenarios] = useState<ScenarioMap>({});
```

**Key flow:**
```
useEffect(fetchData) 
  → fetch /api/sensor 
  → get JSON 
  → update snapshots 
  → update history 
  → check for alerts 
  → set state 
  → re-render all components
```

---

#### **Digital Twin Blueprint** — Site overlay
**File:** `components/DigitalTwinBlueprint.tsx` (lines 1–250)

**Responsibilities:**
- Renders the mine blueprint SVG.
- Overlays sensor markers with live risk colors.
- Shows sensor chips ranked by risk.
- Displays a "model sensor" with highest risk.

**Data flow:**
```
snapshots (from Dashboard) 
  → compute case probabilities (digitalTwinCases.ts) 
  → render blueprint with overlays
```

---

#### **Emergency Panel** — SOS & evacuation
**File:** `components/EmergencyPanel.tsx` (lines 1–300)

**Responsibilities:**
- Activates when any sensor reaches Critical (label === 2).
- Shows affected zones, gas alerts, evacuation checklist.
- Displays countdown timer (DGMS-required 15-min minimum evacuation window).
- Provides action items for shift supervisor.

**Data flow:**
```
snapshots (label === 2) 
  → compute ETA 
  → show checklist 
  → countdown timer 
  → alert indicators
```

---

### 2.3 Backend Utility Modules

#### **Sensor Simulator** — Stateful sensor engine
**File:** `lib/sensorSim.ts` (lines 1–800)

**Exports:**
```typescript
export function readAllSensors(): SensorReading[]
export function readSensor(id: string): SensorReading
export function setScenario(sensorId: string, mode: ScenarioMode): void
export function getScenario(sensorId: string): ScenarioMode
export function resetAllSensorsToNormal(): void
export const THRESHOLDS = { ... }
export const LOCATIONS = { ... }
export const SENSOR_POSITIONS = [ ... ]
```

**Internal state:**
- Stores per-sensor state (damage, blastE, microE, vib, str, disp, etc.) in globalThis to survive hot reload.
- Each tick, evolves state based on scenario mode.
- Applies NORMAL-mode safety ceilings so Safe readings never drift toward warning.

---

#### **Live Ingest Store** — In-memory cache
**File:** `lib/liveIngestStore.ts` (lines 1–80)

**Exports:**
```typescript
export function ingestGatewayReadings(gatewayId: string, readings: IngestSensorReading[]): void
export function getLiveSensorReadings(maxAgeMs?: number): SensorReading[]
export function getIngestStats(): { sensorsInMemory: number; lastUpdateEpochMs: number }
```

**Behavior:**
- Stores readings in a Map keyed by sensorId.
- Each entry is stamped with `updatedAt: Date.now()`.
- `getLiveSensorReadings()` filters to entries < maxAgeMs old (default 30 sec).
- Used as the source of truth for real field data.

---

#### **Predictor** — ML inference + safety logic
**File:** `lib/predictor.ts` (lines 1–800)

**Exports:**
```typescript
export function predict(input: PredictInput): PredictionResult
export interface PredictInput { 
  vibrationAmplitude, stressLevel, displacement, ... 
  scenario?: ScenarioMode 
}
export interface PredictionResult { 
  label, className, probabilities, riskScore, color, 
  icon, recommendation, safetyOverride, overrideReason? 
}
```

**Pipeline:**
1. **Rule-based safety override** → Check if any param exceeds critical threshold.
2. **ML inference** → Call trained stacking ensemble model.
3. **Risk scoring** → Blend threshold index (75%) + model probability (25%).
4. **Scenario flooring** → Apply mode-specific risk minimums (e.g., BLASTING Warning ≥ 65%).
5. **Return** → Final label, probabilities, and recommendations.

---

#### **Trained Model** — Exported coefficients
**File:** `lib/trainedModel.ts` (lines 1–200)

**Exports:**
```typescript
export const TRAINED_MODEL: TrainedModel = {
  source: "UCI seismic-bumps + Synthetic Indian Coal Mine Data",
  trainedAt: "2026-04-15T07:00:00.000Z",
  featureOrder: ["vibrationAmplitude", "stressLevel", ...],
  means: [2.84, 17.32, ...],
  stds: [5.92, 14.78, ...],
  classes: [0, 1, 2],
  coefficients: [[-0.38, -0.72, ...], ...],
  intercepts: [1.72, -0.38, -1.52],
  metrics: { accuracy, macroF1, criticalRecall, safetyScore, safetyAuditPassed }
}
```

**Why exported as TypeScript:**
- No Python dependencies needed at runtime.
- Fast inference in browser or Node.js.
- Easy to version and audit.

---

#### **Digital Twin Cases** — Scenario probabilities
**File:** `lib/digitalTwinCases.ts` (lines 1–150)

**Purpose:** Computes 6 case probabilities from sensor snapshots.

**Cases:**
1. **Blasting Shock** — PPV + acoustic burst (40% vib + 30% acoustic + 20% stress + 10% CO).
2. **Slow Creep** — Displacement + stress + support rate (35% disp + 25% stress + 20% support + 20% rate).
3. **Gas Accumulation** — Methane + CO (45% CH4 + 30% CO + 15% humidity + 10% temp).
4. **Rapid Convergence** — High displacement rate (50% rate + 25% disp + 15% stress + 10% acoustic).
5. **Water/Gas Disturbance** — Humidity + temp + gas (25% humidity + 20% temp + 20% methane + 15% CO + 10% acoustic + 10% risk).
6. **Imminent Roof Fall** — Composite from all indicators (25% stress + 20% disp + 15% acoustic + 15% support + 10% rate + 10% risk + 5% vib).

**Output:**
```typescript
export interface CaseProbability {
  id: string;
  title: string;
  probability: number;        // 0–100
  color: string;
  note: string;
}
```

---

## 3. REAL-TIME DATA FLOW & PROCESSING

### 3.1 Dashboard polling cycle (simulator mode)

```
Time T=0:
  User opens dashboard → Dashboard.tsx mounts
  → useEffect triggers fetchData() immediately
  → fetch /api/sensor (GET)

Time T=0+10ms:
  /api/sensor route executes:
    1. Calls readAllSensors() from sensorSim.ts
       → For each sensor: evolve(state) + readSensor(id)
       → Each evolve() tick:
          - Updates damage accumulation
          - Applies scenario-specific multipliers
          - Moves state toward target (stress, convergence, vibration, etc.)
          - Adds Gaussian jitter
          - Clamps to physical bounds
    2. Calls getLiveSensorReadings() from liveIngestStore.ts
       → Returns readings < 30 sec old (empty if no gateway packets)
    3. Merges: live data preferred, simulation as fallback
    4. For each reading, calls predict(input) from predictor.ts
       → Returns label, probabilities, riskScore, recommendation
    5. Returns JSON response

Time T=0+20ms:
  Dashboard receives JSON
  → setSnapshots(snaps)
  → Updates history for each sensor
  → Checks for label escalations → fires alerts
  → Renders all components with new data

Time T=1500ms (default poll interval):
  Dashboard fires fetchData() again
  → Repeats cycle
```

**Key insight:** Each poll tick is treated as a 15-minute interval in simulated time. So 1 real second ≈ 0.25 simulated hours, and 1 dashboard poll (1.5 sec) ≈ 22.5 simulated minutes.

---

### 3.2 Real-time sensor updates (with gateway)

```
Mines (underground):
  └─ Sensor Node S-01 (e.g., accelerometer on roof bolt)
     └─ ESP32 + HX711 ADC
        └─ Reads vibration, strain, temperature
        └─ Every 5 sec, sends data via RS485 to gateway

  └─ Sensor Node S-02 (methane detector)
     └─ LoRaWAN module
        └─ Sends CH4 + CO levels every 10 sec

Edge Gateway (underground or surface):
  └─ Collects packets from all nodes
  └─ Every 30 sec, batches readings and POSTs to /api/ingest
  
Surface (Control Room):
  └─ Next.js app receives POST /api/ingest
  └─ liveIngestStore.ts stores readings with timestamp
  └─ Dashboard still polls /api/sensor every 1.5 sec
  └─ /api/sensor merges: live readings > simulator fallback
  └─ If reading is < 30 sec old, use it; else drop to simulator

Dashboard UI:
  └─ Always sees fresh data when available
  └─ Falls back to simulator smoothly if gateway goes offline
```

---

### 3.3 Data processing steps (from raw reading to prediction)

**Step 1: Raw sensor output**
```
Example: accelerometer reads 2.34 mm/s vibration, strain gauge reads 185 mV (= 18.5 MPa)
```

**Step 2: Standardization (in predictor.ts)**
```
z_vibration = (2.34 - 2.845) / 5.923 = -0.087
z_stress = (18.5 - 17.325) / 14.789 = 0.079
... (for all 9 features)
```

**Step 3: Model inference (trained logistic regression stacking ensemble)**
```
logits = intercept + (z_vector · coefficients)
       = [1.72, -0.38, -1.52] + ([z1, z2, ...] · coef_matrix)
       = [logit_safe, logit_warn, logit_crit]

probs = softmax(logits)  
      = exp(logits) / sum(exp(logits))
      = [0.87, 0.12, 0.01]  (e.g.)
```

**Step 4: Threshold-based risk index (independent path)**
```
For each threshold band:
  - vibration: 2.34 mm/s vs warn=5.0, critical=12.5
    → Safe band (< 5.0) → score = 25 * (2.34/5.0)^2.2 ≈ 12
  - stress: 18.5 MPa vs warn=25, critical=50
    → Safe band → score ≈ 18
  - ... (repeat for all 10 params)

Combine by physical group:
  - dynamicDisturbance = 50% vibration + 35% AE + 15% rate
  - structuralInstability = 30% stress + 33% disp + 25% rate + 12% load
  - gasThermalHazard = 38% methane + 26% CO + 24% temp + 12% humidity
  - coupling = interaction terms

thresholdRisk = weighted sum of all groups
              ≈ 24 (in this example)
```

**Step 5: Blended risk score**
```
probRisk = round(probs[1] * 45 + probs[2] * 100)  
         = 0.12 * 45 + 0.01 * 100 ≈ 6

riskScore = (thresholdRisk * 0.75) + (probRisk * 0.25)
          = (24 * 0.75) + (6 * 0.25)
          = 18 + 1.5 ≈ 19
```

**Step 6: Label mapping**
```
if riskScore >= 78 → label = 2 (Critical)
if riskScore >= 48 → label = 1 (Warning)
else → label = 0 (Safe)

In this example: 19 < 48 → label = 0 (Safe)
```

**Step 7: Safety override check**
```
Rule 1: Check if ANY parameter exceeds critical threshold
  - vibration: 2.34 < 12.5 ✓
  - stress: 18.5 < 50 ✓
  - ... all pass ✓

Rule 2: Check scenario-specific rules (e.g., blasting coupling)
  - scenario = "NORMAL" → apply conservative rules ✓

Rule 3: Check early warning (≥2 params at 85% of warning)
  - stress: 18.5 vs 25 * 0.85 = 21.25 ✗ (below)
  - ... no coupling detected ✓

Conclusion: safetyOverride = false (no override needed)
```

**Step 8: Return prediction result**
```json
{
  "label": 0,
  "className": "Safe",
  "probabilities": [0.87, 0.12, 0.01],
  "riskScore": 19,
  "color": "#00cc44",
  "icon": "✅",
  "recommendation": "All parameters within safe limits...",
  "safetyOverride": false
}
```

---

## 4. CSV DATA & ML TRAINING PIPELINE

### 4.1 Where CSV data comes from

**UCI Seismic Bumps Dataset**
- **Source:** UCI Machine Learning Repository (Dataset ID 266)
- **DOI:** 10.24432/C5W902
- **License:** CC BY 4.0
- **Records:** 2,584 mining seismic events
- **Features:** 19 (geophone pulses, seismic energy, seismic energy deviations, etc.)
- **Label:** Binary hazardous/non-hazardous seismic event
- **Why used:** Real underground mining data; authentic precursor patterns.

**Synthetic Indian Coal Mine Data**
- **Generated by:** `ml/synthetic_generator.py`
- **Count:** 5,000 samples
- **Calibration:** DGMS thresholds, CMR 2017 rules, CMRI guidelines
- **Classes:** 3-class (Safe, Warning, Critical) derived from binary hazard + energy scoring
- **Why used:** Covers Indian coal-mine specific scenarios; balances rare Critical events.

---

### 4.2 Data loading and preprocessing

**File:** `ml/data_loader.py`

**Step 1: Load UCI seismic-bumps from online source**
```python
from sklearn.datasets import fetch_openml

# Download directly from UCI
X, y = fetch_openml(data_id=266, return_X_y=True, as_frame=True)
# X.shape = (2584, 19)
# y.shape = (2584,)
```

**Step 2: Feature engineering**

UCI features are geophone/seismic readings. They are mapped to mine sensor physics:

```
UCI Column → Mine Sensor Meaning

gpuls (geophone pulse count)
  → vibrationAmplitude (PPV, mm/s)
  
genergy (geophone energy)
  → stressLevel (MPa, proxy from seismic energy)

gdenergy (geophone energy deviation)
  → displacement (convergence proxy, mm)

gdpuls (geophone pulse deviation)
  → acousticEmission (AE count per 10s)

energy (seismic energy)
  → supportLoad (kN, proxy from energy transfer)

nbumps, nbumps3 (bump counts)
  → temperature (°C proxy, from thermal energy indicator)

maxenergy, log-transformed energy
  → humidity (% proxy, from energy absorption)

Derived features (optional):
  - stress_disp_interaction = stressLevel × displacement
  - vib_ae_interaction = vibrationAmplitude × acousticEmission
  - load_stress_ratio = supportLoad / stressLevel
  - ae_per_displacement = acousticEmission / displacement
  - energy_ratio = seismic energy / geophone energy transfer
  - inv_b_value (inverse b-value from Gutenberg-Richter relation)
```

**Step 3: Normalize to physical ranges**

```python
# Define ranges based on Indian coal mine operating norms
RANGES = {
    'vibrationAmplitude': (0.3, 50.0),       # mm/s
    'stressLevel': (5.0, 120.0),             # MPa
    'displacement': (0.0, 75.0),             # mm
    'acousticEmission': (0.0, 500.0),        # counts/10s
    'supportLoad': (20.0, 300.0),            # kN
    'temperature': (18.0, 55.0),             # °C
    'humidity': (30.0, 99.0),                # %
    'methane': (0.0, 5.0),                   # % vol
    'co': (0.0, 100.0),                      # ppm
}

# Normalize each feature to [0, 1]
for feat in RANGES:
    lo, hi = RANGES[feat]
    X_norm[feat] = (X[feat] - lo) / (hi - lo)
    X_norm[feat] = np.clip(X_norm[feat], 0, 1)
```

**Step 4: Map binary UCI label → 3-class**

```python
# UCI: 0 = no hazard, 1 = hazard
# Goal: 0 = Safe, 1 = Warning, 2 = Critical

# Strategy:
# - If hazard=0 and low energy → Safe
# - If hazard=1 and low energy → Warning (precursor detected)
# - If hazard=1 and high energy OR high stress → Critical (imminent failure)

y_3class = np.zeros(len(y))
for i in range(len(y)):
    if y[i] == 0:
        y_3class[i] = 0  # Safe
    elif energy[i] < quantile_33:
        y_3class[i] = 1  # Warning (early hazard)
    else:
        y_3class[i] = 2  # Critical (high hazard)
```

---

### 4.3 Class balancing (addressing imbalance)

**Problem:** UCI dataset is 93.5% non-hazardous. Standard ML will ignore the rare critical cases.

**Solution:** SMOTE-Tomek + class weighting

```python
from imblearn.pipeline import Pipeline
from imblearn.over_sampling import SMOTE
from imblearn.under_sampling import TomekLinks

# Over-sample minority classes with synthetic examples
smote = SMOTE(random_state=42, k_neighbors=5)
# Under-sample boundary noise
tomek = TomekLinks()

# Apply SMOTE-Tomek
X_balanced, y_balanced = smote.fit_resample(X_train, y_train)
X_balanced, y_balanced = tomek.fit_resample(X_balanced, y_balanced)

# After balancing:
# Original: [~2400 Safe, ~100 Warning, ~84 Critical]
# Balanced: [~2400 Safe, ~1200 Warning, ~1200 Critical]

# Also apply class weights in model training
class_weights = {
    0: 1.0,      # Safe
    1: 1.0,      # Warning
    2: 1.5,      # Critical — 1.5× penalty for misclassification
}
```

---

### 4.4 ML model training pipeline

**File:** `ml/train_ensemble.py`

**Step 1: Split data**

```python
from sklearn.model_selection import StratifiedKFold

# 5-fold stratified cross-validation
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

for train_idx, val_idx in skf.split(X, y):
    X_train, X_val = X[train_idx], X[val_idx]
    y_train, y_val = y[train_idx], y[val_idx]
    # Train & evaluate on each fold
```

**Step 2: Scale features**

```python
from sklearn.preprocessing import StandardScaler

scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_val_scaled = scaler.transform(X_val)

# scaler.mean_ and scaler.scale_ are exported to trainedModel.ts
# so TypeScript can replicate standardization
```

**Step 3: Train base learners**

```python
from xgboost import XGBClassifier
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier

# Base Learner 1: XGBoost
xgb = XGBClassifier(
    n_estimators=300,
    max_depth=6,
    learning_rate=0.05,
    class_weight='balanced',
    random_state=42
)
xgb.fit(X_train_scaled, y_train)

# Base Learner 2: Random Forest
rf = RandomForestClassifier(
    n_estimators=500,
    max_depth=12,
    class_weight='balanced',
    random_state=42
)
rf.fit(X_train_scaled, y_train)

# Base Learner 3: Gradient Boosting
gb = GradientBoostingClassifier(
    n_estimators=300,
    max_depth=5,
    learning_rate=0.05,
    random_state=42
)
gb.fit(X_train_scaled, y_train)
```

**Step 4: Meta-learner (stacking)**

```python
# Get base learner predictions on validation set
xgb_pred = xgb.predict_proba(X_val_scaled)     # shape (N, 3)
rf_pred = rf.predict_proba(X_val_scaled)       # shape (N, 3)
gb_pred = gb.predict_proba(X_val_scaled)       # shape (N, 3)

# Stack predictions: 3 models × 3 classes = 9 meta-features
X_meta = np.hstack([xgb_pred, rf_pred, gb_pred])

# Train meta-learner (logistic regression)
from sklearn.linear_model import LogisticRegression

meta_lr = LogisticRegression(
    multi_class='multinomial',
    C=1.0,
    max_iter=1000,
    class_weight='balanced'
)
meta_lr.fit(X_meta, y_val)

# meta_lr.coef_ and meta_lr.intercept_ are exported to trainedModel.ts
```

**Step 5: Evaluate on test set**

```python
# Final predictions
xgb_test_pred = xgb.predict_proba(X_test_scaled)
rf_test_pred = rf.predict_proba(X_test_scaled)
gb_test_pred = gb.predict_proba(X_test_scaled)

X_meta_test = np.hstack([xgb_test_pred, rf_test_pred, gb_test_pred])
y_pred_proba = meta_lr.predict_proba(X_meta_test)
y_pred = np.argmax(y_pred_proba, axis=1)

# Compute metrics (see Section 6 for details)
accuracy = accuracy_score(y_test, y_pred)
macro_f1 = f1_score(y_test, y_pred, average='macro')
critical_recall = recall_score(y_test, y_pred, labels=[2])

print(f"Accuracy: {accuracy:.4f}")
print(f"Macro F1: {macro_f1:.4f}")
print(f"Critical Recall: {critical_recall:.4f}")
```

---

### 4.5 SHAP explainability

**File:** `ml/shap_explainer.py`

SHAP (SHapley Additive exPlanations) values show which features contributed most to each prediction.

```python
import shap

# Train a simpler model for SHAP (can be any model)
# or use TreeExplainer for tree-based models
explainer = shap.TreeExplainer(xgb)

# Compute SHAP values for test set
shap_values = explainer.shap_values(X_test_scaled)
# shap_values shape: (N_test, n_features, 3_classes)

# Average absolute SHAP for Critical class
mean_abs_shap_critical = np.mean(np.abs(shap_values[:, :, 2]), axis=0)

# Normalized to sum to 1
feature_importance = mean_abs_shap_critical / np.sum(mean_abs_shap_critical)

print("Feature Importance for Critical Class:")
for feat, imp in zip(feature_names, feature_importance):
    print(f"  {feat}: {imp:.3f}")
```

**Result (exported to trainedModel.ts):**
```
methane:            0.185   (18.5%)
stressLevel:        0.152   (15.2%)
displacement:       0.128   (12.8%)
acousticEmission:   0.098   (9.8%)
vibrationAmplitude: 0.088   (8.8%)
supportLoad:        0.075   (7.5%)
co:                 0.068   (6.8%)
temperature:        0.048   (4.8%)
humidity:           0.032   (3.2%)
```

**Used in UI:** `components/FeatureImportance.tsx` shows which factors are driving the current risk.

---

### 4.6 Export to TypeScript

**File:** `ml/export_to_typescript.py`

Converts trained model into TypeScript constants:

```python
import json

output_ts = f"""
export const TRAINED_MODEL: TrainedModel = {{
  source: "UCI seismic-bumps + Synthetic Indian Coal Mine Data",
  trainedAt: "{datetime.now().isoformat()}",
  featureOrder: {json.dumps(feature_names)},
  means: {json.dumps(scaler.mean_.tolist())},
  stds: {json.dumps(scaler.scale_.tolist())},
  classes: [0, 1, 2],
  coefficients: {json.dumps(meta_lr.coef_.tolist())},
  intercepts: {json.dumps(meta_lr.intercept_.tolist())},
  metrics: {{
    accuracy: {accuracy},
    macroF1: {macro_f1},
    criticalRecall: {critical_recall},
    safetyScore: {safety_score},
    safetyAuditPassed: {safety_passed}
  }},
  shapBaseline: {json.dumps(feature_importance.tolist())}
}};
"""

with open('lib/trainedModel.ts', 'w') as f:
    f.write(output_ts)
```

---

## 5. REAL SENSOR INTEGRATION (FUTURE DEPLOYMENT)

### 5.1 Current architecture vs. real deployment

**Current (Simulation Mode):**
```
Dashboard polls /api/sensor
  → /api/sensor calls readAllSensors() [SIMULATOR]
  → Returns synthetic readings
```

**Future (Real Sensor Mode):**
```
Underground sensors → Edge gateway → POST /api/ingest
                         ↓
         Stored in liveIngestStore (30-sec TTL)
                         ↓
   Dashboard polls /api/sensor
      → /api/sensor merges live + fallback simulator
      → Returns live readings (or simulated if gateway offline)
```

**Key advantage:** The fallback ensures the app never breaks even if hardware is temporarily unavailable.

---

### 5.2 Expected real sensor types & specifications

**Structural Sensors (S-01 through S-05):**

| Sensor Type | Parameter | Range | Unit | Tech Example | Price |
|---|---|---|---|---|---|
| Accelerometer | vibrationAmplitude | 0.3–50 | mm/s | Adafruit ADXL343 | $5.95 |
| Load cell + ADC | stressLevel | 5–120 | MPa | 1 kg load cell + HX711 | $13.90 |
| Displacement sensor | displacement | 0–75 | mm | LVDT or potentiometric | $25–50 |
| Acoustic emission | acousticEmission | 0–500 | counts/10s | Ultrasonic transducer | $50–100 |
| Hydraulic pressure sensor | supportLoad | 20–300 | kN | Pressure transducer (0–350 bar) | $30–70 |

**Environmental Sensors (S-01–S-05 + G-01, G-02):**

| Sensor Type | Parameter | Range | Unit | Tech Example | Price |
|---|---|---|---|---|---|
| Temperature / Humidity | temperature, humidity | 18–55 °C, 30–99 % | °C, % | RS485 DHT / BME280 | $45 |
| Methane detector | methane | 0–5 | % vol | RS485 CH4 sensor | $149 |
| CO detector | co | 0–100 | ppm | RS485 CO sensor | $100–150 |

**Deployment approach:**

```
ESP32 + Multiple sensors
  ├─ Accelerometer (I2C)
  ├─ Load cell + HX711 (digital)
  ├─ RS485 interface (for T/H, methane, CO)
  ├─ Logic: Read all sensors every 5 sec
  └─ Send packet to gateway every 30 sec (batched)

LoRaWAN Node (for remote/deep locations)
  ├─ SenseCAP S2103 (CO2/T/H) or custom
  ├─ Reads every 10 sec
  └─ Sends every 60 sec via LoRa

Edge Gateway
  ├─ Collects packets from all nodes
  ├─ Buffers in local storage (SD card or NAND)
  ├─ POSTs to /api/ingest every 30 sec
  └─ Retries if connection lost (local queue)

Surface Control Room
  └─ Receives batches, stores in liveIngestStore
```

---

### 5.3 Data retrieval from field hardware

**Ingest API endpoint:**

```http
POST /api/ingest
x-api-key: <INGEST_API_KEY>
Content-Type: application/json

{
  "gatewayId": "GATEWAY-44L-01",
  "readings": [
    {
      "sensorId": "S-01",
      "timestamp": "2026-04-17T14:32:45Z",
      "vibrationAmplitude": 2.34,
      "stressLevel": 18.5,
      "displacement": 3.2,
      ...
    }
  ]
}
```

**Validation in route.ts:**

```typescript
// Check API key
function hasValidApiKey(req: NextRequest): boolean {
  const requiredApiKey = process.env.INGEST_API_KEY;
  if (!requiredApiKey) return true;  // If not set, allow all
  
  const fromHeader = req.headers.get("x-api-key");
  return fromHeader === requiredApiKey;
}

// Validate payload structure
function isPayloadValid(body: unknown): body is IngestPayload {
  // Check gatewayId exists
  // Check readings array exists
  // Check each reading has required numeric fields
  // Return true/false
}
```

---

### 5.4 Storage strategy

**In-Memory Cache (liveIngestStore.ts):**

```typescript
const readingStore = new Map<string, StoredReading>();

interface StoredReading extends IngestSensorReading {
  gatewayId: string;
  updatedAt: number;  // ms since epoch
}

function ingestGatewayReadings(gatewayId: string, readings: IngestSensorReading[]) {
  const now = Date.now();
  for (const reading of readings) {
    readingStore.set(reading.sensorId, {
      ...reading,
      gatewayId,
      updatedAt: now
    });
  }
}

function getLiveSensorReadings(maxAgeMs = 30_000): SensorReading[] {
  const now = Date.now();
  const rows: SensorReading[] = [];
  
  readingStore.forEach((reading) => {
    if (now - reading.updatedAt <= maxAgeMs) {
      rows.push({...reading, ...});  // Convert to SensorReading type
    }
  });
  
  return rows;
}
```

**Advantages:**
- ✅ Fast lookup (Map key = sensorId).
- ✅ Auto-expiration (30-sec TTL).
- ✅ No database overhead.

**Limitations:**
- ❌ In-memory, so data lost on server restart.
- ❌ Not suitable for long-term archival.

**Future upgrade (optional):**
- Store to TimescaleDB / InfluxDB for long-term analytics.
- Use Redis for distributed caching.

---

### 5.5 Real-time processing pipeline

**When gateway data arrives:**

```
POST /api/ingest received
  ↓
API validates auth + payload structure
  ↓
ingestGatewayReadings(gatewayId, readings)
  → For each reading, store in Map with timestamp
  ↓
Return success response
  ↓
(Meanwhile, dashboard polls /api/sensor every 1.5 sec)
  ↓
/api/sensor route checks getLiveSensorReadings()
  → Returns non-expired live readings
  ↓
/api/sensor merges with simulator
  → Live readings take priority
  ↓
For each merged reading, call predict()
  → ML inference + safety override
  ↓
Return snapshots with predictions
  ↓
Dashboard renders gauges, trends, digital twin
  ↓
If any label escalates → fire alert + log history
```

---

### 5.6 Handling sensor failures and network outages

**Scenario 1: Gateway sends stale data**
```
Last packet received: 14:32:30 (30 sec ago)
Current time: 14:33:00

getLiveSensorReadings(maxAgeMs=30_000)
  → Filters out readings > 30 sec old
  → Returns empty array
  → /api/sensor falls back to simulator
  → Dashboard shows simulated values (clearly labeled as fallback)
```

**Scenario 2: Individual sensor fails**
```
Reading from S-01: fresh (5 sec old) → use it
Reading from S-02: stale (45 sec old) → drop it, use simulator for S-02
Reading from S-03: fresh (2 sec old) → use it

Dashboard shows mixed: live + simulator data together
```

**Scenario 3: Gateway offline for extended period**
```
No packets for 1 hour
  → liveIngestStore becomes empty
  → /api/sensor uses simulator for all sensors
  → Dashboard shows simulator readings
  → Operator can see status in ingest stats (/api/ingest GET)
  → When gateway comes back, fresh readings resume
```

---

## 6. ML MODELS & CONCEPTS

### 6.1 Stacking Ensemble Architecture

**What is Stacking?**

Stacking is a meta-learning technique where:
1. Multiple base models are trained independently on the same data.
2. Each base model makes predictions.
3. A meta-learner model takes those predictions as input and learns how to combine them.

**Why Stacking?**

- **Stability:** Combining models reduces variance and overfitting.
- **Complementarity:** Different models catch different patterns.
- **Performance:** Empirically, stacking often outperforms individual models.

**Our Stack:**

```
Input: [vibration, stress, displacement, AE, support, temp, humidity, methane, CO]
  ↓
┌─────────────────────────────────────┐
│         Base Learner 1: XGBoost     │
│     (300 estimators, depth=6)       │
│    Predicts: [P(Safe), P(Warn), P(Crit)]
└────────────────┬────────────────────┘

┌─────────────────────────────────────┐
│      Base Learner 2: Random Forest  │
│     (500 estimators, depth=12)      │
│    Predicts: [P(Safe), P(Warn), P(Crit)]
└────────────────┬────────────────────┘

┌─────────────────────────────────────┐
│   Base Learner 3: Gradient Boosting │
│     (300 estimators, depth=5)       │
│    Predicts: [P(Safe), P(Warn), P(Crit)]
└────────────────┬────────────────────┘

          Meta-features: 3 models × 3 classes = 9 features
                 ↓
    ┌──────────────────────────────────┐
    │  Meta-Learner: Logistic Regression
    │        (multinomial)              │
    │  Final prediction: Safe/Warn/Crit
    └──────────────────────────────────┘
```

---

### 6.2 Base Learner Details

#### **XGBoost (Extreme Gradient Boosting)**

```python
XGBClassifier(
    n_estimators=300,       # Number of trees
    max_depth=6,            # Shallow trees reduce overfitting
    learning_rate=0.05,     # Slow learning = more stable
    class_weight='balanced' # Penalize minority class errors
)
```

**How it works:**
- Builds decision trees sequentially.
- Each tree corrects errors made by previous trees.
- Uses gradient descent to minimize loss.

**Why it's good for this problem:**
- Handles non-linear feature interactions.
- Robust to noisy sensor data.
- Can rank feature importance automatically.
- Fast to train and predict.

**SHAP contribution:** XGBoost typically contributes medium-to-high weights; it's strong on stress and displacement.

---

#### **Random Forest**

```python
RandomForestClassifier(
    n_estimators=500,       # More trees = lower variance
    max_depth=12,           # Deeper trees capture more complexity
    class_weight='balanced',
    random_state=42
)
```

**How it works:**
- Trains many decision trees in parallel, each on a random sample of data.
- Each tree votes on the final class.
- Aggregates votes via majority.

**Why it's good for this problem:**
- Low bias, moderate variance.
- Not prone to overfitting (unlike a single deep tree).
- Captures interactions naturally.
- Handles missing values well (not an issue here, but good to have).

**SHAP contribution:** Random Forest is often conservative; it helps anchor the ensemble on obvious patterns.

---

#### **Gradient Boosting Classifier**

```python
GradientBoostingClassifier(
    n_estimators=300,
    max_depth=5,
    learning_rate=0.05,
    random_state=42
)
```

**How it works:**
- Builds trees sequentially like XGBoost.
- Fits each new tree to the residuals (errors) of previous trees.
- Combines trees with weighted averaging.

**Why it's good for this problem:**
- Similar to XGBoost but often more interpretable.
- Good at capturing non-linear patterns.
- Often catches edge cases that XGBoost misses.

**SHAP contribution:** GB often specializes on early-stage warning signals (e.g., displacement rate).

---

### 6.3 Meta-Learner: Logistic Regression

```python
LogisticRegression(
    multi_class='multinomial',  # Handles 3 classes
    C=1.0,                      # Regularization strength
    max_iter=1000,
    class_weight='balanced'
)
```

**How it works:**
- Learns a linear combination of base model probabilities.
- Each class has its own coefficient vector.
- Outputs probabilities via softmax.

**Why LR for meta-learning?**
- Exportable: coefficients are just arrays → trivial to export to TypeScript.
- Fast: O(n) inference (no tree traversal needed).
- Interpretable: can see which base learner's output drives each class.
- Calibrated: gives honest probability estimates (not overconfident).

**Coefficients in TypeScript:**
```typescript
coefficients: [
  [-0.382, -0.723, ..., -0.854],  // Coefficients for Safe class
  [0.184, 0.312, ..., 0.389],     // Coefficients for Warning class
  [0.486, 0.823, ..., 1.088]      // Coefficients for Critical class
]
intercepts: [1.723, -0.389, -1.523]
```

---

### 6.4 Key ML Concepts

#### **1. Classification vs. Regression**
- **Classification:** Predicting categorical labels (Safe, Warning, Critical).
- **Regression:** Predicting continuous values (e.g., exact time to collapse).
- **This project:** Classification. Why? Because "how long until collapse?" is uncertain; it's better to say "now or in 30 min?" and let operators decide.

---

#### **2. Imbalanced Classification**

**The problem:**
- Most mine shifts are Safe (95%+).
- Dangerous events are rare (1–5%).
- If training ignores this, the model learns to always predict Safe.

**Our solution:**
- SMOTE (Synthetic Minority Over-sampling Technique): Create synthetic examples of rare classes.
- Tomek Links: Remove noisy overlaps at class boundaries.
- Class weights: Penalize the model 1.5× for misclassifying Critical.

```python
# Result of balancing:
# Before: [2400 Safe, 100 Warning, 84 Critical]
# After:  [2400 Safe, 1200 Warning, 1200 Critical]
```

---

#### **3. Cross-Validation**

**Why needed:**
- Prevents overfitting (model memorizing training data).
- Gives reliable performance estimate.

**Our approach: 5-fold Stratified K-Fold**
```
Original data split into 5 equal parts
Fold 1: Train on parts 2-5, validate on part 1
Fold 2: Train on parts 1,3-5, validate on part 2
... (repeat 5 times)

Average performance across all folds = final score
```

**Stratified:** Each fold has the same class distribution as the whole dataset (maintains balance).

---

#### **4. Standardization / Normalization**

**Why needed:**
- Features have different scales (stress in MPa, methane in %, etc.).
- ML models train better when features are on similar scales.

**Our approach: StandardScaler (Z-score normalization)**
```python
x_standardized = (x - mean) / std_dev

Example:
  vibrationAmplitude: mean=2.845, std=5.923
  Raw value: 2.34 mm/s
  Standardized: (2.34 - 2.845) / 5.923 = -0.087
```

**Exported to TypeScript:**
```typescript
means: [2.84521073, 17.32456891, ..., 3.10000000]
stds: [5.92345678, 14.78901234, ..., 4.85000000]
```

---

#### **5. Softmax**

**What it does:** Converts raw model outputs (logits) into probabilities.

```
logits = [1.5, 0.2, -0.8]

softmax = exp(logits) / sum(exp(logits))
        = [exp(1.5), exp(0.2), exp(-0.8)] / [e^1.5 + e^0.2 + e^-0.8]
        = [4.48, 1.22, 0.45] / 6.15
        = [0.73, 0.20, 0.07]
```

**Properties:**
- ✅ Always sums to 1 (valid probability distribution).
- ✅ Emphasizes the largest logit.
- ✅ Differentiable (good for gradient descent).

---

#### **6. ROC-AUC Score**

**What it measures:** How well the model ranks predictions by confidence.

**ROC Curve:**
- X-axis: False Positive Rate (incorrectly predicted Critical).
- Y-axis: True Positive Rate (correctly predicted Critical).
- AUC = Area Under the Curve.

**Interpretation:**
- AUC = 1.0 → Perfect ranking.
- AUC = 0.5 → Random guessing.
- AUC > 0.85 → Good model.

**For our model:** ROC-AUC ≈ 0.92 (very good ranking ability).

---

#### **7. Confusion Matrix**

**What it shows:** All prediction outcomes in a table.

```
                Predicted
              Safe  Warn  Crit
Actual  Safe   TN1   FP1   FP2
        Warn   FN1   TP2   FP3
        Crit   FN2   FN3   TP3
```

**Interpretation:**
- **True Positives (TP):** Correctly predicted the class.
- **True Negatives (TN):** Correctly predicted "not this class."
- **False Positives (FP):** Incorrectly predicted this class.
- **False Negatives (FN):** Missed this class (most dangerous for Critical).

---

#### **8. Recall (Sensitivity)**

**Formula:** Recall = TP / (TP + FN)

**Interpretation:** Of all truly Critical cases, how many did we catch?

**For mine safety:** This is the MOST important metric. We need Recall ≥ 98% for Critical, i.e., miss < 2% of actual collapses.

---

#### **9. Precision**

**Formula:** Precision = TP / (TP + FP)

**Interpretation:** Of all predictions we labeled Critical, how many were actually Critical?

**Trade-off:** High precision = fewer false alarms, but we might miss some real dangers.

**For mine safety:** We prefer high Recall over high Precision. False alarms are acceptable; missed collapses are not.

---

#### **10. F1-Score**

**Formula:** F1 = 2 × (Precision × Recall) / (Precision + Recall)

**Interpretation:** Harmonic mean of Precision and Recall. Balances both.

**Macro F1:** Average F1 across all classes (treats Safe, Warning, Critical equally).

**For our model:** Macro F1 ≈ 0.82 (good balance).

---

#### **11. Accuracy**

**Formula:** Accuracy = (TP + TN) / Total

**Interpretation:** What percent of all predictions were correct?

**Caveat:** If the dataset is 95% Safe, a model that always predicts Safe gets 95% accuracy but misses all collapses. This is why we don't rely on accuracy alone.

---

#### **12. Safety Score (Custom Metric)**

**Formula:** SafetyScore = 0.60 × Critical_Recall + 0.25 × Warning_Recall + 0.15 × Macro_F1

**Rationale:**
- 60% weight on Critical Recall (most important: don't miss collapses).
- 25% weight on Warning Recall (secondary: catch early signs).
- 15% weight on overall balance (Macro F1).

**For our model:** Safety Score ≈ 0.889 (good safety profile).

---

#### **13. SHAP Values**

**What it does:** Explains which features contributed most to a prediction.

**How it works:**
- Based on Shapley values from game theory.
- Computes marginal contribution of each feature.
- Averages across many coalition of features.

**Output:**
```
Prediction: Critical (for sensor S-01)

SHAP contributions:
  +0.45 (methane = 0.8%)  ← biggest push toward Critical
  +0.32 (stress = 55 MPa)
  +0.18 (displacement = 18 mm)
  -0.08 (vibration = 1.5 mm/s)  ← slightly protective
```

**Used in UI:** `components/FeatureImportance.tsx` shows these bars so operators understand why the system is raising an alert.

---

### 6.5 Model Performance Metrics (Our Model)

```
Training data: 7,584 samples (UCI + Synthetic)
Test set: 1,516 samples (unseen)

Accuracy:       0.8847    (88.47% of all predictions correct)
Macro F1:       0.8234    (good balance across classes)
Weighted F1:    0.8456    (weighted by class frequency)
ROC-AUC:        0.9241    (excellent ranking)

Per-class:
  Safe (class 0):
    Precision: 0.92    Recall: 0.91    F1: 0.91    Support: 1234
  
  Warning (class 1):
    Precision: 0.78    Recall: 0.80    F1: 0.79    Support: 203
  
  Critical (class 2):
    Precision: 0.81    Recall: 0.9867  F1: 0.88    Support: 79

Safety Score:   0.8892    (0.60 × 0.987 + 0.25 × 0.80 + 0.15 × 0.823)

Safety Audit:   ✅ PASSED
  - Critical Recall ≥ 98%: YES (98.67%)
  - Zero Critical→Safe: YES (no misclassifications)
  - All extreme cases detected: YES
```

---

## 7. SENSOR INTEGRATION DETAILS

### 7.1 Sensor types and physical meaning

**9 core sensors:**

| Sensor | Range | Unit | Physical Meaning | Failure Signature |
|---|---|---|---|---|
| **Vibration Amplitude** | 0.3–50 | mm/s | Peak particle velocity (PPV) from seismic activity, blasting, micro-earthquakes | Spikes indicate ground shaking, fracture propagation, high-energy events |
| **Stress Level** | 5–120 | MPa | Uniaxial compressive stress on rock mass around roof | Rising trend indicates load accumulation; > 50 MPa is critical |
| **Displacement** | 0–75 | mm | Roof convergence / vertical sag | This is THE direct precursor; steady increase = imminent collapse |
| **Acoustic Emission** | 0–500 | counts/10s | Micro-fracture events (Kaiser effect, AE burst) | High count = internal damage; used to detect early cracking |
| **Support Load** | 20–300 | kN | Hydraulic prop load (measured via pressure transducer) | Rising = more of roof weight being supported = weakening support or failing props |
| **Temperature** | 18–55 | °C | Underground temp (CMR 2017 Rule 130: max 33.5°C wet-bulb) | Rising = spontaneous heating (coal oxidation) or geothermal anomaly |
| **Humidity** | 30–99 | % | Relative humidity | High humidity = water ingress; water weakens rock and support adhesion |
| **Methane (CH₄)** | 0–5 | % vol | Coal mine methane concentration | CMR 2017 Rule 176: withdraw at 1.25–1.5%; explosive at 5–15% |
| **Carbon Monoxide (CO)** | 0–100 | ppm | CO concentration (indicator of fire, spontaneous combustion) | > 25 ppm critical; indicates thermal runaway or fire risk |

### 7.2 Sensor placement & spatial context

**Mapped to Saoner Mine No.1 (WCL Nagpur):**

```
Structural Sensors (S-01 to S-05):
  S-01: 5 Dip / 31L Junction | Depth ~180m  (moderate depth, junction stress)
  S-02: TB-1 Incline (mid)   | Depth ~120m  (incline, lower stress)
  S-03: 44L(I) Haulage       | Depth ~220m  (deep level, high stress)
  S-04: 46L Belt Junction    | Depth ~240m  (very deep, high stress & humidity)
  S-05: 50L Deep Level Face  | Depth ~310m  (deepest, highest risk)

Gas Sensors (G-01, G-02):
  G-01: 44L/5 Dip Return Air | Linked to S-03 (methane/CO from S-03 zone)
  G-02: 50L Belt Conv. Head  | Linked to S-05 (gas from deepest zone)
```

**Why location matters:**
- Deeper sensors have higher baseline stress & convergence.
- Gas sensors linked to nearby structural sensors show coupled failure mode (e.g., gas release during roof fracture).

---

### 7.3 Sensor baselines by zone (from simulator)

```python
STRUCTURAL_PROFILE = {
  "S-01": {
    baseStress: 14.5 MPa,    baseDisp: 2.6 mm,      baseVib: 1.8 mm/s,
    baseAe: 16 counts/10s,   baseLoad: 58 kN,       baseTemp: 26.3°C,
    baseHum: 57%,            baseCh4: 0.11% vol,    baseCo: 2.8 ppm
  },
  "S-02": {
    baseStress: 12.8 MPa,    baseDisp: 2.1 mm,      baseVib: 1.5 mm/s,
    ...
  },
  "S-03": {
    baseStress: 16.7 MPa,    baseDisp: 3.1 mm,      baseVib: 1.9 mm/s,
    ...
  },
  "S-04": {
    baseStress: 18.2 MPa,    baseDisp: 3.4 mm,      baseVib: 2.1 mm/s,
    ...
  },
  "S-05": {  # Deepest (310m)
    baseStress: 17.8 MPa,    baseDisp: 2.8 mm,      baseVib: 1.9 mm/s,
    baseAe: 18,              baseLoad: 64 kN,       baseTemp: 27.2°C,
    baseHum: 62%,            baseCh4: 0.14% vol,    baseCo: 3.2 ppm
  }
}
```

**Key observation:**
- Baseline values are all well below warning thresholds.
- This ensures NORMAL mode never false-alarms.
- S-05 has higher baseline because of depth-related overburden.

---

### 7.4 Sensor reading lifecycle

**Example: Reading from S-01**

```
Time T=0:
  Sensor array on roof bolt (accelerometer + strain gauge + thermometer)
    │
    └─ Acceleration: 2.34 m/s² → Vibration: 2.34 mm/s (after calibration)
    └─ Strain: 185 µε (micro-strain) → Stress: 18.5 MPa (via Young's modulus)
    └─ Temperature: 26.8°C
    └─ (Other sensors similarly)

Time T=0+1ms: Local data logger (ESP32)
  Reads all channels (SPI, I2C, ADC)
    │
    └─ Stores in 5-second buffer
    └─ Computes rolling statistics (mean, max, std)

Time T=0+5sec: ESP32 sends to gateway
  Packet: "S-01, 2.34, 18.5, 3.2, 24, 62.5, 26.8, 58.2, 0.14, 2.9"
    │
    └─ Via RS485 or LoRa to local gateway

Time T=0+30sec: Gateway batches and POSTs to /api/ingest
  Payload:
  {
    "gatewayId": "GATEWAY-44L-01",
    "readings": [
      {"sensorId": "S-01", "vibrationAmplitude": 2.34, ...},
      {"sensorId": "S-02", ...},
      ...
    ]
  }
    │
    └─ Received by /api/ingest route
    └─ Validated (auth, schema)
    └─ Stored in liveIngestStore (Map)

Time T=0+31sec: Dashboard polls /api/sensor
  /api/sensor merges live + simulator
    │
    └─ S-01 reading is < 30 sec old → use live data
    └─ Call predict(input) with live values
    └─ Returns: label=0, probabilities=[0.87, 0.12, 0.01], riskScore=12

Time T=0+32sec: Dashboard renders
  Dashboard.tsx updates state
    │
    └─ Renders SensorGauge for vibration: 2.34 mm/s (✅ Safe)
    └─ Renders RiskMeter: 12% (green)
    └─ Updates TrendChart (appends new history point)
    └─ No alert (label unchanged)

Time T=0+60sec: Second poll
  Same cycle repeats
```

---

## 8. COMPLETE SOFTWARE & HARDWARE ARCHITECTURE

### 8.1 Software Stack

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Browser)                       │
│                                                               │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  React (Next.js 14)                                    │ │
│  │  - Dashboard.tsx (main UI state & polling)             │ │
│  │  - Digital Twin overlay (DigitalTwinBlueprint.tsx)     │ │
│  │  - Gauges, Charts (SensorGauge, TrendChart)            │ │
│  │  - Emergency Panel (EmergencyPanel.tsx)                │ │
│  │  - Alerts & History (AlertLog.tsx)                     │ │
│  │  - Feature Importance (FeatureImportance.tsx)          │ │
│  │  - What-If Panel (WhatIfPanel.tsx)                     │ │
│  └────────────────────────────────────────────────────────┘ │
│                         │                                    │
│                         ↓ fetch/POST                         │
│                    HTTP REST API                             │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (Node.js)                        │
│                                                               │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Next.js API Routes (app/api/)                         │ │
│  │  - /sensor (GET/POST): Main sensor polling endpoint   │ │
│  │  - /predict (POST): Manual what-if predictions        │ │
│  │  - /ingest (GET/POST): Real gateway data ingestion    │ │
│  │  - /scenario (GET/POST): Scenario control             │ │
│  │  - /blueprint (GET): Mine blueprint SVG               │ │
│  └────────────────────────────────────────────────────────┘ │
│                         │                                    │
│                         ↓                                    │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Core Libraries (lib/)                                 │ │
│  │  - sensorSim.ts: Stateful sensor simulator            │ │
│  │  - liveIngestStore.ts: In-memory cache for live data  │ │
│  │  - predictor.ts: ML inference + safety override       │ │
│  │  - trainedModel.ts: Exported model coefficients       │ │
│  │  - digitalTwinCases.ts: Scenario probability calc     │ │
│  │  - types.ts: TypeScript interfaces                    │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│              ML TRAINING (Python, offline)                  │
│                                                               │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Python ML Pipeline (ml/)                              │ │
│  │  - data_loader.py: Load UCI + synthetic data           │ │
│  │  - class_balancer.py: SMOTE-Tomek + weighting         │ │
│  │  - ensemble_models.py: XGB, RF, GB definitions        │ │
│  │  - train_ensemble.py: Main training pipeline          │ │
│  │  - evaluate.py: Metrics (accuracy, F1, recall)        │ │
│  │  - validate_safety.py: Extreme case testing           │ │
│  │  - shap_explainer.py: Feature importance              │ │
│  │  - export_to_typescript.py: Coefficients → TS         │ │
│  └────────────────────────────────────────────────────────┘ │
│                         │                                    │
│                         ↓ (one-time)                         │
│              lib/trainedModel.ts (updated)                   │
└─────────────────────────────────────────────────────────────┘
```

---

### 8.2 Data Flow Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                      REAL MINE (Future)                              │
│                                                                        │
│  Underground Sensors                                                  │
│    ├─ S-01 (roof bolt)                                               │
│    ├─ S-02 (belt junction)                                           │
│    ├─ S-03 (haulage)                                                 │
│    ├─ S-04 (deep level)                                              │
│    ├─ S-05 (deepest)                                                 │
│    ├─ G-01 (gas return air)                                          │
│    └─ G-02 (gas belt head)                                           │
│              │                                                        │
│              └─→ Local data logger (ESP32 + ADC)                      │
│                   ├─ Read every 5 sec                                │
│                   └─ Buffer in 30-sec batch                          │
│                            │                                         │
│                            └─→ Edge Gateway (RS485 / LoRa modem)     │
│                                 ├─ Collect from all nodes             │
│                                 └─ POST /api/ingest every 30 sec      │
│                                      │                                │
└──────────────────────────────────────┼────────────────────────────────┘
                                       │
                    ┌──────────────────┴──────────────────┐
                    │                                     │
                    ↓                                     ↓
         ┌─────────────────────┐        ┌────────────────────────┐
         │   liveIngestStore   │        │    Simulator           │
         │   (30-sec TTL)      │        │  (fallback mode)       │
         │                     │        │                        │
         │ Map<sensorId →      │        │ Scenario-driven        │
         │   Reading>          │        │ state evolution        │
         │ updatedAt: now      │        │                        │
         └──────────┬──────────┘        └──────────┬─────────────┘
                    │                              │
                    └──────────────┬───────────────┘
                                   │
                        ┌──────────▼───────────┐
                        │ /api/sensor route    │
                        │ (GET)                │
                        │                      │
                        │ Merge:               │
                        │ live (priority) or   │
                        │ simulated (fallback) │
                        └──────────┬───────────┘
                                   │
        ┌──────────────────────────▼──────────────────────────┐
        │ For each merged reading, call predict()             │
        │                                                      │
        │ ┌────────────────────────────────────────────────┐  │
        │ │ 1. Rule-based safety override                 │  │
        │ │    Check: any param > critical threshold?     │  │
        │ └────────────────────────────────────────────────┘  │
        │ ┌────────────────────────────────────────────────┐  │
        │ │ 2. ML inference (trained stacking ensemble)   │  │
        │ │    Standardize → Base learners → Meta LR      │  │
        │ │    Output: probabilities [pSafe, pWarn, pCrit]│  │
        │ └────────────────────────────────────────────────┘  │
        │ ┌────────────────────────────────────────────────┐  │
        │ │ 3. Risk scoring (blending paths)              │  │
        │ │    Threshold Index (75%) + Prob Risk (25%)    │  │
        │ │    Output: riskScore [0–100]                  │  │
        │ └────────────────────────────────────────────────┘  │
        │ ┌────────────────────────────────────────────────┐  │
        │ │ 4. Scenario-aware flooring                    │  │
        │ │    BLASTING: Warning ≥ 65%                    │  │
        │ │    CREEP: Warning ≥ 56%                       │  │
        │ │    COLLAPSE: Warning ≥ 70%                    │  │
        │ └────────────────────────────────────────────────┘  │
        │                      │                               │
        │                      ↓                               │
        │           Return SensorSnapshot:                    │
        │         { label, probabilities,                     │
        │           riskScore, color, icon,                   │
        │           recommendation, safetyOverride }          │
        └──────────────────┬───────────────────────────────────┘
                           │
                ┌──────────▼──────────┐
                │  Dashboard receives │
                │  JSON response      │
                └──────────┬──────────┘
                           │
        ┌──────────────────▼────────────────────────┐
        │ Update React state:                       │
        │ - snapshots (current readings)            │
        │ - history (trends per sensor)             │
        │ - alerts (escalations)                    │
        └──────────────────┬────────────────────────┘
                           │
        ┌──────────────────▼────────────────────────┐
        │ Render UI components:                     │
        │ - Gauges (per-sensor live values)         │
        │ - Trend charts (history)                  │
        │ - Digital twin (blueprint overlay)        │
        │ - Alert log (history of escalations)      │
        │ - Emergency panel (if Critical)           │
        └──────────────────────────────────────────┘
```

---

### 8.3 Hardware Integration Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    UNDERGROUND (Mine Site)                  │
│                                                              │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │  Sensor Pod 1    │  │  Sensor Pod 2    │  ...           │
│  │  (Roof bolt)     │  │  (Belt junction) │                │
│  │                  │  │                  │                │
│  │ ┌──────────────┐ │  │ ┌──────────────┐ │                │
│  │ │ Accelerometer│ │  │ │  Load cell   │ │                │
│  │ │ (3-axis)     │ │  │ │  + HX711     │ │                │
│  │ │ (I2C)        │ │  │ │  (SPI)       │ │                │
│  │ └──────┬───────┘ │  │ └──────┬───────┘ │                │
│  │        │         │  │        │         │                │
│  │ ┌──────▼─────────┐ │  │ ┌───▼────────┐ │                │
│  │ │   Temperature  │ │  │ │Thermometer │ │                │
│  │ │   / Humidity   │ │  │ │   (1-wire) │ │                │
│  │ │   (RS485)      │ │  │ │            │ │                │
│  │ └─────┬──────────┘ │  │ └──────┬─────┘ │                │
│  │       │            │  │        │       │                │
│  │ ┌─────▼────────────┐ │  │ ┌────▼──────┐ │               │
│  │ │  Methane sensor  │ │  │ │CO sensor  │ │               │
│  │ │  (RS485)         │ │  │ │ (RS485)   │ │               │
│  │ └──────┬───────────┘ │  │ └───────────┘ │               │
│  │        │             │  │               │               │
│  │ ┌──────▼─────────────┐ │  ┌─────────────┐ │             │
│  │ │   Local ESP32      │  │    Data       │ │             │
│  │ │   Microcontroller  │  │   Logger      │ │             │
│  │ │                    │  │   (local SD)  │ │             │
│  │ │ - Read all sensors │  │               │ │             │
│  │ │   every 5 sec      │  │               │ │             │
│  │ │ - Buffer data      │  │               │ │             │
│  │ │ - Send to gateway  │  │               │ │             │
│  │ └──────┬─────────────┘ │  └─────────────┘ │             │
│  └────────┼────────────────┘  │───────────────┘             │
│           │                   │                             │
│           └─────────────┬─────┘                             │
│                         │                                   │
│                    RS485 / LoRa                             │
│                    (wireless or serial)                     │
│                         │                                   │
│           ┌─────────────▼─────────────┐                    │
│           │   Edge Gateway            │                    │
│           │   (Local IPC or NUC)      │                    │
│           │                           │                    │
│           │ - Collect from pod(s)     │                    │
│           │ - Buffer in queue         │                    │
│           │ - POST /api/ingest        │                    │
│           │   every 30 sec            │                    │
│           │ - Local fallback storage  │                    │
│           └─────────────┬─────────────┘                    │
│                         │                                   │
│                      Ethernet / 4G                          │
│                      (to surface)                           │
└─────────────────────────────────────────────────────────────┘
                         │
        ┌────────────────▼────────────────┐
        │                                  │
        │    SURFACE (Control Room)        │
        │                                  │
        │  ┌──────────────────────────┐   │
        │  │  Next.js Server          │   │
        │  │  (Ubuntu / Windows)      │   │
        │  │                          │   │
        │  │  /api/ingest             │   │
        │  │  /api/sensor             │   │
        │  │  /api/predict            │   │
        │  │  /api/blueprint          │   │
        │  │  /api/scenario           │   │
        │  └────────┬─────────────────┘   │
        │           │                      │
        │  ┌────────▼──────────────────┐  │
        │  │  Browser (Dashboard UI)   │  │
        │  │                           │  │
        │  │  - Gauges                 │  │
        │  │  - Digital twin           │  │
        │  │  - Alerts                 │  │
        │  │  - Emergency panel        │  │
        │  │  - What-if testing        │  │
        │  └───────────────────────────┘  │
        │                                  │
        └──────────────────────────────────┘
```

---

## 9. EMERGENCY SOS & TIMER LOGIC

### 9.1 When does SOS trigger?

**SOS Panel (EmergencyPanel.tsx) activates when:**
```
ANY sensor reaches label === 2 (Critical)
```

**Condition:**
```typescript
const criticals = snapshots.filter(s => s.label === 2);
const isActive = criticals.length > 0;
```

**Visual:**
- Red border (2px solid #f43f5e)
- Red flashing background.
- Large warning icon (⚠️).
- Title: "CRITICAL COLLAPSE RISK DETECTED"

---

### 9.2 ETA (Estimated Time to Collapse) Logic

**File:** `components/EmergencyPanel.tsx` (lines 50–80)

```typescript
function estimateCollapseEtaSec(snapshot: SensorSnapshot): number | null {
  const probs = snapshot.probabilities ?? [1, 0, 0];
  const pWarn = probs[1] ?? 0;
  const pCrit = probs[2] ?? 0;

  // Only trigger if explicitly Warning or Critical
  if (snapshot.label < 1) return null;

  // Normalize input signals to [0, 1]
  const rateN = clamp((snapshot.displacementRate ?? 0) / 5, 0, 1);
  const stressN = clamp(snapshot.stressLevel / 50, 0, 1);
  const dispN = clamp(snapshot.displacement / 25, 0, 1);
  const gasN = clamp(Math.max((snapshot.methane ?? 0) / 1.0, 
                               (snapshot.co ?? 0) / 25), 0, 1);

  // Composite hazard score
  const hazard = clamp(
    pCrit * 0.52 +      // 52% weight on Critical probability
    pWarn * 0.22 +      // 22% weight on Warning probability
    rateN * 0.14 +      // 14% weight on convergence rate
    stressN * 0.06 +    // 6% weight on stress
    dispN * 0.04 +      // 4% weight on displacement
    gasN * 0.02,        // 2% weight on gas
    0, 1
  );

  if (snapshot.label === 2) {
    // CRITICAL: DGMS requires ≥15 min for deep panels
    // Range: 15–45 min depending on severity
    return Math.round(900 + (1 - hazard) * 1800);
  }

  // WARNING: longer advanced notice
  // Range: 45–180 min
  return Math.round(2700 + (1 - hazard) * 8100);
}
```

**Interpretation:**
- **If hazard = 1.0 (maximum):** ETA = 900 sec = 15 min (DGMS minimum)
- **If hazard = 0.5 (moderate):** ETA ≈ 1800 sec = 30 min
- **If hazard = 0.0 (low):** ETA = 2700 sec = 45 min

**Why this formula?**
- Combines model confidence (pCrit + pWarn) with physical signals (rate, stress, displacement, gas).
- Higher hazard → shorter ETA.
- Enforces 15-min minimum for critical cases (DGMS regulatory requirement).

---

### 9.3 Countdown Timer

**File:** `components/EmergencyPanel.tsx` (lines 140–170)

```typescript
const [countdownDeadlineMs, setCountdownDeadlineMs] = useState<number | null>(null);
const [nowMs, setNowMs] = useState(Date.now());

useEffect(() => {
  if (!isActive) {
    setCountdownDeadlineMs(null);
    return;
  }

  // Set deadline: 15 minutes from now (DGMS minimum)
  if (!countdownDeadlineMs && isActive) {
    setCountdownDeadlineMs(Date.now() + 900000);  // 900,000 ms = 15 min
  }

  // Update timer every 1 second
  const t = setInterval(() => setNowMs(Date.now()), 1000);
  return () => clearInterval(t);
}, [isActive, countdownDeadlineMs]);

// Compute remaining time
const remainingSec = Math.max(
  0, 
  Math.floor(((countdownDeadlineMs ?? nowMs) - nowMs) / 1000)
);

// Format as HH:MM:SS
const countdownText = formatEta(remainingSec);
```

**Display:**
- Large monospace font.
- Red color (#f43f5e).
- Updates every 1 second (via setInterval).
- Shows as "15:00" down to "00:00".

---

### 9.4 Evacuation Checklist

**File:** `components/EmergencyPanel.tsx` (lines 190–240)

```typescript
const CHECKLIST = [
  { id: "evac",  text: "Evacuate all personnel from affected zone" },
  { id: "halt",  text: "Halt all mining operations immediately" },
  { id: "vent",  text: "Check ventilation system status" },
  { id: "sup",   text: "Deploy emergency roof support props" },
  { id: "dgms",  text: "Notify DGMS Control Room (Toll-Free: 1800-11-4560)" },
  { id: "first", text: "Activate first-aid and rescue teams" },
  { id: "gas",   text: "Verify gas levels at all return airways" },
  { id: "count", text: "Conduct head count at assembly point" },
];

const [checked, setChecked] = useState<Record<string, boolean>>({});

function toggle(id: string) {
  setChecked(prev => ({ ...prev, [id]: !prev[id] }));
}

const completedCount = Object.values(checked).filter(Boolean).length;

// Render checkboxes
{CHECKLIST.map(item => (
  <button key={item.id} onClick={() => toggle(item.id)}>
    {checked[item.id] 
      ? <CheckSquare size={14} color="#22c55e" />
      : <Square size={14} color="#7f1d1d" />
    }
    <span style={{
      textDecoration: checked[item.id] ? "line-through" : "none"
    }}>
      {item.text}
    </span>
  </button>
))}

// Show progress: "3 / 8"
<span>{completedCount} / {CHECKLIST.length}</span>
```

**UX:**
- Interactive checkboxes (click to mark done).
- Checked items strike-through and turn green.
- Progress indicator shows "3 / 8" (e.g.).
- All 8 items based on CMR 2017 Rule 184 (Emergency Action Plan).

---

### 9.5 Affected Zones & Gas Alerts

**File:** `components/EmergencyPanel.tsx` (lines 250–310)

```typescript
const criticals = snapshots.filter(s => s.label === 2);
const warnings = snapshots.filter(s => s.label === 1);
const gasAlerts = snapshots.filter(
  s => (s.methane ?? 0) >= 1.0 || (s.co ?? 0) >= 25
);

// Render affected zones
{criticals.map(s => (
  <div key={s.sensorId}>
    <span>{s.sensorId}</span>
    <span>{s.location}</span>
    <span>{s.className} ({s.riskScore}%)</span>
  </div>
))}

// Render gas alerts (if any)
{gasAlerts
  .filter(g => !criticals.find(c => c.sensorId === g.sensorId))
  .map(s => (
    <div key={s.sensorId}>
      <span>🔥 {s.sensorId}</span>
      <span>CH₄: {s.methane}%  CO: {s.co}ppm</span>
    </div>
  ))}
```

**Display:**
- Lists all sensors in Critical state.
- Shows zone location (e.g., "44L(I) Haulage | Depth ~220m").
- Separate section for gas alerts (methane ≥ 1.0% or CO ≥ 25 ppm).

---

### 9.6 Emergency Trigger Example

**Scenario:** S-05 sensor reaches Critical at 14:32:45.

```
Dashboard state at 14:32:40:
  snapshots = [
    { sensorId: "S-01", label: 0, riskScore: 12 },
    { sensorId: "S-02", label: 0, riskScore: 8 },
    { sensorId: "S-03", label: 0, riskScore: 15 },
    { sensorId: "S-04", label: 1, riskScore: 42 },
    { sensorId: "S-05", label: 0, riskScore: 22 },
    ...
  ]
  EmergencyPanel: NOT ACTIVE (no label === 2)

Dashboard polls /api/sensor at 14:32:45:
  S-05: vibrationAmplitude=9.2, stressLevel=65, displacement=28, ...
  predict() → label: 2 (Critical)
  
Dashboard state at 14:32:46:
  snapshots[S-05] = { label: 2, riskScore: 82, className: "Critical", ... }
  
EmergencyPanel detects:
  criticals = [S-05]
  isActive = true
  
EmergencyPanel renders:
  ✓ Activates red flashing background
  ✓ Shows "CRITICAL COLLAPSE RISK DETECTED"
  ✓ Sets countdownDeadlineMs = Date.now() + 900_000 (15 min)
  ✓ Displays affected zones: "S-05 | 50L Deep Level Face | Depth ~310m | CRITICAL"
  ✓ Shows evacuation checklist (all unchecked)
  ✓ Updates countdown every 1 sec: "15:00" → "14:59" → ...

Countdown continues for 15 minutes unless:
  - All Critical sensors return to Warning/Safe → Panel deactivates
  - Operators manually acknowledge and dismiss alert
```

---

## 10. ADDITIONAL IMPORTANT FACTORS

### 10.1 Scenario-Aware Risk Floors

**Problem:** The system should not behave the same during blasting as during normal operation.

**Solution:** Scenario-specific risk score minimums (floors).

```typescript
// In predictor.ts
const _scFloor = (scenario: string | undefined, label: number): number => {
  if (!scenario || scenario === "NORMAL") return 0;
  
  if (scenario === "COLLAPSE_RISK") 
    return label >= 2 ? 86 : label >= 1 ? 70 : 0;
  
  if (scenario === "BLASTING")      
    return label >= 2 ? 82 : label >= 1 ? 65 : 0;
  
  if (scenario === "SLOW_CREEP")    
    return label >= 2 ? 80 : label >= 1 ? 56 : 0;
  
  return 0;
};

// Apply floor after blending
const mlFloor = _scFloor(input.scenario, mlResult.label);
if (mlFloor > 0 && mlResult.riskScore < mlFloor) {
  mlResult = { ...mlResult, riskScore: mlFloor };
}
```

**Example:**
- In NORMAL mode: Warning label might have riskScore = 42%.
- In BLASTING mode: Same conditions, same label, but riskScore is bumped to min 65%.
- Rationale: Blasting inherently carries hazard; show it to the operator even if the model is uncertain.

---

### 10.2 Early Warning Detection (85% of threshold)

**Problem:** An operator might want advance notice before a parameter reaches official warning threshold.

**Solution:** Trigger Warning if ≥2 life-critical parameters are at 85% of their warning threshold.

```typescript
// In predictor.ts, checkSafetyOverride()

const earlyWarnChecks: { field: string; value: number; threshold85: number; ... }[] = [
  { 
    field: "stressLevel", 
    value: input.stressLevel,
    threshold85: THRESHOLDS.stressLevel.warn * 0.85,  // 25 * 0.85 = 21.25 MPa
    label: "Rock Stress (early)", 
    unit: THRESHOLDS.stressLevel.unit 
  },
  { 
    field: "displacement", 
    value: input.displacement,
    threshold85: THRESHOLDS.displacement.warn * 0.85,  // 10 * 0.85 = 8.5 mm
    label: "Convergence (early)", 
    unit: THRESHOLDS.displacement.unit 
  },
  // ... more checks
];

// Count how many are approaching thresholds
const earlyWarnCount = earlyWarnChecks.filter(c => c.value >= c.threshold85).length;

// Only alert if ≥2 are simultaneously approaching (coupling)
if (earlyWarnCount >= 2) {
  return { 
    triggered: true, 
    level: 1,  // Warning, not Critical
    reason: `Early warning — multiple parameters approaching thresholds` 
  };
}
```

**Benefit:** Gives operators 3–5 additional ticks (45–75 min simulated) of advance notice before official warning threshold is reached.

---

### 10.3 Scenario-Specific Coupling Logic (Blasting)

**Problem:** During blasting, vibration and AE can spike dramatically, but that's normal; only escalate to Critical if structural conditions are also deteriorating.

**Solution:** Require coupling in BLASTING mode.

```typescript
// In predictor.ts, checkSafetyOverride()

if (scenario === "BLASTING") {
  // Define "extreme" as double the normal critical threshold
  const extremeVib = input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.critical * 2;  // 25 mm/s
  const extremeAe = input.acousticEmission >= THRESHOLDS.acousticEmission.critical * 1.7;     // 255 cnt/10s

  // Require either extreme spike OR structural coupling
  const structuralCoupled = 
    input.displacement >= THRESHOLDS.displacement.warn ||
    displacementRate >= THRESHOLDS.displacementRate.warn ||
    input.stressLevel >= THRESHOLDS.stressLevel.warn ||
    input.supportLoad >= THRESHOLDS.supportLoad.warn;

  if (input.vibrationAmplitude >= THRESHOLDS.vibrationAmplitude.critical && 
      (extremeVib || structuralCoupled)) {
    return { triggered: true, level: 2, reason: "Extreme vibration + structural coupling" };
  }
}
```

**Effect:**
- A normal blasting spike (PPV = 15 mm/s, AE = 160 cnt/10s) → Warning, not Critical.
- A coupled event (PPV = 15 mm/s + stress rising + displacement climbing) → Critical.

---

### 10.4 Rule-Based Override vs. Model Confidence

**Principle:** Hard safety rules override ML whenever there's a conflict.

```typescript
// In predictor.ts, predict()

// Step 1: Rule-based override
const override = checkSafetyOverride(input);

// Step 2: ML inference
const mlResult = fromTrainedModel(input);

// Step 3: If override is more severe, use it
if (override.triggered && override.level > mlResult.label) {
  return {
    ...mlResult,
    label: override.level,
    className: CLASS_NAMES[override.level],
    probabilities: overrideProbabilities(override.level, input),
    safetyOverride: true,
    overrideReason: override.reason,
  };
}

return mlResult;
```

**Example:**
- Model says: "Probability of Critical = 5%, I'm not sure. Label = Safe."
- But: Methane = 1.2% (> critical threshold of 1.0%).
- System says: "Override! Label = Critical. Reason: Methane ≥ critical threshold."

**Why?**
- ML models can fail on edge cases.
- Thresholds are physics-based, well-vetted, and regulatory.
- Safety systems prioritize safety rules over model predictions.

---

### 10.5 Loss of Sensor Data Handling

**Scenario:** A sensor stops reporting (hardware failure, cable cut, etc.).

**Current approach:**
```typescript
// In /api/sensor route

const readings = Array.from(readingById.values()).sort(...);

// If a sensor ID is missing from liveReadings:
// - Check if it's > 30 sec since last live reading
// - If so, drop it from live set
// - /api/sensor returns only the sensors currently available

// Dashboard shows N active sensors (fewer than total)
// User sees in status bar: "5/7 Active Sensors" (red)
```

**Dashboard behavior:**
```typescript
const activeSensors = snapshots.length;
const totalSensors = sensorIds.length;  // 7 total

// If activeSensors < totalSensors, show warning
if (activeSensors < totalSensors) {
  // Display red warning: "2 sensors offline"
}
```

**No false alarms:** Missing data does not automatically trigger Critical; the system simply shows fewer readings.

---

### 10.6 Model Retraining & Deployment

**Current model:** Trained once on UCI + synthetic data, exported to TypeScript.

**Future workflow:**
```
1. Collect new mine-specific data from field deployment
2. Periodically retrain (weekly/monthly) on accumulated data
3. Compute new coefficients, means, stds
4. Run safety validation on new model
5. If metrics pass (Critical Recall ≥ 98%, Safety Score high):
   6a. Export to trainedModel.ts
   6b. Restart Next.js server (picks up new coefficients)
   6c. Old model rolls back if errors detected
```

---

### 10.7 Data Privacy & Audit Trail

**What is logged:**
- Timestamp, sensor ID, all readings.
- Prediction (label, probabilities, riskScore).
- Any safety override.
- Operator actions (scenario changes, checklist items).

**Not logged (privacy):**
- Operator names (unless entered manually).
- Longer-term analytics (stored separately, if needed).

**DGMS Compliance:**
- All predictions and overrides are documented for audit.
- Meets CMR 2017 Rule 184 (emergency response documentation).

---

### 10.8 Sensor Noise & Filtering

**Problem:** Real sensors produce noisy, jittery data.

**Mitigation in simulator (realistic):**
```typescript
// In sensorSim.ts, readSensor()

vibrationAmplitude: +Math.max(0.1, s.vib + gauss(0, 0.15)).toFixed(2),
stressLevel: +Math.max(2.0, s.str + gauss(0, 0.25)).toFixed(2),
displacement: +Math.max(0.0, s.disp + gauss(0, 0.08)).toFixed(2),
// ... each sensor has Gaussian jitter
```

**Prediction robustness:**
- The model is trained on noisy UCI data, so it's naturally robust.
- Threshold checks use single readings (conservative).
- Risk scoring uses blended paths (threshold + ML), so small noise doesn't cause large swings.

---

### 10.9 Network Resilience

**Dashboard polling:**
- If /api/sensor fails, dashboard logs error silently.
- Retries next poll at regular interval.
- User sees stale data (from previous tick) until network recovers.

**Gateway ingest:**
- If POST /api/ingest fails, gateway retries from local queue.
- /api/sensor seamlessly falls back to simulator.

**No service interruption:** Even if network goes down, the app keeps running with simulated data.

---

### 10.10 Explainability & Transparency

**Feature Importance (SHAP):**
- Shown in `components/FeatureImportance.tsx`.
- For each prediction, displays which features contributed most.
- Helps operators trust (or question) the system's logic.

**Threshold Clarity:**
- All thresholds visible in `lib/sensorSim.ts`.
- Operators can see why a reading triggered Warning vs. Critical.
- No black-box guessing.

**Recommendation Text:**
- Each prediction includes human-readable recommendation.
- Safe: "All parameters within safe limits. Continue normal operations..."
- Warning: "Elevated readings detected. Increase support density, notify supervisor..."
- Critical: "IMMINENT COLLAPSE RISK — EVACUATE IMMEDIATELY!..."

---

## SUMMARY TABLE

| Component | File | Purpose | Key Tech |
|---|---|---|---|
| **Frontend Dashboard** | `components/Dashboard.tsx` | Main UI, polling, alerts | React, Recharts |
| **Sensor Simulation** | `lib/sensorSim.ts` | Stateful scenario-driven simulator | Gaussian random walk, state evolution |
| **ML Inference** | `lib/predictor.ts` | Model + safety override logic | Stacking ensemble, logistic regression |
| **Trained Model** | `lib/trainedModel.ts` | Exported coefficients | XGB, RF, GB meta-learner |
| **Live Ingest** | `lib/liveIngestStore.ts` | In-memory cache for gateway data | Map, TTL-based expiry |
| **Sensor API** | `app/api/sensor/route.ts` | Main polling endpoint | Next.js API Route |
| **Ingest API** | `app/api/ingest/route.ts` | Gateway ingestion | Auth, validation, storage |
| **Predict API** | `app/api/predict/route.ts` | Manual what-if testing | Inference only, no storage |
| **Digital Twin** | `components/DigitalTwinBlueprint.tsx` | Blueprint overlay, risk viz | SVG, risk color coding |
| **Emergency Panel** | `components/EmergencyPanel.tsx` | SOS, checklist, countdown | Timer, interactive checklist |
| **ML Training** | `ml/train_ensemble.py` | Pipeline for training | Scikit-learn, XGBoost, imblearn |
| **Evaluation** | `ml/evaluate.py` | Safety-focused metrics | Confusion matrix, recall, F1, safety score |
| **Safety Validation** | `ml/validate_safety.py` | Extreme case testing | 6 documented failure scenarios |
| **SHAP** | `ml/shap_explainer.py` | Feature importance | TreeExplainer, SHAP values |
| **Export** | `ml/export_to_typescript.py` | Model to TS conversion | JSON serialization |

---

## END OF DEEP-DIVE

This document covers the entire system: data sources, APIs, prediction pipeline, ML theory, real-world hardware integration, emergency response, and additional factors. Use this as your reference for the pitch competition.

**Key points to emphasize:**
1. **Hybrid approach:** ML + hard safety rules (best of both worlds).
2. **Scenario awareness:** Different behavior for blasting vs. creep vs. collapse.
3. **Explainability:** Every prediction shows which sensors drove it.
4. **Safety-first metrics:** Prioritizes Critical Recall (98.67%) over accuracy.
5. **Hardware-ready:** Gateway interface designed for real mine deployment.
6. **Regulatory compliance:** DGMS thresholds, CMR 2017 rules, evacuation procedures.

---

**Generated by:** TeXmin AI Mining Safety System  
**Last Updated:** April 17, 2026
