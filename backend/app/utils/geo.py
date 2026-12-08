import math
from typing import Tuple

EARTH_RADIUS_NM = 3440.065


def haversine_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in nautical miles."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_NM * c


def bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Initial bearing from point 1 to point 2 in degrees [0, 360)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dlambda = math.radians(lon2 - lon1)
    y = math.sin(dlambda) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlambda)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def project_position(lat: float, lon: float, course_deg: float, distance_nm: float) -> Tuple[float, float]:
    """Project lat/lon along course_deg for distance_nm."""
    angular_dist = distance_nm / EARTH_RADIUS_NM
    theta = math.radians(course_deg)
    phi1 = math.radians(lat)
    lam1 = math.radians(lon)

    phi2 = math.asin(
        math.sin(phi1) * math.cos(angular_dist)
        + math.cos(phi1) * math.sin(angular_dist) * math.cos(theta)
    )
    lam2 = lam1 + math.atan2(
        math.sin(theta) * math.sin(angular_dist) * math.cos(phi1),
        math.cos(angular_dist) - math.sin(phi1) * math.sin(phi2),
    )
    return (math.degrees(phi2), math.degrees(lam2))


def compute_cpa_tcpa(
    lat1: float,
    lon1: float,
    sog1: float,
    cog1: float,
    lat2: float,
    lon2: float,
    sog2: float,
    cog2: float,
) -> Tuple[float, float, float]:
    """
    Local flat-earth tangent plane CPA (nm) and TCPA (minutes).
    Returns (current_distance_nm, cpa_nm, tcpa_minutes).
    Only meaningful when both vessels have valid AIS kinematics.
    """
    mean_lat = math.radians((lat1 + lat2) / 2.0)
    nm_per_deg_lat = 60.0
    nm_per_deg_lon = 60.0 * max(0.1, math.cos(mean_lat))

    # Relative position of vessel 2 from vessel 1 in NM (East = x, North = y)
    rx = (lon2 - lon1) * nm_per_deg_lon
    ry = (lat2 - lat1) * nm_per_deg_lat
    current_dist = math.hypot(rx, ry)

    # Velocity vectors in NM/hour
    v1x = sog1 * math.sin(math.radians(cog1))
    v1y = sog1 * math.cos(math.radians(cog1))
    v2x = sog2 * math.sin(math.radians(cog2))
    v2y = sog2 * math.cos(math.radians(cog2))

    vx = v2x - v1x
    vy = v2y - v1y
    v_sq = vx * vx + vy * vy

    if v_sq < 1e-6:
        return (round(current_dist, 3), round(current_dist, 3), 0.0)

    tcpa_hours = -(rx * vx + ry * vy) / v_sq
    if tcpa_hours < 0:
        # Closest point already passed
        cpa_nm = current_dist
        tcpa_minutes = tcpa_hours * 60.0
    else:
        cx = rx + vx * tcpa_hours
        cy = ry + vy * tcpa_hours
        cpa_nm = math.hypot(cx, cy)
        tcpa_minutes = tcpa_hours * 60.0

    return (round(current_dist, 3), round(cpa_nm, 3), round(tcpa_minutes, 1))
