import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from ..models import Alert


def create_alert(
    db: Session,
    *,
    severity: str,
    category: str,
    reason: str,
    recommended_review: str,
    affected_vessel: Optional[str] = None,
    affected_berth: Optional[str] = None,
    source: str = "PORT PULSE Engine",
    data_source: str = "SIMULATED",
) -> Alert:
    code = f"ALT-{datetime.now(timezone.utc).strftime('%H%M%S')}-{uuid.uuid4().hex[:4].upper()}"
    alert = Alert(
        alert_code=code,
        severity=severity,
        category=category,
        affected_vessel=affected_vessel,
        affected_berth=affected_berth,
        reason=reason,
        source=source,
        recommended_review=recommended_review,
        data_source=data_source,
        is_acknowledged=False,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert
