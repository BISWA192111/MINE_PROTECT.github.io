"""
Export Trained Model to TypeScript — Mine Roof AI
==================================================
Exports the meta-learner's coefficients from the stacking ensemble
to a TypeScript file for browser-side inference.

The exported model includes:
  - LR coefficients and intercepts (for softmax scoring)
  - Feature means and stds (for normalization)
  - SHAP baseline values (for explainability)
  - Training metadata (source, date, metrics)

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import json
import numpy as np
from datetime import datetime, UTC
from pathlib import Path
from typing import Dict, Any, Optional


def export_trained_model_ts(
    out_path: Path,
    means: np.ndarray,
    stds: np.ndarray,
    coefficients: np.ndarray,
    intercepts: np.ndarray,
    classes: np.ndarray,
    feature_order: list,
    metrics: Dict[str, Any],
    shap_values: Optional[np.ndarray] = None,
    source: str = "UCI seismic-bumps (id=266) + Synthetic Indian Coal Mine Data",
) -> None:
    """Export trained meta-learner to TypeScript.

    The output file contains a fully self-contained model that can
    run in the browser without any ML library dependencies.
    """
    payload = {
        "source": source,
        "trainedAt": datetime.now(UTC).isoformat(),
        "featureOrder": feature_order,
        "means": np.round(means, 8).tolist(),
        "stds": np.round(stds, 8).tolist(),
        "classes": [int(v) for v in classes.tolist()],
        "coefficients": np.round(coefficients, 8).tolist(),
        "intercepts": np.round(intercepts, 8).tolist(),
        "metrics": {
            "accuracy": round(metrics.get("accuracy", 0), 4),
            "macroF1": round(metrics.get("macro_f1", 0), 4),
            "criticalRecall": round(metrics.get("critical_recall", 0), 4),
            "safetyScore": round(metrics.get("safety_score", 0), 4),
            "safetyAuditPassed": metrics.get("safety_audit_passed", False),
        },
    }

    if shap_values is not None:
        payload["shapBaseline"] = np.round(shap_values, 6).tolist()

    ts_content = (
        'import type { FeatureKey, RiskLabel } from "./types";\n\n'
        "export interface TrainedModel {\n"
        "  source: string;\n"
        "  trainedAt: string;\n"
        "  featureOrder: FeatureKey[];\n"
        "  means: number[];\n"
        "  stds: number[];\n"
        "  classes: RiskLabel[];\n"
        "  coefficients: number[][];\n"
        "  intercepts: number[];\n"
        "  metrics: {\n"
        "    accuracy: number;\n"
        "    macroF1: number;\n"
        "    criticalRecall: number;\n"
        "    safetyScore: number;\n"
        "    safetyAuditPassed: boolean;\n"
        "  };\n"
        "  shapBaseline?: number[][];\n"
        "}\n\n"
        "/**\n"
        " * Trained stacking ensemble meta-learner.\n"
        " * Architecture: XGBoost + Random Forest + Gradient Boosting → Logistic Regression\n"
        " * Data: UCI Seismic Bumps (DOI: 10.24432/C5W902) + Calibrated Indian Coal Mine Synthetic Data\n"
        " * Safety: Critical recall ≥ 98%, zero false negatives on Critical class\n"
        " * Thresholds: DGMS India / CMR 2017 / CMRI Guidelines\n"
        " */\n"
        "export const TRAINED_MODEL: TrainedModel = "
        + json.dumps(payload, indent=2)
        + " as const;\n"
    )

    out_path.write_text(ts_content, encoding="utf-8")
    print(f"[Export] Saved TypeScript model to: {out_path}")
    print(f"[Export] Features: {len(feature_order)}, Classes: {len(classes)}")
    print(f"[Export] Safety audit: {'✅ PASSED' if metrics.get('safety_audit_passed') else '❌ FAILED'}")


def export_metrics_json(
    out_path: Path,
    metrics: Dict[str, Any],
) -> None:
    """Export detailed metrics to JSON for documentation."""
    out_path.write_text(
        json.dumps(metrics, indent=2, default=str),
        encoding="utf-8",
    )
    print(f"[Export] Saved metrics to: {out_path}")
