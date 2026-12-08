from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Alert, User
from ..schemas import AlertCreate
from ..services.notification_service import create_alert
from ..utils.security import require_roles

router = APIRouter(prefix="/api/alerts", tags=["Alerts & Notifications"])


@router.get("")
def list_alerts(
    severity: Optional[str] = None,
    category: Optional[str] = None,
    vessel: Optional[str] = None,
    berth: Optional[str] = None,
    date_from: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Alert)
    if severity and severity != "All":
        q = q.filter(Alert.severity == severity)
    if category and category != "All":
        q = q.filter(Alert.category == category)
    if vessel:
        q = q.filter(Alert.affected_vessel.ilike(f"%{vessel}%"))
    if berth:
        q = q.filter(Alert.affected_berth.ilike(f"%{berth}%"))
    if date_from:
        try:
            dt = datetime.fromisoformat(date_from)
            q = q.filter(Alert.created_at >= dt)
        except ValueError:
            pass

    alerts = q.order_by(Alert.created_at.desc()).all()
    return {
        "total": len(alerts),
        "unacknowledged": sum(1 for a in alerts if not a.is_acknowledged),
        "items": [
            {
                "id": a.id,
                "alert_code": a.alert_code,
                "severity": a.severity,
                "category": a.category,
                "affected_vessel": a.affected_vessel,
                "affected_berth": a.affected_berth,
                "reason": a.reason,
                "source": a.source,
                "recommended_review": a.recommended_review,
                "data_source": a.data_source,
                "is_acknowledged": a.is_acknowledged,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
    }


@router.post("")
def add_alert(
    payload: AlertCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "port_operator"])),
):
    a = create_alert(
        db,
        severity=payload.severity,
        category=payload.category,
        affected_vessel=payload.affected_vessel,
        affected_berth=payload.affected_berth,
        reason=payload.reason,
        recommended_review=payload.recommended_review,
        source=f"Manual ({current_user.full_name})",
        data_source="MANUAL",
    )
    return {"id": a.id, "alert_code": a.alert_code}


@router.put("/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator", "port_operator", "shipping_operator"])),
):
    a = db.query(Alert).filter(Alert.id == alert_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Alert not found")
    a.is_acknowledged = True
    db.commit()
    return {"status": "ok", "id": a.id, "is_acknowledged": True}
