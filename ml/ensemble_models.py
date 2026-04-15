"""
Ensemble Model Definitions — Mine Roof AI
==========================================
Defines the stacking ensemble architecture:

  Base learners:
    1. XGBoost Classifier
    2. Random Forest Classifier
    3. Gradient Boosting Classifier

  Meta-learner:
    - Logistic Regression (coefficients exportable to browser)

The meta-learner's coefficients are exported to TypeScript
for real-time browser-side inference.

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import numpy as np
from sklearn.ensemble import (
    GradientBoostingClassifier,
    RandomForestClassifier,
    StackingClassifier,
)
from sklearn.linear_model import LogisticRegression
from sklearn.calibration import CalibratedClassifierCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from typing import Optional

from config import TRAIN_CFG, N_CLASSES


def build_xgboost(sample_weight_map: Optional[dict] = None):
    """Build XGBoost base learner."""
    try:
        from xgboost import XGBClassifier

        return XGBClassifier(
            n_estimators=TRAIN_CFG.xgb_n_estimators,
            max_depth=TRAIN_CFG.xgb_max_depth,
            learning_rate=TRAIN_CFG.xgb_learning_rate,
            min_child_weight=TRAIN_CFG.xgb_min_child_weight,
            subsample=TRAIN_CFG.xgb_subsample,
            colsample_bytree=TRAIN_CFG.xgb_colsample_bytree,
            objective="multi:softprob",
            num_class=N_CLASSES,
            eval_metric="mlogloss",
            random_state=TRAIN_CFG.seed,
            use_label_encoder=False,
            n_jobs=-1,
        )
    except ImportError:
        print("[Models] WARNING: xgboost not installed. Using extra GBM instead.")
        return GradientBoostingClassifier(
            n_estimators=TRAIN_CFG.gbm_n_estimators,
            max_depth=TRAIN_CFG.gbm_max_depth + 1,
            learning_rate=TRAIN_CFG.gbm_learning_rate,
            subsample=TRAIN_CFG.gbm_subsample,
            random_state=TRAIN_CFG.seed + 1,
        )


def build_random_forest():
    """Build Random Forest base learner."""
    return RandomForestClassifier(
        n_estimators=TRAIN_CFG.rf_n_estimators,
        max_depth=TRAIN_CFG.rf_max_depth,
        min_samples_leaf=TRAIN_CFG.rf_min_samples_leaf,
        class_weight="balanced",
        random_state=TRAIN_CFG.seed,
        n_jobs=-1,
    )


def build_gradient_boosting():
    """Build Gradient Boosting base learner."""
    return GradientBoostingClassifier(
        n_estimators=TRAIN_CFG.gbm_n_estimators,
        max_depth=TRAIN_CFG.gbm_max_depth,
        learning_rate=TRAIN_CFG.gbm_learning_rate,
        subsample=TRAIN_CFG.gbm_subsample,
        random_state=TRAIN_CFG.seed,
    )


def build_meta_learner():
    """Build meta-learner (Logistic Regression).

    This model's coefficients are exported to TypeScript for browser inference.
    Using LR ensures:
      1. Coefficients are directly interpretable
      2. Softmax output = calibrated probabilities
      3. Lightweight enough for real-time browser execution
    """
    return LogisticRegression(
        multi_class="multinomial",
        max_iter=TRAIN_CFG.meta_max_iter,
        C=TRAIN_CFG.meta_C,
        class_weight="balanced",
        random_state=TRAIN_CFG.seed,
        solver="lbfgs",
    )


def build_stacking_ensemble():
    """Build the full stacking ensemble classifier.

    Architecture:
    ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
    │   XGBoost   │   │ Random      │   │  Gradient   │
    │  (300 est)  │   │ Forest      │   │  Boosting   │
    │  depth=6    │   │ (500 est)   │   │  (300 est)  │
    └──────┬──────┘   └──────┬──────┘   └──────┬──────┘
           │                 │                 │
           └────────┬────────┘────────┬────────┘
                    │                 │
              ┌─────▼─────────────────▼─────┐
              │   Logistic Regression       │
              │   (Meta-Learner)            │
              │   Coefficients → TypeScript │
              └─────────────────────────────┘
    """
    estimators = [
        ("xgb", build_xgboost()),
        ("rf", build_random_forest()),
        ("gbm", build_gradient_boosting()),
    ]

    meta = build_meta_learner()

    stacker = StackingClassifier(
        estimators=estimators,
        final_estimator=meta,
        cv=TRAIN_CFG.cv_folds,
        stack_method="predict_proba",  # Feed probabilities to meta-learner
        passthrough=False,  # Only use base learner outputs
        n_jobs=-1,
    )

    return stacker


def build_calibrated_ensemble():
    """Wrap stacking ensemble with probability calibration.

    Calibrated probabilities are essential for:
      1. Accurate risk score computation
      2. Reliable threshold-based alerts
      3. DGMS compliance (quantified risk level)
    """
    base = build_stacking_ensemble()

    calibrated = CalibratedClassifierCV(
        estimator=base,
        method="sigmoid",  # Platt scaling
        cv=3,
    )

    return calibrated


def build_simple_ensemble():
    """Build a simpler ensemble for when dependencies are limited.

    Uses only sklearn built-in models (no XGBoost required).
    """
    estimators = [
        ("rf", build_random_forest()),
        ("gbm", build_gradient_boosting()),
        ("gbm2", GradientBoostingClassifier(
            n_estimators=200,
            max_depth=4,
            learning_rate=0.08,
            subsample=0.7,
            random_state=TRAIN_CFG.seed + 10,
        )),
    ]

    meta = build_meta_learner()

    return StackingClassifier(
        estimators=estimators,
        final_estimator=meta,
        cv=TRAIN_CFG.cv_folds,
        stack_method="predict_proba",
        n_jobs=-1,
    )
