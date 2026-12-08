import json
import pickle
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

import pandas as pd

from .train_model import FEATURE_COLUMNS, METRICS_PATH, MODEL_PATH, train_and_save_model

_cached_model = None
_cached_metrics = None


def get_model_and_metrics():
    global _cached_model, _cached_metrics
    if _cached_model is not None and _cached_metrics is not None:
        return _cached_model, _cached_metrics

    if MODEL_PATH.exists() and METRICS_PATH.exists():
        with open(MODEL_PATH, "rb") as f:
            _cached_model = pickle.load(f)
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            _cached_metrics = json.load(f)
    else:
        _cached_model, _cached_metrics = train_and_save_model()

    return _cached_model, _cached_metrics


def predict_berth_release(
    *,
    reference_time: Optional[datetime],
    arrival_time: Optional[datetime],
    cargo_handling_hours: float,
    vessel_dwt_k: float,
    vessel_draught_m: float,
    wave_height_m: float,
    wind_speed_knots: float,
    port_congestion_ratio: float,
    reported_delay_hours: float,
    maintenance_flag: int,
    restriction_flag: int,
    historical_avg_turnaround_h: float,
    berth_operational_status: str,
) -> Dict:
    model, metrics = get_model_and_metrics()
    now = reference_time or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    if arrival_time is not None and arrival_time.tzinfo is None:
        arrival_time = arrival_time.replace(tzinfo=timezone.utc)

    row = pd.DataFrame(
        [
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
            }
        ]
    )[FEATURE_COLUMNS]

    predicted_total_hours = float(model.predict(row)[0])
    predicted_total_hours = max(2.0, min(72.0, predicted_total_hours))

    base_start = arrival_time or now
    if berth_operational_status == "Available" and arrival_time is None and restriction_flag == 0 and maintenance_flag == 0:
        predicted_release = now
        estimated_delay = 0.0
        uncertainty_hours = 0.5
        confidence = 91.0
    else:
        predicted_release = base_start + timedelta(hours=predicted_total_hours)
        if predicted_release < now:
            predicted_release = now + timedelta(hours=max(1.5, reported_delay_hours + 1.0))

        baseline_release = base_start + timedelta(hours=cargo_handling_hours)
        estimated_delay = round(max(0.0, (predicted_release - baseline_release).total_seconds() / 3600.0), 2)

        # Uncertainty widens with weather, restrictions, and prediction horizon
        horizon_h = max(0.0, (predicted_release - now).total_seconds() / 3600.0)
        uncertainty_hours = round(
            min(
                6.0,
                0.85
                + 0.03 * horizon_h
                + (0.8 if wave_height_m > 2.0 else 0.0)
                + (1.2 if restriction_flag or maintenance_flag else 0.0),
            ),
            2,
        )
        confidence = round(
            max(
                52.0,
                min(
                    93.0,
                    89.0
                    - 0.25 * horizon_h
                    - max(0.0, wave_height_m - 1.5) * 4.0
                    - (8.0 if restriction_flag else 0.0)
                    - (5.0 if reported_delay_hours > 2.0 else 0.0),
                ),
            ),
            1,
        )

    window_start = predicted_release - timedelta(hours=uncertainty_hours * 0.45)
    window_end = predicted_release + timedelta(hours=uncertainty_hours * 0.75)

    factors: List[Dict] = [
        {
            "factor": "Cargo handling progress",
            "impact_hours": round(cargo_handling_hours * 0.55, 2),
            "weight_pct": 38,
            "detail": f"Estimated {cargo_handling_hours:.1f}h cargo operations window",
        },
        {
            "factor": "Historical turnaround duration",
            "impact_hours": round(historical_avg_turnaround_h * 0.42, 2),
            "weight_pct": 26,
            "detail": f"Historical baseline {historical_avg_turnaround_h:.1f}h for vessel class",
        },
        {
            "factor": "Weather conditions",
            "impact_hours": round(max(0.0, (wave_height_m - 1.2) * 1.8 + max(0.0, wind_speed_knots - 18) * 0.25), 2),
            "weight_pct": 19,
            "detail": f"Wave {wave_height_m:.1f}m / Wind {wind_speed_knots:.0f} kn",
        },
        {
            "factor": "Operational restrictions & delays",
            "impact_hours": round(reported_delay_hours + (8.0 if restriction_flag else 0.0) + (10.0 if maintenance_flag else 0.0), 2),
            "weight_pct": 17,
            "detail": (
                "Active restriction/maintenance penalty applied"
                if (restriction_flag or maintenance_flag)
                else f"Reported delay {reported_delay_hours:.1f}h"
            ),
        },
    ]

    return {
        "predicted_release_time": predicted_release,
        "window_start": window_start,
        "window_end": window_end,
        "confidence_score": confidence,
        "estimated_delay_hours": estimated_delay,
        "uncertainty_hours": uncertainty_hours,
        "contributing_factors": factors,
        "model_name": metrics["model_name"],
        "is_synthetic_model": True,
        "disclaimer": metrics["disclaimer"],
    }
