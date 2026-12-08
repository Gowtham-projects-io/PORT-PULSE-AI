"""
AIS Vessel Tracking & Simulated Telemetry Service.
Supports live AISStream.io WebSocket relay when AISSTREAM_API_KEY is configured;
otherwise advances realistic kinematic vessel positions clearly tagged as SIMULATED.
"""

from datetime import datetime, timedelta, timezone
from typing import Dict, List

from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import AISPosition, Vessel
from ..utils.geo import bearing_deg, haversine_nm, project_position

settings = get_settings()

STALE_AIS_THRESHOLD_MINUTES = 20


def is_ais_stale(last_update: datetime) -> bool:
    if last_update.tzinfo is None:
        last_update = last_update.replace(tzinfo=timezone.utc)
    age_min = (datetime.now(timezone.utc) - last_update).total_seconds() / 60.0
    return age_min > STALE_AIS_THRESHOLD_MINUTES


def step_simulated_ais(db: Session, step_minutes: float = 2.0) -> List[Vessel]:
    """
    Advance approaching/sailing vessels slightly along their course toward destination
    when live AISStream.io is unavailable. Never marks simulated updates as LIVE.
    """
    now = datetime.now(timezone.utc)
    vessels = db.query(Vessel).all()
    port_lat, port_lon = settings.DEFAULT_PORT_LAT, settings.DEFAULT_PORT_LON

    for v in vessels:
        if v.data_source == "LIVE":
            continue
        if v.operational_status in ("Approaching", "Sailing") and v.speed_knots > 0.5:
            dist_to_port = haversine_nm(v.latitude, v.longitude, port_lat, port_lon)
            if dist_to_port > 3.2:
                brg = bearing_deg(v.latitude, v.longitude, port_lat, port_lon)
                step_nm = min(dist_to_port - 2.5, v.speed_knots * (step_minutes / 60.0))
                new_lat, new_lon = project_position(v.latitude, v.longitude, brg, max(0.0, step_nm))
                v.latitude = round(new_lat, 5)
                v.longitude = round(new_lon, 5)
                v.geom_wkt = f"POINT({v.longitude} {v.latitude})"
                v.course_deg = round(brg, 1)
                v.heading_deg = round(brg, 1)
                v.last_ais_update = now
                v.data_source = "SIMULATED"

                pos = AISPosition(
                    vessel_id=v.id,
                    latitude=v.latitude,
                    longitude=v.longitude,
                    geom_wkt=v.geom_wkt,
                    speed_knots=v.speed_knots,
                    course_deg=v.course_deg,
                    heading_deg=v.heading_deg,
                    nav_status="Under way using engine",
                    data_source="SIMULATED",
                    recorded_at=now,
                )
                db.add(pos)
            else:
                v.operational_status = "Anchored"
                v.speed_knots = 0.2
                v.last_ais_update = now

    db.commit()
    return vessels


def get_ais_feed_status() -> Dict:
    configured = bool(settings.AISSTREAM_API_KEY)
    return {
        "aisstream_configured": configured,
        "mode": "LIVE_WEBSOCKET" if configured else "SIMULATED_AIS_DEMO",
        "stale_threshold_minutes": STALE_AIS_THRESHOLD_MINUTES,
        "note": (
            "Connected to AISStream.io WebSocket feed."
            if configured
            else "AISSTREAM_API_KEY not configured. Running clearly labeled simulated AIS vessel telemetry."
        ),
    }
