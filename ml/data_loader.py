"""
Data Loader & Feature Engineering — Mine Roof AI
=================================================
Loads UCI Seismic Bumps (ID=266) and engineers features mapped to
mine sensor parameters.

Feature engineering includes:
  - Multi-column derived features (interaction terms)
  - Rolling statistics proxies
  - b-value proxy from bump magnitude distribution
  - Energy ratio features

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from typing import Tuple

from config import FEATURE_ORDER, UCI_FEATURE_MAP


def fetch_uci_seismic() -> Tuple[pd.DataFrame, pd.Series]:
    """Fetch UCI Seismic Bumps dataset (ID=266).

    Returns:
        Tuple of (features DataFrame, binary target Series)
    """
    try:
        from ucimlrepo import fetch_ucirepo
        dataset = fetch_ucirepo(id=266)
        x = dataset.data.features.copy()
        y = dataset.data.targets.iloc[:, 0].astype(int).copy()
    except ImportError:
        # Fallback: load from local CSV if ucimlrepo not available
        import os
        csv_path = os.path.join(os.path.dirname(__file__), "data", "seismic_bumps.csv")
        if os.path.exists(csv_path):
            df = pd.read_csv(csv_path)
            y = df["class"].astype(int)
            x = df.drop(columns=["class"])
        else:
            raise ImportError(
                "ucimlrepo package not found and no local CSV fallback. "
                "Install: pip install ucimlrepo"
            )
    return x, y


def engineer_base_features(x: pd.DataFrame) -> pd.DataFrame:
    """Map UCI seismic columns to mine sensor feature space.

    Uses the mapping defined in config.UCI_FEATURE_MAP.
    """
    features = {}

    for mine_feat, (uci_col, transform) in UCI_FEATURE_MAP.items():
        if uci_col not in x.columns:
            features[mine_feat] = np.zeros(len(x))
            continue

        col = x[uci_col].astype(float)

        if transform == "identity":
            features[mine_feat] = col.values
        elif transform == "log1p":
            features[mine_feat] = np.log1p(col.values)
        elif transform == "abs_log1p":
            features[mine_feat] = np.log1p(np.abs(col.values))
        elif transform == "abs":
            features[mine_feat] = np.abs(col.values)
        elif transform == "bump_count":
            # Sum of bump counts as temperature proxy
            nbumps3 = x["nbumps3"].astype(float).values if "nbumps3" in x.columns else 0
            features[mine_feat] = col.values + nbumps3
        else:
            features[mine_feat] = col.values

    return pd.DataFrame(features)


def engineer_advanced_features(x: pd.DataFrame, base: pd.DataFrame) -> pd.DataFrame:
    """Add interaction terms, ratios, and derived features.

    These capture non-linear relationships that tree models exploit.
    """
    df = base.copy()

    # ── Interaction terms ──────────────────────────────────────────────────
    # Stress × Displacement — high stress + high displacement = very dangerous
    df["stress_disp_interaction"] = df["stressLevel"] * df["displacement"]

    # Vibration × AE — correlated indicators of micro-fracturing
    df["vib_ae_interaction"] = df["vibrationAmplitude"] * df["acousticEmission"]

    # ── Ratio features ─────────────────────────────────────────────────────
    # Support load efficiency: load relative to stress
    df["load_stress_ratio"] = df["supportLoad"] / (df["stressLevel"] + 1e-8)

    # Energy concentration: AE per unit displacement
    df["ae_per_displacement"] = df["acousticEmission"] / (df["displacement"] + 1e-8)

    # ── Cumulative energy proxy ────────────────────────────────────────────
    if "genergy" in x.columns and "energy" in x.columns:
        genergy = x["genergy"].astype(float).values
        energy = x["energy"].astype(float).values
        # Energy ratio: seismic / geophone — indicator of energy transfer
        df["energy_ratio"] = np.log1p(energy) / (np.log1p(genergy) + 1e-8)

    # ── b-value proxy ──────────────────────────────────────────────────────
    # b-value: from frequency-magnitude distribution of bumps
    # Lower b-value = larger events dominating = higher risk
    if all(col in x.columns for col in ["nbumps", "nbumps2", "nbumps3", "nbumps4", "nbumps5"]):
        small_bumps = (x["nbumps"].astype(float) - x["nbumps2"].astype(float)).clip(lower=0)
        medium_bumps = x["nbumps2"].astype(float) + x["nbumps3"].astype(float)
        large_bumps = x["nbumps4"].astype(float) + x["nbumps5"].astype(float)
        total = small_bumps + medium_bumps + large_bumps + 1e-8
        # Inverse b-value proxy: higher = more large events = more dangerous
        df["inv_b_value"] = (large_bumps + 0.5 * medium_bumps) / total

    # ── Gas proxy features ─────────────────────────────────────────────────
    # UCI dataset doesn't have gas data directly, so we derive proxies
    # from energy patterns that correlate with strata fracturing → gas release
    if "maxenergy" in x.columns:
        maxe = np.log1p(x["maxenergy"].astype(float).values)
        df["methane"] = maxe * 0.05  # Proxy: high energy → strata fracture → CH₄ release
        df["co"] = maxe * 0.8        # Proxy: high energy → oxidation → CO

    return df


def create_3class_target(
    y_binary: pd.Series,
    x: pd.DataFrame,
    base_features: pd.DataFrame,
) -> pd.Series:
    """Create 3-class target from binary hazard label.

    Class 0 (Safe):     Non-hazardous, low energy
    Class 1 (Warning):  Non-hazardous but high energy precursor, OR hazardous low-magnitude
    Class 2 (Critical): Hazardous high-magnitude event

    This splitting is based on the principle that precursor events
    (high energy but no failure yet) are Warning-class events.
    """
    y = np.zeros(len(y_binary), dtype=int)

    # Compute precursor score from multiple indicators
    precursor = np.zeros(len(y_binary), dtype=float)

    if "energy" in x.columns:
        precursor += np.log1p(x["energy"].astype(float).values)
    if "maxenergy" in x.columns:
        precursor += np.log1p(x["maxenergy"].astype(float).values)
    if "nbumps4" in x.columns:
        precursor += x["nbumps4"].astype(float).values * 2.0
    if "nbumps5" in x.columns:
        precursor += x["nbumps5"].astype(float).values * 3.0

    # Among non-hazardous (y_binary==0), high-precursor = Warning
    safe_mask = y_binary.values == 0
    precursor_threshold = np.percentile(precursor[safe_mask], 80) if safe_mask.any() else 0
    y[safe_mask & (precursor >= precursor_threshold)] = 1

    # Among hazardous (y_binary==1):
    # - Low precursor score = Warning (near-miss)
    # - High precursor score = Critical (actual dangerous event)
    hazard_mask = y_binary.values == 1
    if hazard_mask.any():
        hazard_precursor = precursor[hazard_mask]
        hazard_median = np.median(hazard_precursor) if len(hazard_precursor) > 0 else 0
        hazard_indices = np.where(hazard_mask)[0]
        for i, idx in enumerate(hazard_indices):
            if hazard_precursor[i] >= hazard_median:
                y[idx] = 2  # Critical
            else:
                y[idx] = 1  # Warning

    return pd.Series(y, name="label")


def load_and_prepare(
    use_advanced: bool = True,
) -> Tuple[pd.DataFrame, pd.Series, list]:
    """Main entry point: load UCI data, engineer features, create 3-class target.

    Returns:
        (features_df, labels_series, feature_names_list)
    """
    x_raw, y_binary = fetch_uci_seismic()

    base = engineer_base_features(x_raw)

    if use_advanced:
        features = engineer_advanced_features(x_raw, base)
    else:
        features = base

    target = create_3class_target(y_binary, x_raw, base)

    # Ensure all values are finite
    features = features.replace([np.inf, -np.inf], np.nan).fillna(0)

    print(f"[DataLoader] Loaded {len(features)} samples, {features.shape[1]} features")
    print(f"[DataLoader] Class distribution: {dict(zip(*np.unique(target, return_counts=True)))}")

    return features, target, features.columns.tolist()


if __name__ == "__main__":
    features, target, names = load_and_prepare()
    print(f"\nFeature names: {names}")
    print(f"\nFeature stats:\n{features.describe()}")
