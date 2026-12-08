import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Alert,
    Berth,
    BerthPrediction,
    FuelEstimate,
    HistoricalVesselMovement,
    OperationalRestriction,
    User,
    Vessel,
)
from ..utils.security import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Congestion"])


@router.get("/overview")
def get_executive_overview(db: Session = Depends(get_db)):
    vessels = db.query(Vessel).all()
    berths = db.query(Berth).all()
    hist = db.query(HistoricalVesselMovement).order_by(HistoricalVesselMovement.arrived_at.asc()).all()
    fuel_est = db.query(FuelEstimate).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc()).limit(6).all()
    active_restr = (
        db.query(OperationalRestriction)
        .filter(OperationalRestriction.is_active == True)  # noqa: E712
        .count()
    )

    approaching = sum(1 for v in vessels if v.operational_status in ("Approaching", "Sailing"))
    at_anchorage = sum(1 for v in vessels if v.operational_status in ("Anchored", "Waiting"))
    occupied_berths = sum(1 for b in berths if b.physical_status == "Occupied")
    available_berths = sum(1 for b in berths if b.operational_status == "Available")

    avg_wait = (
        round(sum(h.anchorage_wait_hours for h in hist) / len(hist), 2) if hist else 3.8
    )
    avg_turnaround = (
        round(sum(h.turnaround_hours for h in hist) / len(hist), 2) if hist else 19.2
    )
    total_fuel_saved = round(sum(f.fuel_saved_tonnes for f in fuel_est), 2)
    total_co2_avoided = round(sum(f.co2_avoided_tonnes for f in fuel_est), 2)
    total_fuel_consumed = round(sum(f.optimized_fuel_tonnes for f in fuel_est), 2)
    total_co2_emitted = round(total_fuel_consumed * 3.114, 2)
    wait_hours_saved = round(sum(f.waiting_reduced_hours for f in fuel_est), 1)

    occupancy_pct = round((occupied_berths / max(1, len(berths))) * 100.0, 1)
    congestion_level = "LOW"
    if at_anchorage >= 3 or (occupancy_pct >= 85 and available_berths == 0):
        congestion_level = "HIGH"
    elif at_anchorage >= 1 or occupancy_pct >= 50:
        congestion_level = "MODERATE"

    # Build time series for charts
    daily_trend = []
    for h in hist[-14:]:
        daily_trend.append(
            {
                "date": h.arrived_at.strftime("%b %d"),
                "vessel": h.vessel_name,
                "anchorage_wait_h": h.anchorage_wait_hours,
                "turnaround_h": h.turnaround_hours,
                "fuel_tonnes": h.fuel_used_tonnes,
                "co2_tonnes": h.co2_tonnes,
                "predicted_vs_actual_err_h": round(
                    abs((h.actual_berth_ready_at - h.predicted_berth_ready_at).total_seconds() / 3600.0),
                    2,
                )
                if (h.actual_berth_ready_at and h.predicted_berth_ready_at)
                else 0.6,
            }
        )

    # 24h, 48h, 72h congestion outlook
    preds = db.query(BerthPrediction).order_by(BerthPrediction.created_at.desc()).limit(len(berths)).all()
    avg_delay = round(sum(p.estimated_delay_hours for p in preds) / max(1, len(preds)), 2) if preds else 1.2

    return {
        "kpis": {
            "total_monitored_vessels": len(vessels),
            "approaching_vessels": approaching,
            "vessels_at_anchorage": at_anchorage,
            "occupied_berths": occupied_berths,
            "available_berths": available_berths,
            "total_berths": len(berths),
            "avg_anchorage_wait_hours": avg_wait,
            "avg_turnaround_hours": avg_turnaround,
            "predicted_fuel_savings_tonnes": total_fuel_saved,
            "estimated_co2_reduction_tonnes": total_co2_avoided,
            "estimated_fuel_consumed_tonnes": total_fuel_consumed,
            "estimated_co2_emitted_tonnes": total_co2_emitted,
            "anchorage_wait_reduced_hours": wait_hours_saved,
            "berth_occupancy_pct": occupancy_pct,
            "active_restrictions": active_restr,
            "congestion_level": congestion_level,
        },
        "congestion_forecasts": {
            "24h": {
                "level": congestion_level,
                "expected_arrivals": approaching,
                "projected_wait_hours": round(avg_wait + avg_delay * 0.4, 1),
            },
            "48h": {
                "level": "MODERATE" if approaching >= 2 else "LOW",
                "expected_arrivals": max(2, approaching),
                "projected_wait_hours": round(max(1.2, avg_wait * 0.75 + avg_delay * 0.25), 1),
            },
            "72h": {
                "level": "LOW" if available_berths > 0 else "MODERATE",
                "expected_arrivals": max(3, approaching + 1),
                "projected_wait_hours": round(max(0.8, avg_wait * 0.55), 1),
            },
        },
        "daily_trend": daily_trend,
        "recent_alerts": [
            {
                "id": a.id,
                "alert_code": a.alert_code,
                "severity": a.severity,
                "category": a.category,
                "affected_vessel": a.affected_vessel,
                "affected_berth": a.affected_berth,
                "reason": a.reason,
                "created_at": a.created_at.isoformat(),
                "data_source": a.data_source,
            }
            for a in alerts
        ],
        "data_labels": {
            "vessel_telemetry": "SIMULATED",
            "historical_trends": "HISTORICAL",
            "fuel_and_co2": "ESTIMATED (SIMULATED)",
        },
    }


