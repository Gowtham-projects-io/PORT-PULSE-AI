from datetime import datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ..ml.predict import predict_berth_release
from ..models import (
    Berth,
    BerthAssignment,
    BerthPrediction,
    HistoricalVesselMovement,
    OperationalRestriction,
    Vessel,
    WeatherRecord,
)


def compute_and_store_berth_predictions(
    db: Session,
    berth_id: Optional[int] = None,
    weather_override: Optional[Dict] = None,
    extra_delay_hours: float = 0.0,
) -> List[BerthPrediction]:
    now = datetime.now(timezone.utc)
    berths_q = db.query(Berth)
    if berth_id is not None:
        berths_q = berths_q.filter(Berth.id == berth_id)
    berths = berths_q.all()

    latest_weather = (
        db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
    )
    wave_height = (
        weather_override.get("wave_height_m")
        if weather_override and "wave_height_m" in weather_override
        else (latest_weather.wave_height_m if latest_weather else 1.2)
    )
    wind_speed = (
        weather_override.get("wind_speed_knots")
        if weather_override and "wind_speed_knots" in weather_override
        else (latest_weather.wind_speed_knots if latest_weather else 13.0)
    )

    all_berths = db.query(Berth).all()
    occupied_count = sum(1 for b in all_berths if b.physical_status == "Occupied")
    congestion_ratio = occupied_count / max(1, len(all_berths))

    hist_rows = db.query(HistoricalVesselMovement).all()
    hist_avg = (
        sum(h.turnaround_hours for h in hist_rows) / len(hist_rows)
        if hist_rows
        else 20.0
    )

    results: List[BerthPrediction] = []
    for berth in berths:
        active_assignment = (
            db.query(BerthAssignment)
            .filter(
                BerthAssignment.berth_id == berth.id,
                BerthAssignment.status.in_(["Active", "Delayed", "Scheduled"]),
            )
            .order_by(BerthAssignment.arrival_time.asc())
            .first()
        )
        active_restrictions = (
            db.query(OperationalRestriction)
            .filter(
                OperationalRestriction.berth_id == berth.id,
                OperationalRestriction.is_active == True,  # noqa: E712
            )
            .all()
        )

        vessel: Optional[Vessel] = None
        if active_assignment and active_assignment.vessel_id:
            vessel = db.query(Vessel).filter(Vessel.id == active_assignment.vessel_id).first()

        maintenance_flag = 1 if berth.operational_status == "Maintenance" else 0
        restriction_flag = (
            1
            if (active_restrictions or berth.operational_status == "Temporarily Unavailable")
            else 0
        )

        cargo_hours = active_assignment.cargo_handling_hours if active_assignment else 0.0
        reported_delay = (
            (active_assignment.delay_hours if active_assignment else 0.0) + extra_delay_hours
        )
        arrival_time = active_assignment.arrival_time if active_assignment else None
        if arrival_time is not None and arrival_time.tzinfo is None:
            arrival_time = arrival_time.replace(tzinfo=timezone.utc)

        # If restriction has an explicit end_time in the future, factor its remaining duration
        if active_restrictions:
            max_end = max(
                (r.end_time.replace(tzinfo=timezone.utc) if r.end_time.tzinfo is None else r.end_time)
                for r in active_restrictions
            )
            rem_restr_h = max(0.0, (max_end - now).total_seconds() / 3600.0)
            reported_delay = max(reported_delay, min(48.0, rem_restr_h * 0.45))

        pred_data = predict_berth_release(
            reference_time=now,
            arrival_time=arrival_time,
            cargo_handling_hours=max(4.0, cargo_hours) if (active_assignment or restriction_flag or maintenance_flag) else 0.0,
            vessel_dwt_k=(vessel.dwt / 1000.0) if vessel else 24.0,
            vessel_draught_m=vessel.draught_m if vessel else 8.8,
            wave_height_m=wave_height,
            wind_speed_knots=wind_speed,
            port_congestion_ratio=congestion_ratio,
            reported_delay_hours=reported_delay,
            maintenance_flag=maintenance_flag,
            restriction_flag=restriction_flag,
            historical_avg_turnaround_h=hist_avg,
            berth_operational_status=berth.operational_status,
        )

        # Ensure prediction respects active restriction end_time lower bound
        if active_restrictions:
            max_end = max(
                (r.end_time.replace(tzinfo=timezone.utc) if r.end_time.tzinfo is None else r.end_time)
                for r in active_restrictions
            )
            rel_t = pred_data["predicted_release_time"]
            if rel_t.tzinfo is None:
                rel_t = rel_t.replace(tzinfo=timezone.utc)
            if rel_t < max_end:
                delta_h = (max_end - rel_t).total_seconds() / 3600.0
                pred_data["predicted_release_time"] = max_end
                pred_data["window_start"] = max_end
                pred_data["window_end"] = max_end + (pred_data["window_end"] - pred_data["window_start"])
                pred_data["estimated_delay_hours"] = round(pred_data["estimated_delay_hours"] + delta_h, 2)

        freshness = "Fresh (< 5 min)" if latest_weather else "Synthetic baseline"
        bp = BerthPrediction(
            berth_id=berth.id,
            predicted_release_time=pred_data["predicted_release_time"],
            window_start=pred_data["window_start"],
            window_end=pred_data["window_end"],
            confidence_score=pred_data["confidence_score"],
            estimated_delay_hours=pred_data["estimated_delay_hours"],
            uncertainty_hours=pred_data["uncertainty_hours"],
            contributing_factors=pred_data["contributing_factors"],
            model_name=pred_data["model_name"],
            is_synthetic_model=True,
            data_freshness=freshness,
        )
        db.add(bp)
        results.append(bp)

    db.commit()
    for bp in results:
        db.refresh(bp)
    return results
