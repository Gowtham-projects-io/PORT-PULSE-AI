from datetime import datetime, timezone
from typing import Dict, Optional

from sqlalchemy.orm import Session

from ..models import (
    Berth,
    BerthAssignment,
    OperationalRestriction,
    PortEvent,
    Vessel,
)
from .notification_service import create_alert
from .prediction_service import compute_and_store_berth_predictions


def sync_berth_operational_state(db: Session, berth: Berth) -> Berth:
    """
    Maintain strict separation between physical status (Empty/Occupied)
    and operational status (Available/Occupied/Reserved/Maintenance/Temporarily Unavailable).
    An empty berth with an active restriction or maintenance is NOT operationally available.
    """
    active_restr = (
        db.query(OperationalRestriction)
        .filter(
            OperationalRestriction.berth_id == berth.id,
            OperationalRestriction.is_active == True,  # noqa: E712
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    all_assigns = (
        db.query(BerthAssignment)
        .filter(BerthAssignment.berth_id == berth.id)
        .all()
    )
    active_assign = None
    for a in all_assigns:
        if a.status == "Active":
            active_assign = a
            break
        if a.status == "Delayed":
            arr = a.arrival_time if a.arrival_time.tzinfo else a.arrival_time.replace(tzinfo=timezone.utc)
            if arr <= now:
                active_assign = a
                break
    reserved_assign = next((a for a in all_assigns if a.status == "Scheduled"), None)

    berth.physical_status = "Occupied" if active_assign else "Empty"

    if active_restr:
        berth.operational_status = (
            "Maintenance"
            if active_restr.category == "Berth Maintenance"
            else "Temporarily Unavailable"
        )
    elif active_assign:
        berth.operational_status = "Occupied"
    elif berth.operational_status == "Maintenance":
        pass
    elif reserved_assign:
        berth.operational_status = "Reserved"
    else:
        berth.operational_status = "Available"

    db.commit()
    db.refresh(berth)
    return berth


def activate_restriction_cascade(
    db: Session,
    *,
    restriction: OperationalRestriction,
    actor: str,
) -> Dict:
    """
    Cascading workflow when an operational restriction becomes active:
    1. Mark affected berth(s) operationally unavailable
    2. Recalculate berth availability predictions
    3. Update incoming vessel scheduling / flag delayed assignments
    4. Generate operational alert
    5. Log PortEvent so digital twin & congestion reflect immediately
    """
    affected_berths = []
    if restriction.berth_id:
        b = db.query(Berth).filter(Berth.id == restriction.berth_id).first()
        if b:
            affected_berths.append(b)
    else:
        affected_berths = db.query(Berth).filter(Berth.port_code == restriction.port_code).all()

    for b in affected_berths:
        b.operational_status = (
            "Maintenance"
            if restriction.category == "Berth Maintenance"
            else "Temporarily Unavailable"
        )
        # Flag scheduled incoming assignments on this berth as Delayed
        scheduled = (
            db.query(BerthAssignment)
            .filter(
                BerthAssignment.berth_id == b.id,
                BerthAssignment.status == "Scheduled",
            )
            .all()
        )
        for assign in scheduled:
            assign.status = "Delayed"
            assign.delay_hours = max(assign.delay_hours, 4.0)
            assign.delay_reason = f"Restriction: {restriction.title}"
            if assign.vessel_id:
                v = db.query(Vessel).filter(Vessel.id == assign.vessel_id).first()
                if v and v.operational_status == "Approaching":
                    v.operational_status = "Waiting"

    db.add(
        PortEvent(
            port_code=restriction.port_code,
            berth_id=restriction.berth_id,
            event_type="Restriction",
            description=f"Activated {restriction.category}: {restriction.title}",
            impact_hours=6.0,
            created_by=actor,
            data_source="MANUAL",
        )
    )
    db.commit()

    predictions = compute_and_store_berth_predictions(db)
    berth_label = ", ".join(b.berth_code for b in affected_berths) or restriction.port_code
    alert = create_alert(
        db,
        severity=restriction.severity,
        category="OperationalRestriction",
        affected_berth=berth_label,
        reason=f"{restriction.category} active ({restriction.title}): {restriction.reason}",
        source=f"Restriction Manager ({actor})",
        recommended_review="Review affected berth schedule, notify approaching vessels for JIT speed adjustment.",
        data_source="MANUAL",
    )

    return {
        "affected_berths": [b.berth_code for b in affected_berths],
        "recalculated_predictions": len(predictions),
        "alert_code": alert.alert_code,
    }
