from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import (
    Berth,
    BerthAssignment,
    BerthPrediction,
    OperationalRestriction,
    PortEvent,
    User,
    Vessel,
)
from ..schemas import BerthAssignRequest, BerthCreate, BerthDelayRequest, BerthUpdate
from ..services.berth_service import sync_berth_operational_state
from ..services.notification_service import create_alert
from ..services.prediction_service import compute_and_store_berth_predictions
from ..utils.security import require_roles

router = APIRouter(prefix="/api/berths", tags=["Berths"])


def _serialize_berth(b: Berth, db: Session) -> dict:
    assignments = sorted(b.assignments, key=lambda a: a.arrival_time)
    active_assign = next((a for a in assignments if a.status in ("Active", "Delayed")), None)
    latest_pred = max(b.predictions, key=lambda p: p.created_at, default=None)
    active_restr = [r for r in b.restrictions if r.is_active]

    return {
        "id": b.id,
        "port_code": b.port_code,
        "port_name": b.port_name,
        "berth_code": b.berth_code,
        "name": b.name,
        "terminal": b.terminal,
        "max_length_m": b.max_length_m,
        "max_draught_m": b.max_draught_m,
        "cranes_count": b.cranes_count,
        "latitude": b.latitude,
        "longitude": b.longitude,
        "physical_status": b.physical_status,
        "operational_status": b.operational_status,
        "is_prototype_assumption": b.is_prototype_assumption,
        "notes": b.notes,
        "current_assignment": {
            "id": active_assign.id,
            "vessel_id": active_assign.vessel_id,
            "vessel_name": active_assign.vessel_name_snapshot,
            "arrival_time": active_assign.arrival_time.isoformat(),
            "expected_departure": active_assign.expected_departure.isoformat(),
            "cargo_type": active_assign.cargo_type,
            "cargo_handling_hours": active_assign.cargo_handling_hours,
            "delay_hours": active_assign.delay_hours,
            "delay_reason": active_assign.delay_reason,
            "status": active_assign.status,
        }
        if active_assign
        else None,
        "schedule": [
            {
                "id": a.id,
                "vessel_id": a.vessel_id,
                "vessel_name": a.vessel_name_snapshot,
                "status": a.status,
                "arrival_time": a.arrival_time.isoformat(),
                "expected_departure": a.expected_departure.isoformat(),
                "cargo_type": a.cargo_type,
                "cargo_handling_hours": a.cargo_handling_hours,
                "delay_hours": a.delay_hours,
                "delay_reason": a.delay_reason,
                "data_source": a.data_source,
            }
            for a in assignments
        ],
        "active_restrictions": [
            {
                "id": r.id,
                "title": r.title,
                "category": r.category,
                "severity": r.severity,
                "reason": r.reason,
                "end_time": r.end_time.isoformat(),
            }
            for r in active_restr
        ],
        "latest_prediction": {
            "predicted_release_time": latest_pred.predicted_release_time.isoformat(),
            "window_start": latest_pred.window_start.isoformat(),
            "window_end": latest_pred.window_end.isoformat(),
            "confidence_score": latest_pred.confidence_score,
            "estimated_delay_hours": latest_pred.estimated_delay_hours,
            "uncertainty_hours": latest_pred.uncertainty_hours,
            "contributing_factors": latest_pred.contributing_factors,
            "is_synthetic_model": latest_pred.is_synthetic_model,
            "data_freshness": latest_pred.data_freshness,
        }
        if latest_pred
        else None,
    }


@router.get("")
def list_berths(port_code: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Berth).options(
        selectinload(Berth.assignments),
        selectinload(Berth.predictions),
        selectinload(Berth.restrictions),
    )
    if port_code:
        q = q.filter(Berth.port_code == port_code)
    berths = q.order_by(Berth.berth_code.asc()).all()
    items = [_serialize_berth(b, db) for b in berths]
    return {
        "prototype_notice": (
            "Cuddalore Port is configured with 2 demonstration berth slots as an initial prototype "
            "assumption, not confirmation of current operational berth availability."
        ),
        "summary": {
            "total_berths": len(berths),
            "occupied_berths": sum(1 for b in berths if b.physical_status == "Occupied"),
            "available_berths": sum(1 for b in berths if b.operational_status == "Available"),
            "maintenance_berths": sum(1 for b in berths if b.operational_status == "Maintenance"),
            "unavailable_berths": sum(
                1 for b in berths if b.operational_status in ("Maintenance", "Temporarily Unavailable")
            ),
        },
        "items": items,
    }


