"""
Synthetic Mine Sensor Data Generator for ML Training
=====================================================
Generates realistic training data based on actual coal mine geomechanics
and rock type properties from Indian coal fields (WCL, ECL, MCL, SCCL).

Rock type properties sourced from:
  - CMRI Rock Mass Classification (RMR) tables
  - IS 13946:1994 (Rock mechanics)
  - Published coal measure rock UCS data from Indian mines
  - DGMS annual reports on strata failures

Author: TeXmin
"""

from __future__ import annotations
import numpy as np
import pandas as pd
from dataclasses import dataclass
from typing import List, Tuple

SEED = 42
np.random.seed(SEED)

# ── Rock Type Properties (Indian Coal Measures) ──────────────────────────────
# Based on CMRI published data for Gondwana coal measures
@dataclass
class RockType:
    name: str
    ucs_mpa: Tuple[float, float]         # Uniaxial Compressive Strength range
    tensile_mpa: Tuple[float, float]      # Tensile strength range
    density_kg_m3: Tuple[float, float]    # Bulk density
    rqd_pct: Tuple[float, float]          # Rock Quality Designation
    joint_spacing_m: Tuple[float, float]  # Joint spacing
    depth_range_m: Tuple[float, float]    # Typical depth in Indian mines
    failure_displacement_mm: float         # Critical convergence for this rock
    failure_stress_ratio: float            # Stress/UCS ratio triggering failure

ROCK_TYPES = [
    RockType("Sandstone (Barakar)", (30, 80), (3, 8), (2200, 2500), (50, 90), (0.2, 1.0), (100, 400), 25, 0.7),
    RockType("Shale (Raniganj)", (10, 35), (1, 4), (2100, 2400), (20, 60), (0.05, 0.3), (80, 350), 15, 0.5),
    RockType("Coal (Jharia)", (8, 25), (0.5, 3), (1200, 1600), (15, 45), (0.02, 0.15), (50, 300), 10, 0.4),
    RockType("Siltstone", (20, 55), (2, 5), (2300, 2600), (40, 75), (0.1, 0.5), (150, 500), 20, 0.6),
    RockType("Carbonaceous Shale", (5, 20), (0.3, 2), (1800, 2200), (10, 40), (0.02, 0.1), (60, 250), 8, 0.35),
    RockType("Limestone (Shahabad)", (40, 100), (4, 10), (2400, 2700), (60, 95), (0.3, 1.5), (200, 600), 30, 0.75),
]

# ── Scenario Definitions ─────────────────────────────────────────────────────
SCENARIOS = {
    "normal":        {"weight": 0.50, "label": 0},
    "elevated":      {"weight": 0.15, "label": 0},  # high-normal, not yet warning
    "pre_warning":   {"weight": 0.10, "label": 1},  # early warning
    "warning":       {"weight": 0.08, "label": 1},
    "post_blast":    {"weight": 0.05, "label": 1},   # transient post-blasting
    "creep":         {"weight": 0.04, "label": 1},   # slow creep deformation
    "pre_collapse":  {"weight": 0.04, "label": 2},   # imminent
    "collapse":      {"weight": 0.02, "label": 2},   # active failure
    "gas_ingress":   {"weight": 0.02, "label": 2},   # gas accumulation critical
}

