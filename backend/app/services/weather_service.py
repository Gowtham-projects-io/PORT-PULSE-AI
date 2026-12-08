import math
from datetime import datetime, timedelta, timezone
from typing import Dict, List

import httpx
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import WeatherRecord

settings = get_settings()


async def fetch_live_or_simulated_weather(
    db: Session,
    port_code: str = "INCUD",
    lat: float = 11.7186,
    lon: float = 79.7764,
    force_refresh: bool = False,
) -> Dict:
    latest = (
        db.query(WeatherRecord)
        .filter(WeatherRecord.port_code == port_code)
        .order_by(WeatherRecord.recorded_at.desc())
        .first()
    )

    now = datetime.now(timezone.utc)
    if not force_refresh and latest is not None:
        rec_at = latest.recorded_at if latest.recorded_at.tzinfo else latest.recorded_at.replace(tzinfo=timezone.utc)
        if (now - rec_at).total_seconds() < 900:
            return _format_weather_response(latest, incois_configured=bool(settings.INCOIS_API_KEY))

    # Try live Open-Meteo Marine + Weather APIs
    live_success = False
    wind_speed = 13.5
    wind_dir = 145.0
    wave_height = 1.25
    wave_period = 7.4
    wave_dir = 130.0
    current_vel = 0.85
    forecast_hourly: List[Dict] = []

    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            marine_resp = await client.get(
                settings.OPEN_METEO_MARINE_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "hourly": "wave_height,wave_period,wave_direction,ocean_current_velocity",
                    "forecast_days": 3,
                },
            )
            wind_resp = await client.get(
                settings.OPEN_METEO_WEATHER_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "hourly": "wind_speed_10m,wind_direction_10m",
                    "wind_speed_unit": "kn",
                    "forecast_days": 3,
                },
            )
            if marine_resp.status_code == 200 and wind_resp.status_code == 200:
                m_json = marine_resp.json().get("hourly", {})
                w_json = wind_resp.json().get("hourly", {})
                times = m_json.get("time", [])
                wh = m_json.get("wave_height", [])
                wp = m_json.get("wave_period", [])
                wd = m_json.get("wave_direction", [])
                oc = m_json.get("ocean_current_velocity", [])
                ws = w_json.get("wind_speed_10m", [])
                wdir = w_json.get("wind_direction_10m", [])

                if times and wh and ws:
                    live_success = True
                    wave_height = float(wh[0] or 1.2)
                    wave_period = float(wp[0] or 7.0)
                    wave_dir = float(wd[0] or 130.0)
                    current_vel = float(oc[0] or 0.8) * 1.94384  # m/s to knots
                    wind_speed = float(ws[0] or 12.0)
                    wind_dir = float(wdir[0] or 140.0)

                    for idx in range(0, min(len(times), 72), 3):
                        tide_m = round(0.85 + 0.55 * math.sin((idx / 12.4) * 2 * math.pi), 2)
                        forecast_hourly.append(
                            {
                                "time": times[idx],
                                "wave_height_m": round(float(wh[idx] or wave_height), 2),
                                "wave_period_s": round(float(wp[idx] or wave_period), 1),
                                "wind_speed_knots": round(float(ws[idx] or wind_speed), 1),
                                "wind_direction_deg": round(float(wdir[idx] or wind_dir), 0),
                                "tide_height_m": tide_m,
                            }
                        )
    except Exception:
        live_success = False

    if not live_success:
        # Realistic Bay of Bengal / Cuddalore simulated weather fallback
        hour_phase = (now.hour + now.minute / 60.0) / 24.0
        wind_speed = round(12.5 + 3.2 * math.sin(hour_phase * 2 * math.pi), 1)
        wind_dir = round(138.0 + 18.0 * math.cos(hour_phase * 2 * math.pi), 0)
        wave_height = round(1.15 + 0.35 * math.sin(hour_phase * 2 * math.pi), 2)
        wave_period = 7.6
        wave_dir = 128.0
        current_vel = 0.85

    tide_height = round(0.9 + 0.52 * math.sin((now.hour + now.minute / 60.0) / 12.42 * 2 * math.pi), 2)
    tide_state = "Rising" if math.cos((now.hour + now.minute / 60.0) / 12.42 * 2 * math.pi) >= 0 else "Falling"

    severity = "LOW"
    if wave_height >= 2.5 or wind_speed >= 25.0:
        severity = "HIGH"
    elif wave_height >= 1.7 or wind_speed >= 18.0:
        severity = "MODERATE"

    impact_note = build_weather_impact_summary(wind_speed, wave_height, current_vel, tide_height)

    record = WeatherRecord(
        port_code=port_code,
        latitude=lat,
        longitude=lon,
        wind_speed_knots=round(wind_speed, 1),
        wind_direction_deg=round(wind_dir, 0),
        wave_height_m=round(wave_height, 2),
        wave_period_s=round(wave_period, 1),
        wave_direction_deg=round(wave_dir, 0),
        current_velocity_knots=round(current_vel, 2),
        tide_height_m=tide_height,
        tide_state=tide_state,
        severity_level=severity,
        operational_impact_note=impact_note,
        data_source="LIVE" if live_success else "SIMULATED",
        provider="Open-Meteo Marine API" if live_success else "Simulated Bay of Bengal Fallback",
        recorded_at=now,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    res = _format_weather_response(record, incois_configured=bool(settings.INCOIS_API_KEY))
    if forecast_hourly:
        res["forecast"] = forecast_hourly
    return res


def build_weather_impact_summary(
    wind_speed: float, wave_height: float, current_vel: float, tide_height: float
) -> str:
    notes = []
    if wave_height > 2.2:
        notes.append("High swell (>2.2m) may suspend pilot boarding and slow crane cycles by 20-30%.")
    elif wave_height > 1.5:
        notes.append("Moderate swell may add 5-10% approach time and minor crane sway delays.")
    else:
        notes.append("Calm to slight sea state favorable for pilotage and continuous crane operations.")

    if wind_speed > 22.0:
        notes.append("Strong winds (>22 kn) impose tug assistance and crane wind-lock limits.")
    if tide_height < 0.65:
        notes.append("Low tide window: deep-draught vessels should verify under-keel clearance.")
    return " ".join(notes)


def _format_weather_response(record: WeatherRecord, incois_configured: bool) -> Dict:
    now = datetime.now(timezone.utc)
    forecast = []
    for step in range(0, 72, 3):
        t = now + timedelta(hours=step)
        phase = step / 12.42 * 2 * math.pi
        forecast.append(
            {
                "time": t.isoformat(),
                "wave_height_m": round(max(0.4, record.wave_height_m + 0.28 * math.sin(step / 9.0)), 2),
                "wave_period_s": round(record.wave_period_s + 0.5 * math.cos(step / 12.0), 1),
                "wind_speed_knots": round(max(3.0, record.wind_speed_knots + 2.8 * math.cos(step / 8.0)), 1),
                "wind_direction_deg": round((record.wind_direction_deg + 10 * math.sin(step / 10.0)) % 360, 0),
                "tide_height_m": round(0.9 + 0.52 * math.sin(phase), 2),
            }
        )

    impacts = {
        "vessel_eta": (
            f"Head/cross winds at {record.wind_speed_knots:.1f} kn and {record.wave_height_m:.2f}m swell "
            f"add ~{max(0, round((record.wave_height_m - 1.0) * 4.5, 1))}% passage resistance."
        ),
        "port_operations": (
            "Pilot boarding & tug escort normal."
            if record.wave_height_m < 2.0
            else "Pilot transfer requires caution; tug escort recommended."
        ),
        "cargo_handling": (
            "Quay cranes operating at nominal rate."
            if record.wind_speed_knots < 22
            else "Crane operations throttled due to wind gusts."
        ),
        "berth_availability": (
            "No weather-induced berth release extension expected."
            if record.severity_level == "LOW"
            else "Predicted berth release shifted +1.5h to +4.0h for weather margin."
        ),
        "anchorage_waiting": (
            f"Current {record.current_velocity_knots:.2f} kn; anchorage holding conditions stable."
            if record.wave_height_m < 2.2
            else "Elevated swell at anchorage; monitor anchor drag."
        ),
    }

    return {
        "port_code": record.port_code,
        "latitude": record.latitude,
        "longitude": record.longitude,
        "wind_speed_knots": record.wind_speed_knots,
        "wind_direction_deg": record.wind_direction_deg,
        "wave_height_m": record.wave_height_m,
        "wave_period_s": record.wave_period_s,
        "wave_direction_deg": record.wave_direction_deg,
        "current_velocity_knots": record.current_velocity_knots,
        "tide_height_m": record.tide_height_m,
        "tide_state": record.tide_state,
        "severity_level": record.severity_level,
        "operational_impact_note": record.operational_impact_note,
        "impacts": impacts,
        "data_source": record.data_source,
        "provider": record.provider,
        "incois_status": {
            "configured": incois_configured,
            "mode": "AUTHORIZED_READY" if incois_configured else "SIMULATED_FALLBACK_ACTIVE",
            "note": (
                "INCOIS ocean state token active."
                if incois_configured
                else "INCOIS API credentials not configured; using Open-Meteo / simulated marine feed."
            ),
        },
        "recorded_at": record.recorded_at.isoformat(),
        "forecast": forecast,
    }
