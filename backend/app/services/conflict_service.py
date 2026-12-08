"""
Maritime Traffic Conflict Awareness Service.
Advisory awareness prototype only — NOT a certified collision avoidance system.
COLREGs and authorized VTS personnel remain authoritative.
Only computes CPA/TCPA when both vessels have valid, non-stale AIS kinematics.
"""

from datetime import datetime, timezone
from typing import Dict, List

from sqlalchemy.orm import Session

from ..models import Vessel
from ..utils.geo import compute_cpa_tcpa, project_position
from .ais_service import is_ais_stale


def evaluate_traffic_conflicts(db: Session, horizon_minutes: int = 90) -> Dict:
    vessels: List[Vessel] = db.query(Vessel).all()
    now = datetime.now(timezone.utc)

    valid_moving = []
    skipped_stale_or_static = []

    for v in vessels:
        stale = is_ais_stale(v.last_ais_update)
        has_kinematics = (
            v.latitude is not None
            and v.longitude is not None
            and v.speed_knots is not None
            and v.course_deg is not None
        )
        if stale or not has_kinematics:
            skipped_stale_or_static.append(
                {
                    "vessel_id": v.id,
                    "vessel_name": v.name,
                    "reason": "Stale AIS (>20 min)" if stale else "Insufficient AIS kinematics",
                }
            )
            continue

        # Project 30, 60, 90 min trajectory points
        trajectory = [{"minutes": 0, "latitude": v.latitude, "longitude": v.longitude}]
        if v.speed_knots > 0.5:
            for mins in (30, 60, horizon_minutes):
                p_lat, p_lon = project_position(
                    v.latitude, v.longitude, v.course_deg, v.speed_knots * (mins / 60.0)
                )
                trajectory.append(
                    {"minutes": mins, "latitude": round(p_lat, 5), "longitude": round(p_lon, 5)}
                )
        valid_moving.append({"vessel": v, "trajectory": trajectory})

    conflicts = []
    for i in range(len(valid_moving)):
        for j in range(i + 1, len(valid_moving)):
            v1: Vessel = valid_moving[i]["vessel"]
            v2: Vessel = valid_moving[j]["vessel"]

            # Skip pairs where both are stationary at berth/anchorage
            if v1.speed_knots < 0.8 and v2.speed_knots < 0.8:
                continue

            dist_nm, cpa_nm, tcpa_min = compute_cpa_tcpa(
                v1.latitude,
                v1.longitude,
                v1.speed_knots,
                v1.course_deg,
                v2.latitude,
                v2.longitude,
                v2.speed_knots,
                v2.course_deg,
            )

            if tcpa_min < 0 or tcpa_min > horizon_minutes:
                # Only monitor upcoming intersections within horizon or very close current proximity
                if dist_nm > 2.5:
                    continue

            concern = "LOW CONCERN"
            if (cpa_nm <= 0.6 and 0 <= tcpa_min <= 45) or dist_nm <= 0.7:
                concern = "HIGH CONCERN"
            elif (cpa_nm <= 1.5 and 0 <= tcpa_min <= 75) or dist_nm <= 1.6:
                concern = "MODERATE CONCERN"

            conflicts.append(
                {
                    "pair_id": f"{v1.imo}-{v2.imo}",
                    "vessel_a": {
                        "id": v1.id,
                        "name": v1.name,
                        "imo": v1.imo,
                        "speed_knots": v1.speed_knots,
                        "course_deg": v1.course_deg,
                        "status": v1.operational_status,
                        "data_source": v1.data_source,
                    },
                    "vessel_b": {
                        "id": v2.id,
                        "name": v2.name,
                        "imo": v2.imo,
                        "speed_knots": v2.speed_knots,
                        "course_deg": v2.course_deg,
                        "status": v2.operational_status,
                        "data_source": v2.data_source,
                    },
                    "current_distance_nm": dist_nm,
                    "cpa_nm": cpa_nm,
                    "tcpa_minutes": tcpa_min,
                    "concern_level": concern,
                    "ais_freshness": "Valid (< 20 min)",
                }
            )

    order = {"HIGH CONCERN": 0, "MODERATE CONCERN": 1, "LOW CONCERN": 2}
    conflicts.sort(key=lambda c: (order.get(c["concern_level"], 3), c["cpa_nm"]))

    return {
        "generated_at": now.isoformat(),
        "advisory_warning": (
            "ADVISORY PROTOTYPE ONLY: Not a certified collision avoidance or ECDIS system. "
            "COLREGs and authorized VTS personnel remain authoritative. "
            "PORT PULSE never alters routes or issues navigational orders automatically."
        ),
        "monitored_trajectories": [
            {
                "vessel_id": item["vessel"].id,
                "vessel_name": item["vessel"].name,
                "status": item["vessel"].operational_status,
                "speed_knots": item["vessel"].speed_knots,
                "course_deg": item["vessel"].course_deg,
                "data_source": item["vessel"].data_source,
                "trajectory": item["trajectory"],
            }
            for item in valid_moving
        ],
        "conflicts": conflicts,
        "skipped_vessels": skipped_stale_or_static,
        "summary": {
            "high_concern": sum(1 for c in conflicts if c["concern_level"] == "HIGH CONCERN"),
            "moderate_concern": sum(1 for c in conflicts if c["concern_level"] == "MODERATE CONCERN"),
            "low_concern": sum(1 for c in conflicts if c["concern_level"] == "LOW CONCERN"),
        },
    }