@router.get("/{berth_id}")
def get_berth(berth_id: int, db: Session = Depends(get_db)):
    b = db.query(Berth).filter(Berth.id == berth_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Berth not found")
    return _serialize_berth(b, db)


@router.post("")
def create_berth(
    payload: BerthCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator", "port_operator"])),
):
    if db.query(Berth).filter(Berth.berth_code == payload.berth_code).first():
        raise HTTPException(status_code=400, detail="Berth code already exists")
    b = Berth(**payload.model_dump(), geom_wkt=f"POINT({payload.longitude} {payload.latitude})")
    db.add(b)
    db.commit()
    db.refresh(b)
    compute_and_store_berth_predictions(db, berth_id=b.id)
    return _serialize_berth(b, db)


@router.put("/{berth_id}")
def update_berth(
    berth_id: int,
    payload: BerthUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    b = db.query(Berth).filter(Berth.id == berth_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Berth not found")

    for k, val in payload.model_dump(exclude_unset=True).items():
        setattr(b, k, val)
    db.add(
        PortEvent(
            port_code=b.port_code,
            berth_id=b.id,
            event_type="BerthUpdate",
            description=f"Berth {b.berth_code} updated to {b.operational_status} (Physical: {b.physical_status}).",
            created_by=current_user.full_name,
            data_source="MANUAL",
        )
    )
    db.commit()
    sync_berth_operational_state(db, b)
    compute_and_store_berth_predictions(db, berth_id=b.id)
    return _serialize_berth(b, db)


@router.post("/{berth_id}/assign")
def assign_vessel_to_berth(
    berth_id: int,
    payload: BerthAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    b = db.query(Berth).filter(Berth.id == berth_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Berth not found")
    if b.operational_status in ("Maintenance", "Temporarily Unavailable"):
        raise HTTPException(
            status_code=400,
            detail=f"Berth {b.berth_code} is operationally {b.operational_status} and cannot accept assignments.",
        )

    vessel_name = payload.vessel_name or "Assigned Vessel"
    vessel = None
    if payload.vessel_id:
        vessel = db.query(Vessel).filter(Vessel.id == payload.vessel_id).first()
        if vessel:
            vessel_name = vessel.name

    now = datetime.now(timezone.utc)
    arr = payload.arrival_time if payload.arrival_time.tzinfo else payload.arrival_time.replace(tzinfo=timezone.utc)
    status = "Active" if arr <= now else "Scheduled"

    assign = BerthAssignment(
        berth_id=b.id,
        vessel_id=vessel.id if vessel else None,
        vessel_name_snapshot=vessel_name,
        status=status,
        arrival_time=arr,
        expected_departure=payload.expected_departure,
        cargo_type=payload.cargo_type,
        cargo_handling_hours=payload.cargo_handling_hours,
        delay_hours=payload.delay_hours,
        delay_reason=payload.delay_reason,
        data_source="MANUAL",
    )
    db.add(assign)
    if vessel and status == "Active":
        vessel.operational_status = "Berthed"
        vessel.latitude = b.latitude
        vessel.longitude = b.longitude
        vessel.speed_knots = 0.0

    db.add(
        PortEvent(
            port_code=b.port_code,
            berth_id=b.id,
            vessel_id=vessel.id if vessel else None,
            event_type="BerthUpdate",
            description=f"Assigned {vessel_name} to {b.berth_code} ({status}).",
            created_by=current_user.full_name,
            data_source="MANUAL",
        )
    )
    db.commit()
    sync_berth_operational_state(db, b)
    compute_and_store_berth_predictions(db, berth_id=b.id)
    return _serialize_berth(b, db)


@router.post("/{berth_id}/delay")
def log_berth_delay(
    berth_id: int,
    payload: BerthDelayRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    b = db.query(Berth).filter(Berth.id == berth_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Berth not found")

    q = db.query(BerthAssignment).filter(BerthAssignment.berth_id == b.id)
    if payload.assignment_id:
        assign = q.filter(BerthAssignment.id == payload.assignment_id).first()
    else:
        assign = q.filter(BerthAssignment.status.in_(["Active", "Delayed", "Scheduled"])).first()

    if not assign:
        raise HTTPException(status_code=404, detail="No active/scheduled assignment on this berth")

    assign.delay_hours = round(assign.delay_hours + payload.extra_delay_hours, 2)
    assign.delay_reason = payload.reason
    assign.status = "Delayed"
    if payload.new_expected_departure:
        assign.expected_departure = payload.new_expected_departure

    db.add(
        PortEvent(
            port_code=b.port_code,
            berth_id=b.id,
            vessel_id=assign.vessel_id,
            event_type="CargoDelay",
            description=f"Delay +{payload.extra_delay_hours}h on {b.berth_code}: {payload.reason}",
            impact_hours=payload.extra_delay_hours,
            created_by=current_user.full_name,
            data_source="MANUAL",
        )
    )
    db.commit()
    compute_and_store_berth_predictions(db, berth_id=b.id)
    create_alert(
        db,
        severity="HIGH" if payload.extra_delay_hours >= 4 else "MODERATE",
        category="BerthDelay",
        affected_vessel=assign.vessel_name_snapshot,
        affected_berth=b.berth_code,
        reason=f"Cargo delay of +{payload.extra_delay_hours}h logged: {payload.reason}",
        source=f"Port Operator ({current_user.full_name})",
        recommended_review="Recalculate JIT approach speeds for queued vessels.",
        data_source="MANUAL",
    )
    return _serialize_berth(b, db)