@router.get("/historical")
def get_historical_analytics(
    port_code: Optional[str] = None,
    days: int = 14,
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    q = db.query(HistoricalVesselMovement).filter(HistoricalVesselMovement.arrived_at >= since)
    if port_code and port_code != "ALL":
        q = q.filter(HistoricalVesselMovement.port_code == port_code)
    rows = q.order_by(HistoricalVesselMovement.arrived_at.asc()).all()

    return {
        "data_source": "HISTORICAL (DEMONSTRATION DATASET)",
        "count": len(rows),
        "summary": {
            "avg_waiting_hours": round(sum(r.anchorage_wait_hours for r in rows) / max(1, len(rows)), 2),
            "avg_turnaround_hours": round(sum(r.turnaround_hours for r in rows) / max(1, len(rows)), 2),
            "total_fuel_tonnes": round(sum(r.fuel_used_tonnes for r in rows), 2),
            "total_co2_tonnes": round(sum(r.co2_tonnes for r in rows), 2),
        },
        "items": [
            {
                "id": r.id,
                "vessel_name": r.vessel_name,
                "port_code": r.port_code,
                "berth_code": r.berth_code,
                "arrived_at": r.arrived_at.isoformat(),
                "berthed_at": r.berthed_at.isoformat(),
                "departed_at": r.departed_at.isoformat(),
                "anchorage_wait_hours": r.anchorage_wait_hours,
                "turnaround_hours": r.turnaround_hours,
                "predicted_berth_ready_at": r.predicted_berth_ready_at.isoformat() if r.predicted_berth_ready_at else None,
                "actual_berth_ready_at": r.actual_berth_ready_at.isoformat() if r.actual_berth_ready_at else None,
                "fuel_used_tonnes": r.fuel_used_tonnes,
                "co2_tonnes": r.co2_tonnes,
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }


def _safe_csv_cell(value) -> object:
    """Neutralize leading spreadsheet formula characters (=, +, -, @) to prevent CSV injection."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


@router.get("/export/csv")
def export_historical_csv(
    port_code: Optional[str] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(HistoricalVesselMovement)
    if port_code and port_code != "ALL":
        q = q.filter(HistoricalVesselMovement.port_code == port_code)
    rows = q.order_by(HistoricalVesselMovement.arrived_at.asc()).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "ID",
            "Vessel Name",
            "Port Code",
            "Berth Code",
            "Arrived At",
            "Berthed At",
            "Departed At",
            "Anchorage Wait (h)",
            "Turnaround (h)",
            "Estimated Fuel (t)",
            "Estimated CO2 (t)",
            "Data Source",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.id,
                _safe_csv_cell(r.vessel_name),
                _safe_csv_cell(r.port_code),
                _safe_csv_cell(r.berth_code),
                r.arrived_at.isoformat(),
                r.berthed_at.isoformat(),
                r.departed_at.isoformat(),
                r.anchorage_wait_hours,
                r.turnaround_hours,
                r.fuel_used_tonnes,
                r.co2_tonnes,
                _safe_csv_cell(r.data_source),
            ]
        )

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=port_pulse_report.csv"},
    )
