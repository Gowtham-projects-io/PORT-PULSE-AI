from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import AISPosition, User, Vessel
from ..schemas import VesselCreate, VesselUpdate
from ..services.ais_service import get_ais_feed_status, is_ais_stale, step_simulated_ais
from ..services.conflict_service import evaluate_traffic_conflicts
from ..utils.geo import haversine_nm
from ..utils.security import get_current_user, require_roles

router = APIRouter(prefix="/api/vessels", tags=["Vessels & AIS"])
settings = get_settings()


def _serialize_vessel(
    v: Vessel, db: Session, prefetched_history: Optional[list[AISPosition]] = None
) -> dict:
    dist_nm = round(
        haversine_nm(v.latitude, v.longitude, settings.DEFAULT_PORT_LAT, settings.DEFAULT_PORT_LON),
        2,
    )
    stale = is_ais_stale(v.last_ais_update)
    if prefetched_history is not None:
        history = prefetched_history[:12]
    else:
        history = (
            db.query(AISPosition)
            .filter(AISPosition.vessel_id == v.id)
            .order_by(AISPosition.recorded_at.desc())
            .limit(12)
            .all()
        )
    return {
        "id": v.id,
        "name": v.name,
        "imo": v.imo,
        "mmsi": v.mmsi,
        "vessel_type": v.vessel_type,
        "flag": v.flag,
        "length_m": v.length_m,
        "beam_m": v.beam_m,
        "draught_m": v.draught_m,
        "dwt": v.dwt,
        "min_speed_knots": v.min_speed_knots,
        "max_speed_knots": v.max_speed_knots,
        "design_speed_knots": v.design_speed_knots,
        "propulsion_coeff": v.propulsion_coeff,
        "aux_fuel_tpd": v.aux_fuel_tpd,
        "latitude": v.latitude,
        "longitude": v.longitude,
        "speed_knots": v.speed_knots,
        "heading_deg": v.heading_deg,
        "course_deg": v.course_deg,
        "destination": v.destination,
        "port_code": v.port_code,
        "eta": v.eta.isoformat() if v.eta else None,
        "operational_status": v.operational_status,
        "data_source": v.data_source,
        "last_ais_update": v.last_ais_update.isoformat(),
        "is_ais_stale": stale,
        "distance_to_port_nm": dist_nm,
        "movement_history": [
            {
                "latitude": p.latitude,
                "longitude": p.longitude,
                "speed_knots": p.speed_knots,
                "course_deg": p.course_deg,
                "recorded_at": p.recorded_at.isoformat(),
                "data_source": p.data_source,
            }
            for p in reversed(history)
        ],
    }


@router.get("")
def list_vessels(
    search: Optional[str] = None,
    vessel_type: Optional[str] = None,
    status: Optional[str] = None,
    destination: Optional[str] = None,
    sort_by: str = Query("eta"),
    db: Session = Depends(get_db),
):
    q = db.query(Vessel)
    if vessel_type and vessel_type != "All":
        q = q.filter(Vessel.vessel_type == vessel_type)
    if status and status != "All":
        q = q.filter(Vessel.operational_status == status)
    if destination and destination != "All":
        q = q.filter(Vessel.destination.ilike(f"%{destination}%"))
    if search:
        s = f"%{search.strip()}%"
        q = q.filter(
            (Vessel.name.ilike(s)) | (Vessel.imo.ilike(s)) | (Vessel.mmsi.ilike(s))
        )

    vessels = q.all()
    if sort_by == "eta":
        def _eta_key(x):
            if x.eta is None:
                return (True, datetime.max.replace(tzinfo=timezone.utc))
            dt = x.eta if x.eta.tzinfo else x.eta.replace(tzinfo=timezone.utc)
            return (False, dt)
        vessels.sort(key=_eta_key)
    elif sort_by == "speed":
        vessels.sort(key=lambda x: x.speed_knots, reverse=True)
    elif sort_by == "name":
        vessels.sort(key=lambda x: x.name)

    vessel_ids = [v.id for v in vessels]
    history_map: dict[int, list[AISPosition]] = {vid: [] for vid in vessel_ids}
    if vessel_ids:
        all_pos = (
            db.query(AISPosition)
            .filter(AISPosition.vessel_id.in_(vessel_ids))
            .order_by(AISPosition.recorded_at.desc())
            .all()
        )
        for p in all_pos:
            bucket = history_map[p.vessel_id]
            if len(bucket) < 12:
                bucket.append(p)

    return {
        "feed_status": get_ais_feed_status(),
        "count": len(vessels),
        "items": [_serialize_vessel(v, db, history_map.get(v.id, [])) for v in vessels],
    }


@router.get("/conflicts/awareness")
def get_traffic_conflicts(horizon_minutes: int = 90, db: Session = Depends(get_db)):
    return evaluate_traffic_conflicts(db, horizon_minutes=horizon_minutes)


@router.post("/simulate-ais-step")
def trigger_ais_step(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator", "port_operator", "shipping_operator"])),
):
    vessels = step_simulated_ais(db, step_minutes=2.0)
    return {
        "status": "ok",
        "data_source": "SIMULATED",
        "updated_count": len(vessels),
        "items": [_serialize_vessel(v, db) for v in vessels],
    }


@router.get("/{vessel_id}")
def get_vessel(vessel_id: int, db: Session = Depends(get_db)):
    v = db.query(Vessel).filter(Vessel.id == vessel_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vessel not found")
    return _serialize_vessel(v, db)


@router.post("")
def create_vessel(
    payload: VesselCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator", "port_operator"])),
):
    if db.query(Vessel).filter((Vessel.imo == payload.imo) | (Vessel.mmsi == payload.mmsi)).first():
        raise HTTPException(status_code=400, detail="Vessel with same IMO or MMSI already exists")
    now = datetime.now(timezone.utc)
    v = Vessel(
        **payload.model_dump(),
        geom_wkt=f"POINT({payload.longitude} {payload.latitude})",
        last_ais_update=now,
    )
    db.add(v)
    db.commit()
    db.refresh(v)
    return _serialize_vessel(v, db)


@router.put("/{vessel_id}")
def update_vessel(
    vessel_id: int,
    payload: VesselUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    v = db.query(Vessel).filter(Vessel.id == vessel_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Vessel not found")
    if current_user.role == "viewer":
        raise HTTPException(status_code=403, detail="Viewer role cannot modify vessel records")
    if current_user.role == "shipping_operator" and v.imo not in (current_user.assigned_vessel_imos or []):
        raise HTTPException(status_code=403, detail="Shipping Operator can only update assigned vessels")

    for k, val in payload.model_dump(exclude_unset=True).items():
        setattr(v, k, val)
    v.geom_wkt = f"POINT({v.longitude} {v.latitude})"
    v.last_ais_update = datetime.now(timezone.utc)
    db.commit()
    db.refresh(v)
    return _serialize_vessel(v, db)
