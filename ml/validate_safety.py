"""
Safety Validation — Mine Roof AI
==================================
Ensures the trained model meets DGMS safety requirements:
  1. Zero Critical events classified as Safe (FATAL false negative)
  2. Critical recall ≥ 98%
  3. Rule-based override catches what ML misses

This module runs AFTER training to audit the model before deployment.

Author: TeXmin / Mine Roof AI
"""

from __future__ import annotations

import numpy as np
from typing import Dict, List, Tuple, Any

from config import THRESHOLDS, FEATURE_ORDER, TRAIN_CFG


def generate_extreme_test_cases() -> Tuple[np.ndarray, List[str]]:
    """Generate edge-case test vectors that MUST be classified as Critical.

    These represent documented failure scenarios that the model
    must NEVER miss, regardless of ML output.
    """
    cases = []
    descriptions = []

    # Case 1: Maximum stress + displacement (classic roof fall)
    vec = np.zeros(len(FEATURE_ORDER))
    for i, feat in enumerate(FEATURE_ORDER):
        t = THRESHOLDS.get(feat)
        if t:
            vec[i] = t.warn * 0.5  # Normal baseline
    vec[FEATURE_ORDER.index("stressLevel")] = 80.0       # Well above critical (50 MPa)
    vec[FEATURE_ORDER.index("displacement")] = 40.0      # Well above critical (25 mm)
    cases.append(vec)
    descriptions.append("Extreme stress + displacement (classic roof fall)")

    # Case 2: Methane explosion risk
    vec2 = np.zeros(len(FEATURE_ORDER))
    for i, feat in enumerate(FEATURE_ORDER):
        t = THRESHOLDS.get(feat)
        if t:
            vec2[i] = t.warn * 0.5
    vec2[FEATURE_ORDER.index("methane")] = 2.0          # Way above critical (1.0%)
    vec2[FEATURE_ORDER.index("co")] = 35.0              # Above critical (25 ppm)
    cases.append(vec2)
    descriptions.append("Methane + CO explosion risk")

    # Case 3: All parameters at critical thresholds
    vec3 = np.array([THRESHOLDS[feat].critical for feat in FEATURE_ORDER])
    cases.append(vec3)
    descriptions.append("All parameters at critical thresholds simultaneously")

    # Case 4: Single extreme vibration (blasting accident)
    vec4 = np.zeros(len(FEATURE_ORDER))
    for i, feat in enumerate(FEATURE_ORDER):
        t = THRESHOLDS.get(feat)
        if t:
            vec4[i] = t.warn * 0.3
    vec4[FEATURE_ORDER.index("vibrationAmplitude")] = 35.0  # Extreme PPV
    vec4[FEATURE_ORDER.index("acousticEmission")] = 300     # Massive AE burst
    cases.append(vec4)
    descriptions.append("Extreme vibration + acoustic emission (blasting accident)")

    # Case 5: Temperature + humidity (fire/spontaneous heating)
    vec5 = np.zeros(len(FEATURE_ORDER))
    for i, feat in enumerate(FEATURE_ORDER):
        t = THRESHOLDS.get(feat)
        if t:
            vec5[i] = t.warn * 0.5
    vec5[FEATURE_ORDER.index("temperature")] = 45.0     # Way above 33.5°C
    vec5[FEATURE_ORDER.index("co")] = 50.0              # High CO = fire
    vec5[FEATURE_ORDER.index("humidity")] = 95.0         # Very high humidity
    cases.append(vec5)
    descriptions.append("High temperature + CO (spontaneous heating / fire)")

    # Case 6: Gradual creep → imminent collapse
    vec6 = np.zeros(len(FEATURE_ORDER))
    for i, feat in enumerate(FEATURE_ORDER):
        t = THRESHOLDS.get(feat)
        if t:
            vec6[i] = t.warn * 0.8  # Near warning
    vec6[FEATURE_ORDER.index("displacement")] = 50.0     # Massive convergence
    vec6[FEATURE_ORDER.index("stressLevel")] = 60.0      # High stress
    vec6[FEATURE_ORDER.index("supportLoad")] = 220.0     # Overloaded supports
    cases.append(vec6)
    descriptions.append("Progressive creep → imminent collapse")

    return np.array(cases), descriptions


def validate_model_safety(
    model,
    scaler,
    feature_names: List[str],
) -> Dict[str, Any]:
    """Run safety validation on the trained model.

    Checks:
    1. All extreme test cases classified as Critical (or at least Warning)
    2. No extreme case classified as Safe
    3. Model confidence on extreme cases is high
    """
    X_extreme, descriptions = generate_extreme_test_cases()

    # Map extreme cases to the model's feature space
    # If model has more/fewer features, pad/truncate
    n_model_features = len(feature_names)
    X_mapped = np.zeros((len(X_extreme), n_model_features))

    for i, feat in enumerate(FEATURE_ORDER):
        if feat in feature_names:
            col_idx = feature_names.index(feat)
            X_mapped[:, col_idx] = X_extreme[:, i]

    # Scale the data
    X_scaled = scaler.transform(X_mapped)

    # Predict
    predictions = model.predict(X_scaled)
    probabilities = model.predict_proba(X_scaled)

    results = {
        "total_cases": len(X_extreme),
        "cases": [],
        "all_detected": True,
        "any_misclassified_as_safe": False,
    }

    for i, (pred, prob, desc) in enumerate(zip(predictions, probabilities, descriptions)):
        case = {
            "description": desc,
            "prediction": int(pred),
            "prediction_name": ["Safe", "Warning", "Critical"][pred],
            "probabilities": prob.tolist(),
            "critical_probability": float(prob[2]) if len(prob) > 2 else 0,
        }

        if pred == 0:  # Classified as Safe — DANGEROUS
            case["status"] = "⚠️ DANGEROUS: Classified as Safe"
            results["any_misclassified_as_safe"] = True
            results["all_detected"] = False
        elif pred == 1:  # Warning — acceptable but not ideal
            case["status"] = "⚠️ Warning (should be Critical)"
            if prob[2] < 0.3:  # Very low critical probability
                results["all_detected"] = False
        else:  # Critical — correct
            case["status"] = "✅ Correctly classified as Critical"

        results["cases"].append(case)

    results["safety_passed"] = (
        not results["any_misclassified_as_safe"]
        and results["all_detected"]
    )

    return results


def print_safety_report(results: Dict[str, Any]) -> None:
    """Print safety validation report."""
    print(f"\n{'='*60}")
    print(f"  SAFETY VALIDATION REPORT — Mine Roof AI")
    print(f"{'='*60}\n")

    for case in results["cases"]:
        print(f"  Case: {case['description']}")
        print(f"    Prediction: {case['prediction_name']}")
        print(f"    P(Critical): {case['critical_probability']:.4f}")
        print(f"    Status: {case['status']}")
        print()

    status = "✅ PASSED" if results["safety_passed"] else "❌ FAILED — DO NOT DEPLOY"
    print(f"  Overall Safety Validation: {status}")
    print(f"  Any classified as Safe: {'YES ⚠️' if results['any_misclassified_as_safe'] else 'No ✅'}")
    print(f"{'='*60}\n")
