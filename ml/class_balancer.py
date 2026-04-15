"""
Class Balancing Utilities — Mine Roof AI
=========================================
Handles the severe class imbalance in mine failure datasets.
UCI Seismic Bumps is 93.5% non-hazardous.

Methods:
  - SMOTE-Tomek: Oversample minority + clean boundary
  - Class weights: For models that support `sample_weight`
  - Focal-style reweighting: Emphasize hard-to-classify samples

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from typing import Tuple

from config import TRAIN_CFG, N_CLASSES


def apply_smote_tomek(
    X: np.ndarray,
    y: np.ndarray,
    random_state: int = TRAIN_CFG.seed,
    k_neighbors: int = TRAIN_CFG.smote_k_neighbors,
) -> Tuple[np.ndarray, np.ndarray]:
    """Apply SMOTE + Tomek links for balanced training.

    SMOTE: Synthetic Minority Over-sampling Technique
    Tomek: Remove ambiguous boundary samples after SMOTE

    For mine safety, we want the model to see PLENTY of Critical examples
    so it never misses one.
    """
    try:
        from imblearn.combine import SMOTETomek
        from imblearn.over_sampling import SMOTE

        smote_tomek = SMOTETomek(
            smote=SMOTE(
                k_neighbors=min(k_neighbors, min(np.bincount(y)) - 1),
                random_state=random_state,
            ),
            random_state=random_state,
        )
        X_res, y_res = smote_tomek.fit_resample(X, y)

        print(f"[ClassBalancer] SMOTE-Tomek: {len(y)} → {len(y_res)} samples")
        print(f"[ClassBalancer] Distribution: {dict(zip(*np.unique(y_res, return_counts=True)))}")

        return X_res, y_res

    except ImportError:
        print("[ClassBalancer] WARNING: imbalanced-learn not installed. Using class weights instead.")
        return X, y


def apply_smote_only(
    X: np.ndarray,
    y: np.ndarray,
    random_state: int = TRAIN_CFG.seed,
) -> Tuple[np.ndarray, np.ndarray]:
    """Apply just SMOTE without Tomek cleaning."""
    try:
        from imblearn.over_sampling import SMOTE
        min_count = min(np.bincount(y))
        k = min(TRAIN_CFG.smote_k_neighbors, max(1, min_count - 1))

        sm = SMOTE(k_neighbors=k, random_state=random_state)
        X_res, y_res = sm.fit_resample(X, y)

        print(f"[ClassBalancer] SMOTE: {len(y)} → {len(y_res)} samples")
        return X_res, y_res

    except ImportError:
        print("[ClassBalancer] WARNING: imbalanced-learn not installed.")
        return X, y


def compute_class_weights(y: np.ndarray) -> dict:
    """Compute balanced class weights with safety bias.

    Critical class gets EXTRA weight because missing a Critical
    event (false negative) can kill people.
    """
    from sklearn.utils.class_weight import compute_class_weight

    classes = np.unique(y)
    weights = compute_class_weight("balanced", classes=classes, y=y)
    weight_dict = dict(zip(classes.tolist(), weights.tolist()))

    # Safety bias: increase Critical weight by 50%
    if 2 in weight_dict:
        weight_dict[2] *= 1.5

    print(f"[ClassBalancer] Class weights (safety-biased): {weight_dict}")
    return weight_dict


def compute_sample_weights(y: np.ndarray) -> np.ndarray:
    """Compute per-sample weights with safety bias."""
    weight_dict = compute_class_weights(y)
    return np.array([weight_dict[label] for label in y])


def focal_reweight(
    y_true: np.ndarray,
    y_pred_proba: np.ndarray,
    gamma: float = 2.0,
) -> np.ndarray:
    """Focal loss-inspired sample reweighting.

    Increases weight of hard-to-classify samples.
    Particularly useful for the "near-boundary" Warning samples.
    """
    n = len(y_true)
    weights = np.ones(n, dtype=np.float64)

    for i in range(n):
        p_true = y_pred_proba[i, y_true[i]] if y_pred_proba.ndim > 1 else y_pred_proba[i]
        # Focal weight: (1 - p_correct)^gamma
        weights[i] = (1.0 - p_true) ** gamma

    # Normalize
    weights /= weights.mean()
    return weights


if __name__ == "__main__":
    # Demo
    rng = np.random.default_rng(42)
    y_demo = np.array([0]*900 + [1]*70 + [2]*30)
    X_demo = rng.standard_normal((len(y_demo), 9))

    print("Before balancing:", dict(zip(*np.unique(y_demo, return_counts=True))))

    X_bal, y_bal = apply_smote_tomek(X_demo, y_demo)
    print("After SMOTE-Tomek:", dict(zip(*np.unique(y_bal, return_counts=True))))

    weights = compute_class_weights(y_demo)
    print("Class weights:", weights)