def generate_sample(scenario: str, rock: RockType, depth_m: float) -> dict:
    """Generate one sensor reading for a given scenario and rock type."""

    ucs = np.random.uniform(*rock.ucs_mpa)
    overburden_stress = depth_m * np.random.uniform(*rock.density_kg_m3) * 9.81 / 1e6  # MPa

    if scenario == "normal":
        vib   = np.random.lognormal(0.5, 0.4)   # ~1-3 mm/s
        stress = overburden_stress * np.random.uniform(0.15, 0.35)
        disp  = np.random.exponential(1.5) + 0.5
        ae    = np.random.poisson(12) + 3
        load  = np.random.uniform(30, 70)
        temp  = np.random.normal(27, 2)
        hum   = np.random.normal(55, 8)
        ch4   = np.random.lognormal(-3.5, 0.5)  # ~0.03-0.15%
        co    = np.random.lognormal(0.7, 0.4)    # ~1-4 ppm

    elif scenario == "elevated":
        vib   = np.random.lognormal(1.0, 0.3)    # ~2-5 mm/s
        stress = overburden_stress * np.random.uniform(0.30, 0.50)
        disp  = np.random.exponential(3.0) + 2.0
        ae    = np.random.poisson(30) + 10
        load  = np.random.uniform(55, 90)
        temp  = np.random.normal(28, 2)
        hum   = np.random.normal(62, 8)
        ch4   = np.random.lognormal(-2.8, 0.5)
        co    = np.random.lognormal(1.0, 0.4)

    elif scenario == "pre_warning":
        vib   = np.random.lognormal(1.3, 0.3)    # ~3-7 mm/s
        stress = overburden_stress * np.random.uniform(0.40, 0.60)
        disp  = np.random.exponential(4.0) + 5.0
        ae    = np.random.poisson(55) + 20
        load  = np.random.uniform(75, 110)
        temp  = np.random.normal(29, 2)
        hum   = np.random.normal(68, 7)
        ch4   = np.random.lognormal(-2.3, 0.6)
        co    = np.random.lognormal(1.5, 0.5)

    elif scenario == "warning":
        vib   = np.random.lognormal(1.6, 0.3)    # ~5-12 mm/s
        stress = overburden_stress * np.random.uniform(0.50, 0.75)
        disp  = np.random.exponential(5.0) + 10.0
        ae    = np.random.poisson(100) + 40
        load  = np.random.uniform(100, 160)
        temp  = np.random.normal(32, 3)
        hum   = np.random.normal(78, 6)
        ch4   = np.random.lognormal(-1.8, 0.6)
        co    = np.random.lognormal(2.0, 0.5)

    elif scenario == "post_blast":
        vib   = np.random.lognormal(2.5, 0.5)    # ~8-30 mm/s spike
        stress = overburden_stress * np.random.uniform(0.55, 0.80)
        disp  = np.random.exponential(3.0) + 4.0
        ae    = np.random.poisson(200) + 80
        load  = np.random.uniform(80, 140)
        temp  = np.random.normal(30, 3)
        hum   = np.random.normal(65, 8)
        ch4   = np.random.lognormal(-1.5, 0.7)
        co    = np.random.lognormal(2.5, 0.6)    # CO from blasting fumes

    elif scenario == "creep":
        vib   = np.random.lognormal(1.2, 0.3)
        stress = overburden_stress * np.random.uniform(0.55, 0.80)
        disp  = np.random.exponential(6.0) + 12.0  # slow but steady
        ae    = np.random.poisson(70) + 30
        load  = np.random.uniform(110, 180)
        temp  = np.random.normal(30, 2)
        hum   = np.random.normal(80, 5)
        ch4   = np.random.lognormal(-2.0, 0.5)
        co    = np.random.lognormal(1.8, 0.4)

    elif scenario == "pre_collapse":
        vib   = np.random.lognormal(2.2, 0.4)    # ~7-20 mm/s
        stress = overburden_stress * np.random.uniform(0.70, 0.95)
        disp  = np.random.exponential(8.0) + 20.0
        ae    = np.random.poisson(200) + 100
        load  = np.random.uniform(150, 250)
        temp  = np.random.normal(35, 3)
        hum   = np.random.normal(85, 5)
        ch4   = np.random.lognormal(-1.2, 0.7)
        co    = np.random.lognormal(2.5, 0.6)

    elif scenario == "collapse":
        vib   = np.random.lognormal(3.0, 0.5)    # ~15-50 mm/s
        stress = overburden_stress * np.random.uniform(0.85, 1.2)
        disp  = np.random.exponential(15.0) + 30.0
        ae    = np.random.poisson(350) + 100
        load  = np.random.uniform(200, 300)
        temp  = np.random.normal(40, 5)
        hum   = np.random.normal(90, 4)
        ch4   = np.random.lognormal(-0.8, 0.8)
        co    = np.random.lognormal(3.0, 0.6)

    elif scenario == "gas_ingress":
        vib   = np.random.lognormal(1.5, 0.4)
        stress = overburden_stress * np.random.uniform(0.50, 0.75)
        disp  = np.random.exponential(5.0) + 8.0
        ae    = np.random.poisson(80) + 30
        load  = np.random.uniform(90, 150)
        temp  = np.random.normal(34, 4)
        hum   = np.random.normal(88, 4)
        ch4   = np.random.lognormal(0.2, 0.6)    # 0.5-3%+ dangerous
        co    = np.random.lognormal(3.2, 0.5)     # 15-50+ ppm
    else:
        raise ValueError(f"Unknown scenario: {scenario}")

    # Compute displacement rate (mm/hr) — correlated with absolute displacement
    disp_rate = max(0, disp * np.random.uniform(0.05, 0.3))
    if scenario in ("pre_collapse", "collapse"):
        disp_rate = max(disp_rate, np.random.exponential(3.0) + 2.0)

    return {
        "vibrationAmplitude": max(0.1, vib),
        "stressLevel":        max(1.0, stress),
        "displacement":       max(0.0, disp),
        "acousticEmission":   max(0, int(ae)),
        "supportLoad":        max(5.0, load),
        "temperature":        max(18, temp),
        "humidity":           np.clip(hum, 20, 99),
        "methane":            np.clip(ch4, 0.01, 5.0),
        "co":                 np.clip(co, 0.1, 100.0),
        "displacementRate":   max(0, disp_rate),
        "depth_m":            depth_m,
        "rock_ucs":           ucs,
        "rock_type":          rock.name,
        "scenario":           scenario,
        "label":              SCENARIOS[scenario]["label"],
    }


def generate_dataset(n_samples: int = 50000) -> pd.DataFrame:
    """Generate a full training dataset with realistic class balance."""
    rows: List[dict] = []

    for scenario, cfg in SCENARIOS.items():
        n = int(n_samples * cfg["weight"])
        for _ in range(n):
            rock = np.random.choice(ROCK_TYPES)
            depth = np.random.uniform(*rock.depth_range_m)
            rows.append(generate_sample(scenario, rock, depth))

    df = pd.DataFrame(rows)
    # Shuffle
    df = df.sample(frac=1, random_state=SEED).reset_index(drop=True)
    print(f"Generated {len(df)} samples")
    print(f"Class distribution:\n{df['label'].value_counts().sort_index()}")
    print(f"Scenario distribution:\n{df['scenario'].value_counts()}")
    return df


if __name__ == "__main__":
    df = generate_dataset(50000)
    out_path = "ml/data/synthetic_mine_data.csv"
    import os
    os.makedirs("ml/data", exist_ok=True)
    df.to_csv(out_path, index=False)
    print(f"Saved to {out_path}")
