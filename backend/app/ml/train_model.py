"""
Synthetic Port Turnaround ML Trainer (XGBoost + Scikit-Learn).
NOTE: Trained on synthetic maritime turnaround data for demonstration purposes.
Model accuracy metrics reflect synthetic validation splits only and do NOT represent
verified live port performance.
"""

import json
import os
import pickle
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "berth_turnaround_model.pkl"
METRICS_PATH = ARTIFACT_DIR / "model_metrics.json"

FEATURE_COLUMNS = [
    "cargo_handling_hours",
    "vessel_dwt_k",
    "vessel_draught_m",
    "wave_height_m",
    "wind_speed_knots",
    "port_congestion_ratio",
    "reported_delay_hours",
    "maintenance_flag",
    "restriction_flag",
    "historical_avg_turnaround_h",
]


def generate_synthetic_dataset(n_samples: int = 1800, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    cargo_handling_hours = rng.uniform(8.0, 42.0, n_samples)
    vessel_dwt_k = rng.uniform(8.0, 65.0, n_samples)
    vessel_draught_m = rng.uniform(5.5, 13.5, n_samples)
    wave_height_m = rng.gamma(shape=2.0, scale=0.65, size=n_samples)
    wind_speed_knots = rng.normal(loc=13.5, scale=5.5, size=n_samples).clip(2.0, 38.0)
    port_congestion_ratio = rng.uniform(0.15, 1.0, n_samples)
    reported_delay_hours = rng.exponential(scale=1.6, size=n_samples).clip(0.0, 14.0)
    maintenance_flag = rng.binomial(1, 0.08, n_samples)
    restriction_flag = rng.binomial(1, 0.07, n_samples)
    historical_avg_turnaround_h = cargo_handling_hours * rng.uniform(0.92, 1.18, n_samples) + 2.5

    # Realistic non-linear port turnaround & weather/restriction delay model
    weather_penalty = np.where(wave_height_m > 2.2, (wave_height_m - 2.0) * 3.8, wave_height_m * 0.45)
    wind_penalty = np.where(wind_speed_knots > 22.0, (wind_speed_knots - 20.0) * 0.42, 0.0)
    congestion_penalty = (port_congestion_ratio ** 1.4) * 3.2
    maintenance_penalty = maintenance_flag * rng.uniform(8.0, 18.0, n_samples)
    restriction_penalty = restriction_flag * rng.uniform(6.0, 22.0, n_samples)
    noise = rng.normal(0.0, 1.25, n_samples)

    total_turnaround_hours = (
        0.55 * cargo_handling_hours
        + 0.42 * historical_avg_turnaround_h
        + 0.03 * vessel_dwt_k
        + weather_penalty
        + wind_penalty
        + congestion_penalty
        + reported_delay_hours * 1.05
        + maintenance_penalty
        + restriction_penalty
        + noise
    ).clip(4.0, 96.0)

    df = pd.DataFrame(
        {
            "cargo_handling_hours": cargo_handling_hours,
            "vessel_dwt_k": vessel_dwt_k,
            "vessel_draught_m": vessel_draught_m,
            "wave_height_m": wave_height_m,
            "wind_speed_knots": wind_speed_knots,
            "port_congestion_ratio": port_congestion_ratio,
            "reported_delay_hours": reported_delay_hours,
            "maintenance_flag": maintenance_flag,
            "restriction_flag": restriction_flag,
            "historical_avg_turnaround_h": historical_avg_turnaround_h,
            "total_turnaround_hours": total_turnaround_hours,
        }
    )
    return df


def train_and_save_model() -> Tuple[XGBRegressor, Dict]:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_dataset()
    X = df[FEATURE_COLUMNS]
    y = df["total_turnaround_hours"]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    model = XGBRegressor(
        n_estimators=160,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.88,
        colsample_bytree=0.9,
        random_state=42,
        n_jobs=2,
    )
    model.fit(X_train, y_train)

    preds = model.predict(X_test)
    mae = float(mean_absolute_error(y_test, preds))
    rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
    r2 = float(r2_score(y_test, preds))

    importances = {
        col: round(float(imp), 4)
        for col, imp in zip(FEATURE_COLUMNS, model.feature_importances_)
    }

    metrics = {
        "model_name": "XGBoost-Synthetic-PortTurnaround-v1",
        "is_synthetic": True,
        "dataset_samples": len(df),
        "validation_split": 0.2,
        "mae_hours": round(mae, 3),
        "rmse_hours": round(rmse, 3),
        "r2_score": round(r2, 4),
        "feature_importances": importances,
        "disclaimer": (
            "Model trained and validated on synthetic demonstration data. "
            "Metrics do not represent actual historical port performance."
        ),
    }

    with open(MODEL_PATH, "wb") as f:
        pickle.dump(model, f)
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return model, metrics


if __name__ == "__main__":
    _, m = train_and_save_model()
    print(json.dumps(m, indent=2))
