from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Berth, BerthAssignment, OperationalRestriction, PortEvent, User
from ..schemas import RestrictionCreate
from ..services.berth_service import activate_restriction_cascade, sync_berth_operational_state
from ..services.prediction_service import compute_and_store_berth_predictions
from ..utils.security import require_roles

router = APIRouter(prefix="/api/restrictions", tags=["Operational & Naval Restrictions"])


@router.get("")
def list_restrictions(active_only: bool = False, db: Session = Depends(get_db)):
    q = db.query(OperationalRestriction)
    if active_only:
        q = q.filter(OperationalRestriction.is_active == True)  # noqa: E712
    items = q.order_by(OperationalRestriction.created_at.desc()).all()
    out = []
    for r in items:
        berth = db.query(Berth).filter(Berth.id == r.berth_id).first() if r.berth_id else None
        out.append(
            {
                "id": r.id,
                "port_code": r.port_code,
                "berth_id": r.berth_id,
                "berth_code": berth.berth_code if berth else "PORT-WIDE",
                "title": r.title,
                "category": r.category,
                "severity": r.severity,
                "reason": r.reason,
                "start_time": r.start_time.isoformat(),
                "end_time": r.end_time.isoformat(),
                "is_active": r.is_active,
                "entered_by": r.entered_by,
                "data_source": r.data_source,
                "created_at": r.created_at.isoformat(),
            }
        )
    return {
        "notice": (
            "Operational restrictions are manually entered by authorized operators. "
            "PORT PULSE does not predict classified naval movements."
        ),
        "items": out,
    }


@router.post("")
def create_restriction(
    payload: RestrictionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    r = OperationalRestriction(
        **payload.model_dump(),
        entered_by=current_user.full_name,
        data_source="MANUAL",
    )
    db.add(r)
    db.commit()
    db.refresh(r)

    cascade_summary = {}
    if r.is_active:
        cascade_summary = activate_restriction_cascade(
            db, restriction=r, actor=current_user.full_name
        )

    return {
        "status": "ok",
        "restriction_id": r.id,
        "cascade": cascade_summary,
    }


@router.put("/{restriction_id}/toggle")
def toggle_restriction(
    restriction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    r = db.query(OperationalRestriction).filter(OperationalRestriction.id == restriction_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Restriction not found")

    r.is_active = not r.is_active
    db.commit()

    if r.is_active:
        cascade = activate_restriction_cascade(db, restriction=r, actor=current_user.full_name)
    else:
        target_berths = (
            db.query(Berth).filter(Berth.id == r.berth_id).all()
            if r.berth_id
            else db.query(Berth).filter(Berth.port_code == r.port_code).all()
        )
        for b in target_berths:
            # Restore future scheduled assignments that were delayed by this restriction
            delayed = (
                db.query(BerthAssignment)
                .filter(
                    BerthAssignment.berth_id == b.id,
                    BerthAssignment.status == "Delayed",
                    BerthAssignment.delay_reason == f"Restriction: {r.title}",
                )
                .all()
            )
            for assign in delayed:
                assign.status = "Scheduled"
                assign.delay_reason = ""
            if b.operational_status in ("Maintenance", "Temporarily Unavailable"):
                b.operational_status = "Available"
            db.commit()
            sync_berth_operational_state(db, b)
        db.add(
            PortEvent(
                port_code=r.port_code,
                berth_id=r.berth_id,
                event_type="Restriction",
                description=f"Deactivated restriction: {r.title}",
                created_by=current_user.full_name,
                data_source="MANUAL",
            )
        )
        db.commit()
        compute_and_store_berth_predictions(db)
        cascade = {"status": "deactivated_and_recalculated"}

    return {"id": r.id, "is_active": r.is_active, "cascade": cascade}
