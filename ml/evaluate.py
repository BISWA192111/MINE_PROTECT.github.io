"""
Model Evaluation & Safety Audit — Mine Roof AI
================================================
Comprehensive evaluation with safety-specific metrics.

Key principle: For mine safety, we optimize for ZERO false negatives
on Critical class. A false alarm (false positive) is acceptable.
A missed collapse (false negative on Critical) is fatal.

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    roc_auc_score,
)
from typing import Dict, Any

from config import CLASS_NAMES, TRAIN_CFG


def full_evaluation(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prob: np.ndarray,
    split_name: str = "Test",
) -> Dict[str, Any]:
    """Run comprehensive evaluation with safety metrics.

    Returns a dictionary with all metrics.
    """
    results: Dict[str, Any] = {}

    # ── Standard metrics ──────────────────────────────────────────────────
    results["accuracy"] = accuracy_score(y_true, y_pred)
    results["macro_f1"] = f1_score(y_true, y_pred, average="macro", zero_division=0)
    results["weighted_f1"] = f1_score(y_true, y_pred, average="weighted", zero_division=0)

    # Per-class metrics
    precision, recall, f1, support = precision_recall_fscore_support(
        y_true, y_pred, labels=[0, 1, 2], zero_division=0
    )
    results["per_class"] = {
        CLASS_NAMES[i]: {
            "precision": float(precision[i]),
            "recall": float(recall[i]),
            "f1": float(f1[i]),
            "support": int(support[i]),
        }
        for i in range(len(CLASS_NAMES))
    }

    # ── Confusion matrix ──────────────────────────────────────────────────
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1, 2])
    results["confusion_matrix"] = cm.tolist()

    # ── SAFETY-CRITICAL METRICS ───────────────────────────────────────────
    # These are the most important metrics for a life-safety system

    # Critical class recall (MOST IMPORTANT)
    critical_mask = y_true == 2
    if critical_mask.any():
        critical_recall = recall[2]
        critical_missed = int((y_true == 2).sum() - (y_pred[y_true == 2] == 2).sum())
        critical_total = int((y_true == 2).sum())
    else:
        critical_recall = 1.0
        critical_missed = 0
        critical_total = 0

    results["critical_recall"] = float(critical_recall)
    results["critical_missed"] = critical_missed
    results["critical_total"] = critical_total

    # False negative rate for Critical (should be 0%)
    # FN = predictions where true=Critical but pred≠Critical
    fn_critical = critical_missed
    results["critical_false_negative_rate"] = (
        fn_critical / max(critical_total, 1)
    )

    # False negative analysis: what were Critical items misclassified as?
    if critical_mask.any():
        misclassified_as_safe = int(((y_true == 2) & (y_pred == 0)).sum())
        misclassified_as_warn = int(((y_true == 2) & (y_pred == 1)).sum())
        results["critical_misclassified_as_safe"] = misclassified_as_safe
        results["critical_misclassified_as_warn"] = misclassified_as_warn
    else:
        results["critical_misclassified_as_safe"] = 0
        results["critical_misclassified_as_warn"] = 0

    # Warning recall (important but less critical than Critical)
    results["warning_recall"] = float(recall[1]) if len(recall) > 1 else 0.0

    # Safety score: combined metric that penalizes missed Criticals heavily
    # 60% weight on Critical recall, 25% on Warning recall, 15% on macro F1
    results["safety_score"] = (
        0.60 * results["critical_recall"]
        + 0.25 * results["warning_recall"]
        + 0.15 * results["macro_f1"]
    )

    # ── ROC-AUC (if probabilities available) ──────────────────────────────
    try:
        if y_prob is not None and y_prob.ndim == 2:
            results["roc_auc_macro"] = float(
                roc_auc_score(y_true, y_prob, multi_class="ovr", average="macro")
            )
        else:
            results["roc_auc_macro"] = None
    except Exception:
        results["roc_auc_macro"] = None

    # ── Safety Audit Pass/Fail ────────────────────────────────────────────
    results["safety_audit_passed"] = (
        results["critical_recall"] >= TRAIN_CFG.critical_recall_target
        and results["critical_misclassified_as_safe"] == 0
    )

    return results


def print_evaluation(results: Dict[str, Any], split_name: str = "Test") -> None:
    """Pretty-print evaluation results."""
    print(f"\n{'='*60}")
    print(f"  {split_name} Set Evaluation — Mine Roof AI")
    print(f"{'='*60}")

    print(f"\n  Accuracy:     {results['accuracy']:.4f}")
    print(f"  Macro F1:     {results['macro_f1']:.4f}")
    print(f"  Weighted F1:  {results['weighted_f1']:.4f}")
    if results.get("roc_auc_macro"):
        print(f"  ROC-AUC:      {results['roc_auc_macro']:.4f}")

    print(f"\n  Per-Class Metrics:")
    for name, metrics in results["per_class"].items():
        print(f"    {name:12s}  P={metrics['precision']:.3f}  "
              f"R={metrics['recall']:.3f}  F1={metrics['f1']:.3f}  "
              f"N={metrics['support']}")

    print(f"\n  Confusion Matrix:")
    cm = results["confusion_matrix"]
    print(f"              Pred: Safe  Warn  Crit")
    for i, name in enumerate(CLASS_NAMES):
        print(f"    True {name:8s}: {cm[i][0]:5d} {cm[i][1]:5d} {cm[i][2]:5d}")

    print(f"\n{'─'*60}")
    print(f"  SAFETY-CRITICAL METRICS")
    print(f"{'─'*60}")
    print(f"  Critical Recall:       {results['critical_recall']:.4f} "
          f"(target ≥ {TRAIN_CFG.critical_recall_target})")
    print(f"  Critical Missed:       {results['critical_missed']} / {results['critical_total']}")
    print(f"  Crit → Safe (FATAL):   {results['critical_misclassified_as_safe']}")
    print(f"  Crit → Warn:           {results['critical_misclassified_as_warn']}")
    print(f"  Warning Recall:        {results['warning_recall']:.4f}")
    print(f"  Safety Score:          {results['safety_score']:.4f}")

    status = "✅ PASSED" if results["safety_audit_passed"] else "❌ FAILED"
    print(f"\n  Safety Audit:          {status}")
    print(f"{'='*60}\n")


def compare_models(
    results_list: list,
    model_names: list,
) -> str:
    """Compare multiple model evaluation results and return best model name."""
    print(f"\n{'='*60}")
    print(f"  Model Comparison — Mine Roof AI")
    print(f"{'='*60}")
    print(f"\n  {'Model':25s} {'SafetyScore':>12s} {'CritRecall':>10s} {'MacroF1':>8s} {'Audit':>8s}")
    print(f"  {'─'*63}")

    best_idx = 0
    best_safety = -1.0

    for i, (res, name) in enumerate(zip(results_list, model_names)):
        audit = "✅" if res["safety_audit_passed"] else "❌"
        safety = res["safety_score"]
        print(f"  {name:25s} {safety:>12.4f} {res['critical_recall']:>10.4f} "
              f"{res['macro_f1']:>8.4f} {audit:>8s}")

        # Only consider models that pass safety audit
        if res["safety_audit_passed"] and safety > best_safety:
            best_safety = safety
            best_idx = i

    winner = model_names[best_idx]
    print(f"\n  Winner: {winner}")
    print(f"{'='*60}\n")
    return winner
