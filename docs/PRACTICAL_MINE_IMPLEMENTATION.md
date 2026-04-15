# Practical Mine Deployment Blueprint (2026)

This document translates the current demo into a practical mine-ready system.

## 1) Sensor stack and market pricing

Prices below are from publicly listed product pages (no RFQ-only estimates). For industrial deployments in India, treat these as baseline BOM references and convert USD to INR at procurement time.

### A. Core geomechanics and roof-failure indicators

| Purpose | Suggested sensor type | Example public listing | Listed price |
|---|---|---|---|
| Vibration / micro-seismic proxy | 3-axis accelerometer module | Adafruit ADXL343 (Product 4097) | USD 5.95 |
| Vibration threshold switch (budget) | SW-420 vibration sensor | Seeed Grove Vibration Sensor | USD 1.90 |
| Load / support pressure proxy | Strain gauge load cell + HX711 ADC | Adafruit Load Cell 1Kg + HX711 | USD 3.95 + USD 9.95 |
| Temperature & humidity | Industrial RS485 T/H sensor | Seeed Industrial MODBUS RS485 T/H | USD 45.00 |
| Gas safety (H2S) | Industrial RS485 H2S | Seeed RS485 H2S Sensor | USD 149.00 |
| Gas safety (NH3 as additional hazardous gas) | Industrial RS485 NH3 | Seeed RS485 NH3 Sensor | USD 169.00 |

### B. Connectivity and edge

| Purpose | Example public listing | Listed price |
|---|---|---|
| Indoor LoRaWAN gateway | SenseCAP M2 LoRaWAN Gateway | USD 99.00 |
| Outdoor IP66 gateway | SenseCAP Outdoor Gateway | USD 399.00 |
| Battery LoRa node (industrial class) | SenseCAP S2101 (T/H) | USD 59.00 |
| Air quality triplet node | SenseCAP S2103 (CO2/T/H) | USD 129.00 |

### Source links used for the above pricing

- https://www.adafruit.com/product/4097
- https://www.adafruit.com/product/4540
- https://www.adafruit.com/product/5974
- https://www.seeedstudio.com/Grove-Vibration-Sensor-SW-420.html
- https://www.seeedstudio.com/RS485-Temperature-and-Humidity-Sensor-Connector-p-5236.html
- https://www.seeedstudio.com/RS485-H2S-Sensor-Connector-p-5114.html
- https://www.seeedstudio.com/RS485-NH3-Sensor-Connector-p-5113.html
- https://www.seeedstudio.com/SenseCAP-Multi-Platform-LoRaWAN-Indoor-Gateway-SX1302-EU868-p-5471.html
- https://www.seeedstudio.com/LoRaWAN-Gateway-EU868-p-4305.html
- https://www.seeedstudio.com/SenseCAP-S2101-LoRaWAN-Air-Temperature-and-Humidity-Sensor-p-5354.html
- https://www.seeedstudio.com/SenseCAP-S2103-LoRaWAN-CO2-Temperature-and-Humidity-Sensor-p-5356.html

## 2) Verified data sources and AI training

### Authentic pre-recorded data sources

1. UCI Seismic Bumps dataset (official UCI repository, DOI attached)
- URL: https://archive.ics.uci.edu/dataset/266/seismic-bumps
- DOI: 10.24432/C5W902
- License: CC BY 4.0
- Why it is relevant: predicts hazardous seismic bump in the next shift using mine seismic history.

2. MSHA official datasets (U.S. Department of Labor)
- Portal: https://arlweb.msha.gov/OpenGovernmentData/OGIMSHA.asp
- Includes: accidents, injuries, dust, inspections, violations, mines metadata, and orders.
- Why it is relevant: regulatory-grade incident records and mine operational context.

### What has been added in this codebase

- `ml/train_failure_model.py`
  - Pulls UCI seismic-bumps directly from source.
  - Builds engineered features for 3-class risk (Safe/Warning/Critical).
  - Trains a multinomial logistic model.
  - Exports deployable parameters to `lib/trainedModel.generated.ts`.

- `lib/predictor.ts`
  - Uses generated trained parameters when available.
  - Falls back to heuristic scoring when model parameters are not generated yet.

### Runbook

1. Install Python deps: `pip install -r ml/requirements.txt`
2. Train and export model: `python ml/train_failure_model.py`
3. Activate model by re-exporting generated file in `lib/trainedModel.ts`.
4. Restart Next.js server.

## 3) UI/UX improvements delivered

Already implemented in this iteration:

- New visual system with high-tech atmospheric background and grid overlay.
- Upgraded typography stack (`Space Grotesk` + `JetBrains Mono`).
- More coherent industrial color language (cyan/teal + amber + red), reduced generic purple look.
- Updated key accents across dashboard, what-if action controls, and feature-weight panel.

Further competition-ready UX suggestions:

- Add role-based views: Shift Supervisor, Safety Officer, Control Room.
- Add incident replay timeline (scrub through historical sensor windows).
- Add confidence interval and model drift indicator near risk score.
- Add manual acknowledgement workflow for critical alerts with audit trail.

## 4) Real-world scalable architecture to win competitions

## A. Field integration pattern

- Sensor nodes (RS485/4-20mA/LoRa) -> Edge Gateway (on-site Linux IPC)
- Edge Gateway -> this app via `POST /api/ingest` with `x-api-key`
- App reads live cache first, simulation fallback only if no fresh field data

This is now partially implemented with:
- `app/api/ingest/route.ts`
- `lib/liveIngestStore.ts`
- `app/api/sensor/route.ts` source auto-switch logic

## B. Scale and reliability plan

1. Replace in-memory cache with a durable stream:
- MQTT broker or Azure IoT Hub
- Then write to time-series DB (TimescaleDB/InfluxDB/Azure Data Explorer)

2. Serving architecture:
- Keep Next.js UI for visualization
- Move model inference to a dedicated inference service with versioning
- Use canary deployment for model rollouts

3. MLOps:
- Daily/weekly retraining from latest mine data
- Monitor precision/recall for Critical class
- Trigger rollback if false negatives exceed threshold

4. Safety governance:
- Rule-based safety override (hard thresholds) must supersede model output
- Keep human-in-loop acknowledgement for evacuation-level alerts
- Log all predictions, sensor packets, and user actions for audits

5. Competition differentiation:
- Add explainability card per alert (top contributing features)
- Add cost-of-failure estimator (production loss avoided by early warning)
- Add deployment scorecard: latency, packet loss, uptime, model drift
