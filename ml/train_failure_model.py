from __future__ import annotations

import json
from datetime import datetime, UTC
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split
from ucimlrepo import fetch_ucirepo

FEATURE_ORDER = [
    "vibrationAmplitude",
    "stressLevel",
    "displacement",
    "acousticEmission",
    "supportLoad",
    "temperature",
    "humidity",
]


def build_features(x: pd.DataFrame, y: pd.Series) -> tuple[pd.DataFrame, pd.Series]:
    # These features are engineered from authentic seismic predictors in UCI seismic-bumps.
    features = pd.DataFrame(
        {
            "vibrationAmplitude": x["gpuls"].astype(float),
            "stressLevel": np.log1p(x["genergy"].astype(float)),
            "displacement": np.log1p(np.abs(x["gdenergy"].astype(float))),
            "acousticEmission": np.abs(x["gdpuls"].astype(float)),
            "supportLoad": np.log1p(x["energy"].astype(float)),
            "temperature": x["nbumps"].astype(float) + x["nbumps3"].astype(float),
            "humidity": np.log1p(x["maxenergy"].astype(float)),
        }
    )

    target_binary = y.astype(int)

    # Create a 3-class target from an authentic binary failure label:
    # 2 = hazardous in next shift, 1 = near-hazard high-energy precursor, 0 = nominal.
    precursor_score = np.log1p(x["energy"].astype(float)) + np.log1p(x["maxenergy"].astype(float))
    precursor_cut = precursor_score[target_binary == 0].quantile(0.80)

    y3 = np.where(target_binary == 1, 2, np.where(precursor_score >= precursor_cut, 1, 0))
    return features, pd.Series(y3, name="label")


def export_model_ts(
    out_path: Path,
    means: np.ndarray,
    stds: np.ndarray,
    model: LogisticRegression,
) -> None:
    payload = {
        "source": "UCI seismic-bumps (id=266, DOI:10.24432/C5W902)",
        "trainedAt": datetime.now(UTC).isoformat(),
        "featureOrder": FEATURE_ORDER,
        "means": means.round(8).tolist(),
        "stds": stds.round(8).tolist(),
        "classes": [int(v) for v in model.classes_.tolist()],
        "coefficients": np.asarray(model.coef_).round(8).tolist(),
        "intercepts": np.asarray(model.intercept_).round(8).tolist(),
    }

    out_path.write_text(
        "import type { TrainedModel } from \"./trainedModel\";\n\n"
        "export const TRAINED_MODEL: TrainedModel = "
        + json.dumps(payload, indent=2)
        + " as const;\n",
        encoding="utf-8",
    )


def main() -> None:
    dataset = fetch_ucirepo(id=266)
    x = dataset.data.features.copy()
    y = dataset.data.targets.iloc[:, 0].copy()

    x_features, y3 = build_features(x, y)

    means = x_features.mean(axis=0).to_numpy(dtype=float)
    stds = x_features.std(axis=0).replace(0, 1).to_numpy(dtype=float)
    x_scaled = (x_features.to_numpy(dtype=float) - means) / stds

    x_train, x_test, y_train, y_test = train_test_split(
        x_scaled,
        y3.to_numpy(dtype=int),
        test_size=0.2,
        random_state=42,
        stratify=y3.to_numpy(dtype=int),
    )

    model = LogisticRegression(
        max_iter=2000,
        class_weight="balanced",
        random_state=42,
    )
    model.fit(x_train, y_train)

    y_pred = model.predict(x_test)
    print(classification_report(y_test, y_pred, digits=3))

    out_file = Path(__file__).resolve().parents[1] / "lib" / "trainedModel.generated.ts"
    export_model_ts(out_file, means, stds, model)
    print(f"Saved generated parameters: {out_file}")


if __name__ == "__main__":
    main()
