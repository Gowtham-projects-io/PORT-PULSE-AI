"""
Just-In-Time (JIT) Speed Optimization Engine using SciPy.
Minimizes total estimated voyage + anchorage fuel consumption while respecting
vessel min/max speed bounds, weather-capped speed limits, and target berth-ready window.
All recommendations are advisory and subject to Master, Operator, and VTS approval.
"""

from datetime import datetime, timedelta, timezone
from typing import Dict

from scipy.optimize import minimize_scalar

from .fuel_service import compute_voyage_fuel_and_co2


def optimize_jit_arrival(
    *,
    vessel_name: str,
    remaining_distance_nm: float,
    current_speed_knots: float,
    target_berth_ready_time: datetime,
    min_speed_knots: float,
    max_speed_knots: float,
    propulsion_coeff: float,
    aux_fuel_tpd: float,
    fuel_price_usd_per_tonne: float = 620.0,
    wave_height_m: float = 1.2,
    wind_speed_knots: float = 12.0,
    reference_time: datetime | None = None,
) -> Dict:
    now = reference_time or datetime.now(timezone.utc)
    if target_berth_ready_time.tzinfo is None:
        target_berth_ready_time = target_berth_ready_time.replace(tzinfo=timezone.utc)

    available_hours = max(0.5, (target_berth_ready_time - now).total_seconds() / 3600.0)

    # Weather constraint: cap safe max speed & add hydrodynamic resistance factor
    weather_speed_cap = max_speed_knots
    if wave_height_m > 2.5 or wind_speed_knots > 25.0:
        weather_speed_cap = min(max_speed_knots, max(min_speed_knots + 1.0, max_speed_knots * 0.82))
    elif wave_height_m > 1.8 or wind_speed_knots > 18.0:
        weather_speed_cap = min(max_speed_knots, max(min_speed_knots + 1.5, max_speed_knots * 0.91))

    weather_resistance = 1.0 + max(0.0, wave_height_m - 1.0) * 0.08 + max(0.0, wind_speed_knots - 12.0) * 0.008

    effective_min = max(4.0, min_speed_knots)
    effective_max = max(effective_min + 0.5, min(max_speed_knots, weather_speed_cap))
    safe_current_speed = max(effective_min, min(max_speed_knots, current_speed_knots))

    # Scenario A: Traditional Arrival (proceed at current speed, wait at anchorage if early)
    trad_sailing_hours = remaining_distance_nm / safe_current_speed
    trad_eta = now + timedelta(hours=trad_sailing_hours)
    trad_wait_hours = max(0.0, (target_berth_ready_time - trad_eta).total_seconds() / 3600.0)
    trad_metrics = compute_voyage_fuel_and_co2(
        distance_nm=remaining_distance_nm,
        speed_knots=safe_current_speed,
        anchorage_wait_hours=trad_wait_hours,
        propulsion_coeff=propulsion_coeff,
        aux_fuel_tpd=aux_fuel_tpd,
        weather_resistance_factor=weather_resistance,
    )

    # Required average speed to arrive right at berth-ready window
    required_avg_speed = remaining_distance_nm / available_hours

    # SciPy bounded scalar optimization minimizing total fuel + late arrival penalty
    def objective(speed: float) -> float:
        sailing_h = remaining_distance_nm / speed
        wait_h = max(0.0, available_hours - sailing_h)
        late_h = max(0.0, sailing_h - available_hours)
        res = compute_voyage_fuel_and_co2(
            distance_nm=remaining_distance_nm,
            speed_knots=speed,
            anchorage_wait_hours=wait_h,
            propulsion_coeff=propulsion_coeff,
            aux_fuel_tpd=aux_fuel_tpd,
            weather_resistance_factor=weather_resistance,
        )
        # Penalize missing the berth window so vessel arrives at or before berth-ready
        return res["total_fuel_tonnes"] + (late_h ** 2) * 12.0 + late_h * 4.0

    opt_result = minimize_scalar(
        objective,
        bounds=(effective_min, effective_max),
        method="bounded",
    )
    opt_speed = round(float(opt_result.x), 2)
    opt_speed = max(effective_min, min(effective_max, opt_speed))

    opt_sailing_hours = remaining_distance_nm / opt_speed
    opt_eta = now + timedelta(hours=opt_sailing_hours)
    opt_wait_hours = max(0.0, (target_berth_ready_time - opt_eta).total_seconds() / 3600.0)
    opt_metrics = compute_voyage_fuel_and_co2(
        distance_nm=remaining_distance_nm,
        speed_knots=opt_speed,
        anchorage_wait_hours=opt_wait_hours,
        propulsion_coeff=propulsion_coeff,
        aux_fuel_tpd=aux_fuel_tpd,
        weather_resistance_factor=weather_resistance,
    )

    fuel_saved = round(max(0.0, trad_metrics["total_fuel_tonnes"] - opt_metrics["total_fuel_tonnes"]), 3)
    pct_reduction = round(
        (fuel_saved / trad_metrics["total_fuel_tonnes"] * 100.0)
        if trad_metrics["total_fuel_tonnes"] > 0
        else 0.0,
        1,
    )
    co2_avoided = round(max(0.0, trad_metrics["co2_tonnes"] - opt_metrics["co2_tonnes"]), 3)
    waiting_reduced = round(max(0.0, trad_wait_hours - opt_wait_hours), 2)
    cost_savings = round(fuel_saved * fuel_price_usd_per_tonne, 2)

    if required_avg_speed < effective_min:
        advisory_note = (
            f"Required JIT speed ({required_avg_speed:.1f} kn) is below minimum safe steerage speed "
            f"({effective_min:.1f} kn). Optimizer recommends minimum operational speed {opt_speed:.1f} kn, "
            f"reducing anchorage wait by {waiting_reduced:.1f}h."
        )
    elif required_avg_speed > effective_max:
        advisory_note = (
            f"Berth window opens sooner than achievable within safe max speed ({effective_max:.1f} kn). "
            f"Recommended speed capped at {opt_speed:.1f} kn under current weather/vessel limits."
        )
    else:
        advisory_note = (
            f"Optimal JIT speed of {opt_speed:.1f} kn aligns arrival with predicted berth readiness, "
            f"cutting anchorage idle time by {waiting_reduced:.1f}h."
        )

    return {
        "vessel_name": vessel_name,
        "remaining_distance_nm": round(remaining_distance_nm, 2),
        "available_travel_hours": round(available_hours, 2),
        "required_average_speed_knots": round(required_avg_speed, 2),
        "weather_speed_cap_knots": round(effective_max, 2),
        "weather_resistance_factor": round(weather_resistance, 3),
        "scenario_a_traditional": {
            "speed_knots": round(safe_current_speed, 2),
            "estimated_arrival_time": trad_eta.isoformat(),
            **trad_metrics,
        },
        "scenario_b_optimized": {
            "recommended_speed_knots": opt_speed,
            "estimated_arrival_time": opt_eta.isoformat(),
            **opt_metrics,
        },
        "comparison": {
            "fuel_saved_tonnes": fuel_saved,
            "fuel_reduction_pct": pct_reduction,
            "co2_avoided_tonnes": co2_avoided,
            "waiting_time_reduced_hours": waiting_reduced,
            "estimated_cost_savings_usd": cost_savings,
        },
        "model_disclosure": (
            "Explicit cubic speed propulsion approximation + auxiliary generator anchorage model. "
            "Estimates are not actual engine test-bed curves."
        ),
        "advisory_disclaimer": (
            "ADVISORY ONLY: Speed recommendation requires Master, Shipping Operator, and VTS approval."
        ),
        "advisory_note": advisory_note,
    }
