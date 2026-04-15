"""Train a PatchTST-style sequence model for mine-failure probability prediction.

Data source: UCI Seismic Bumps (id=266, DOI 10.24432/C5W902).
This script creates rolling windows, trains a neural classifier, and exports artifacts.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Tuple

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from torch.utils.data import DataLoader, Dataset
from ucimlrepo import fetch_ucirepo

SEED = 42
WINDOW = 12
PATCH_LEN = 4
STRIDE = 2
BATCH_SIZE = 128
EPOCHS = 35
LEARNING_RATE = 1e-3


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


def build_labels(binary_hazard: np.ndarray, seismic: np.ndarray) -> np.ndarray:
    """Map into 3 classes using hazard + seismic magnitude proxy.

    0: safe
    1: warning
    2: critical
    """
    y = np.zeros_like(binary_hazard, dtype=np.int64)
    y[(binary_hazard == 1) & (seismic < 0.75)] = 1
    y[(binary_hazard == 1) & (seismic >= 0.75)] = 2
    return y


def rolling_windows(x: np.ndarray, y: np.ndarray, window: int) -> Tuple[np.ndarray, np.ndarray]:
    seq_x, seq_y = [], []
    for i in range(window, len(x)):
        seq_x.append(x[i - window : i])
        seq_y.append(y[i])
    return np.asarray(seq_x, dtype=np.float32), np.asarray(seq_y, dtype=np.int64)


class SequenceDataset(Dataset):
    def __init__(self, x: np.ndarray, y: np.ndarray):
        self.x = torch.from_numpy(x)
        self.y = torch.from_numpy(y)

    def __len__(self) -> int:
        return self.x.shape[0]

    def __getitem__(self, idx: int):
        return self.x[idx], self.y[idx]


class PatchEmbed(nn.Module):
    def __init__(self, in_features: int, patch_len: int, stride: int, d_model: int):
        super().__init__()
        self.patch_len = patch_len
        self.stride = stride
        self.proj = nn.Linear(in_features * patch_len, d_model)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: [B, T, F]
        patches = x.unfold(dimension=1, size=self.patch_len, step=self.stride)
        # [B, N, F, P] -> [B, N, F*P]
        patches = patches.contiguous().view(x.size(0), patches.size(1), -1)
        return self.proj(patches)


class PatchTSTClassifier(nn.Module):
    def __init__(self, in_features: int, n_classes: int, d_model: int = 128, n_heads: int = 4, depth: int = 3):
        super().__init__()
        self.embed = PatchEmbed(in_features=in_features, patch_len=PATCH_LEN, stride=STRIDE, d_model=d_model)
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model,
            nhead=n_heads,
            dim_feedforward=d_model * 4,
            dropout=0.1,
            activation="gelu",
            batch_first=True,
        )
        self.encoder = nn.TransformerEncoder(encoder_layer, num_layers=depth)
        self.norm = nn.LayerNorm(d_model)
        self.head = nn.Sequential(
            nn.Linear(d_model, d_model // 2),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(d_model // 2, n_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.embed(x)
        h = self.encoder(h)
        h = self.norm(h.mean(dim=1))
        return self.head(h)


@dataclass
class TrainingBundle:
    x_train: np.ndarray
    x_test: np.ndarray
    y_train: np.ndarray
    y_test: np.ndarray
    feature_names: list[str]
    scaler: StandardScaler


def load_data() -> TrainingBundle:
    ds = fetch_ucirepo(id=266)
    x = ds.data.features.copy()
    y_binary = ds.data.targets.iloc[:, 0].astype(int).to_numpy()

    numeric_cols = x.select_dtypes(include=["number"]).columns.tolist()
    x_num = x[numeric_cols].fillna(0).to_numpy(dtype=np.float32)

    seismic_energy = x["seismic"].astype(float).to_numpy() if "seismic" in x.columns else np.zeros(len(x), dtype=np.float32)
    y3 = build_labels(y_binary, seismic_energy)

    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(x_num)

    x_seq, y_seq = rolling_windows(x_scaled, y3, WINDOW)

    x_train, x_test, y_train, y_test = train_test_split(
        x_seq,
        y_seq,
        test_size=0.2,
        random_state=SEED,
        stratify=y_seq,
    )

    return TrainingBundle(
        x_train=x_train,
        x_test=x_test,
        y_train=y_train,
        y_test=y_test,
        feature_names=numeric_cols,
        scaler=scaler,
    )


def class_weights(y: np.ndarray) -> torch.Tensor:
    counts = np.bincount(y, minlength=3).astype(np.float32)
    inv = 1.0 / np.maximum(counts, 1.0)
    weights = inv / inv.sum() * len(inv)
    return torch.tensor(weights, dtype=torch.float32)


def train(device: torch.device) -> None:
    bundle = load_data()

    train_loader = DataLoader(SequenceDataset(bundle.x_train, bundle.y_train), batch_size=BATCH_SIZE, shuffle=True)
    test_loader = DataLoader(SequenceDataset(bundle.x_test, bundle.y_test), batch_size=BATCH_SIZE)

    model = PatchTSTClassifier(in_features=bundle.x_train.shape[-1], n_classes=3).to(device)
    crit = nn.CrossEntropyLoss(weight=class_weights(bundle.y_train).to(device))
    opt = torch.optim.AdamW(model.parameters(), lr=LEARNING_RATE, weight_decay=1e-4)

    best_acc = 0.0
    best_state = None

    for epoch in range(1, EPOCHS + 1):
        model.train()
        total_loss, n = 0.0, 0
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            opt.zero_grad()
            logits = model(xb)
            loss = crit(logits, yb)
            loss.backward()
            opt.step()
            total_loss += loss.item() * xb.size(0)
            n += xb.size(0)

        model.eval()
        correct, total = 0, 0
        with torch.no_grad():
            for xb, yb in test_loader:
                xb, yb = xb.to(device), yb.to(device)
                preds = model(xb).argmax(dim=1)
                correct += (preds == yb).sum().item()
                total += yb.numel()

        acc = correct / max(total, 1)
        avg_loss = total_loss / max(n, 1)
        print(f"epoch={epoch:02d} loss={avg_loss:.4f} val_acc={acc:.4f}")

        if acc > best_acc:
            best_acc = acc
            best_state = {k: v.detach().cpu() for k, v in model.state_dict().items()}

    if best_state is None:
        raise RuntimeError("Model did not train.")

    model.load_state_dict(best_state)
    model.eval()

    y_true, y_pred = [], []
    with torch.no_grad():
        for xb, yb in test_loader:
            xb = xb.to(device)
            logits = model(xb)
            preds = logits.argmax(dim=1).cpu().numpy()
            y_pred.append(preds)
            y_true.append(yb.numpy())

    y_true = np.concatenate(y_true)
    y_pred = np.concatenate(y_pred)
    report = classification_report(
        y_true,
        y_pred,
        target_names=["safe", "warning", "critical"],
        output_dict=True,
        zero_division=0,
    )

    artifacts = Path("ml") / "artifacts"
    artifacts.mkdir(parents=True, exist_ok=True)

    model_path = artifacts / "patchtst_failure.pt"
    torch.save(
        {
            "state_dict": model.state_dict(),
            "window": WINDOW,
            "patch_len": PATCH_LEN,
            "stride": STRIDE,
            "feature_names": bundle.feature_names,
        },
        model_path,
    )

    with (artifacts / "patchtst_scaler.json").open("w", encoding="utf-8") as f:
        json.dump(
            {
                "mean": bundle.scaler.mean_.tolist(),
                "scale": bundle.scaler.scale_.tolist(),
                "feature_names": bundle.feature_names,
            },
            f,
            indent=2,
        )

    with (artifacts / "patchtst_metrics.json").open("w", encoding="utf-8") as f:
        json.dump({"best_val_acc": best_acc, "report": report}, f, indent=2)

    print(f"Saved model: {model_path}")
    print(f"Best validation accuracy: {best_acc:.4f}")


if __name__ == "__main__":
    set_seed(SEED)
    dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {dev}")
    train(dev)
