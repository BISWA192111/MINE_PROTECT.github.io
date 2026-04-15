"""
Central Configuration for Mine Roof AI — ML Pipeline
=====================================================
All thresholds, feature definitions, and hyperparameters in one place.

Research sources:
  - DGMS (Tech)(S&T) Circular No. 7 of 1997 — vibration limits
  - CMR 2017 Rule 130 — temperature limits (33.5°C wet-bulb)
  - CMR 2017 Rule 176 — methane limits (withdraw at 1.25-1.5%)
  - Coal Mines Regulations 2017, Regulations 99-104 — support rules
  - IS 15559:2005 / IS 6922 — blasting vibration
  - CMRI Strata Monitoring Guidelines — convergence, AE
  - DGMS SANKET Reports — incident statistics

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

# ── Feature definitions ─────────────────────────────────────────────────────
FEATURE_ORDER: List[str] = [
    "vibrationAmplitude",   # mm/s  (Peak Particle Velocity)
    "stressLevel",          # MPa   (Uniaxial compressive stress)
    "displacement",         # mm    (Roof convergence / sag)
    "acousticEmission",     # counts/10s (AE event count)
    "supportLoad",          # kN    (Hydraulic prop load)
    "temperature",          # °C    (CMR 2017 Rule 130)
    "humidity",             # %     (Water ingress indicator)
    "methane",              # % vol (CH₄ — CMR 2017 Rule 176)
    "co",                   # ppm   (Carbon Monoxide)
]

CLASS_NAMES = ["Safe", "Warning", "Critical"]
N_CLASSES = 3

# ── Research-verified safety thresholds ──────────────────────────────────────
@dataclass
class Threshold:
    warn: float
    critical: float
    unit: str
    max_possible: float
    source: str

THRESHOLDS: Dict[str, Threshold] = {
    "vibrationAmplitude": Threshold(
        warn=5.0, critical=12.5, unit="mm/s", max_possible=50.0,
        source="DGMS Circular 7/1997: structures <8Hz PPV limit 5mm/s; "
               "industrial >25Hz: 25mm/s; 12.5 is mid-range critical"
    ),
    "stressLevel": Threshold(
        warn=25.0, critical=50.0, unit="MPa", max_possible=120.0,
        source="Indian coal measure rocks: Sandstone UCS 40-80MPa, "
               "Shale 15-40MPa. 50% UCS = yield onset"
    ),
    "displacement": Threshold(
        warn=10.0, critical=25.0, unit="mm", max_possible=75.0,
        source="CMRI tell-tale guidelines: >25mm = immediate withdrawal; "
               ">10mm = inspection required"
    ),
    "acousticEmission": Threshold(
        warn=50, critical=150, unit="cnt/10s", max_possible=500,
        source="Kaiser effect literature: AE rate acceleration = "
               "micro-fracture coalescence. Quiet→burst = imminent failure"
    ),
    "supportLoad": Threshold(
        warn=100.0, critical=180.0, unit="kN", max_possible=300.0,
        source="Hydraulic prop capacity 200-1400kN typ.; "
               ">90% yield capacity = danger; 180kN for typical 200kN prop"
    ),
    "temperature": Threshold(
        warn=30.0, critical=33.5, unit="°C", max_possible=55.0,
        source="CMR 2017 Rule 130: max 33.5°C wet-bulb for underground work; "
               "previously coded as 37°C which was INCORRECT"
    ),
    "humidity": Threshold(
        warn=75.0, critical=85.0, unit="%", max_possible=100.0,
        source="Water ingress indicator; >85% suggests active water seepage "
               "weakening strata. CMRI guidelines"
    ),
    "methane": Threshold(
        warn=0.5, critical=1.0, unit="% vol", max_possible=5.0,
        source="CMR 2017 Rule 176: withdraw at 1.25-1.5% depending on "
               "gassiness degree. LEL=5%. We use 1.0% as critical (conservative)"
    ),
    "co": Threshold(
        warn=10.0, critical=25.0, unit="ppm", max_possible=100.0,
        source="DGMS PEL: 50ppm/8hr. >25ppm indicates spontaneous heating. "
               ">10ppm above baseline = early warning"
    ),
}

# Convergence rate (derived parameter, not a raw sensor)
CONVERGENCE_RATE_THRESHOLD = Threshold(
    warn=2.0, critical=5.0, unit="mm/hr", max_possible=20.0,
    source="Site-specific; exponential acceleration = imminent failure. "
           "Rate >5mm/hr with acceleration is highest-priority alarm"
)

# ── Normal operating ranges per sensor (for synthetic data generation) ───────
# These define the "safe baseline" for each parameter in Indian coal mines
@dataclass
class NormalRange:
    mean: float
    std: float
    lo: float
    hi: float

NORMAL_RANGES: Dict[str, NormalRange] = {
    "vibrationAmplitude": NormalRange(mean=2.0,  std=0.8,  lo=0.3,  hi=4.5),
    "stressLevel":        NormalRange(mean=15.0, std=4.0,  lo=8.0,  hi=22.0),
    "displacement":       NormalRange(mean=3.0,  std=1.0,  lo=0.5,  hi=6.0),
    "acousticEmission":   NormalRange(mean=18.0, std=8.0,  lo=5.0,  hi=40.0),
    "supportLoad":        NormalRange(mean=55.0, std=12.0, lo=25.0, hi=80.0),
    "temperature":        NormalRange(mean=27.0, std=2.0,  lo=22.0, hi=31.0),
    "humidity":           NormalRange(mean=58.0, std=6.0,  lo=40.0, hi=70.0),
    "methane":            NormalRange(mean=0.12, std=0.04, lo=0.02, hi=0.3),
    "co":                 NormalRange(mean=3.0,  std=1.0,  lo=0.5,  hi=6.0),
}

# ── Training hyperparameters ─────────────────────────────────────────────────
@dataclass
class TrainingConfig:
    seed: int = 42
    test_size: float = 0.2
    cv_folds: int = 5
    smote_k_neighbors: int = 5
    # XGBoost
    xgb_n_estimators: int = 300
    xgb_max_depth: int = 6
    xgb_learning_rate: float = 0.05
    xgb_min_child_weight: int = 3
    xgb_subsample: float = 0.8
    xgb_colsample_bytree: float = 0.8
    # Random Forest
    rf_n_estimators: int = 500
    rf_max_depth: int = 12
    rf_min_samples_leaf: int = 5
    # Gradient Boosting
    gbm_n_estimators: int = 300
    gbm_max_depth: int = 5
    gbm_learning_rate: float = 0.05
    gbm_subsample: float = 0.8
    # Meta-learner
    meta_max_iter: int = 3000
    meta_C: float = 1.0
    # Safety
    critical_recall_target: float = 0.98  # must catch ≥98% of Critical events
    false_negative_tolerance: float = 0.0  # NO missed Criticals allowed

TRAIN_CFG = TrainingConfig()

# ── UCI Seismic Bumps → Mine Sensor Feature Mapping ──────────────────────────
# Maps UCI dataset columns to our mine sensor parameters
# Reference: UCI ML Repository, Dataset ID 266, DOI: 10.24432/C5W902
UCI_FEATURE_MAP = {
    "vibrationAmplitude": ("gpuls",     "identity"),     # pulse count → vibration
    "stressLevel":        ("genergy",   "log1p"),        # geophone energy → stress
    "displacement":       ("gdenergy",  "abs_log1p"),    # geophone energy deviation → convergence
    "acousticEmission":   ("gdpuls",    "abs"),          # pulse deviation → AE count
    "supportLoad":        ("energy",    "log1p"),        # seismic energy → support load
    "temperature":        ("nbumps",    "bump_count"),   # bump count → temp proxy
    "humidity":           ("maxenergy", "log1p"),         # max energy → humidity proxy
}

# ── Indian Coal Mine Incident Statistics (DGMS SANKET Reports) ───────────────
# Used to calibrate synthetic data class proportions
INDIA_MINE_STATS = {
    "annual_fatalities_avg": 43,        # 2020-2023 average
    "roof_fall_fraction": 0.40,         # ~40% of fatalities from roof/side falls
    "annual_roof_fall_deaths": 17,      # ~17 deaths/year from roof falls
    "total_underground_mines": 248,     # approximate operating UG coal mines
    "incident_rate_per_mine_year": 0.07, # ~7% chance of fatal incident per mine per year
    "warning_events_ratio": 3.5,        # ~3.5 warning events per actual incident
}
