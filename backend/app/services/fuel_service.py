"""
Fuel Consumption & CO2 Emission Estimation Service.
Uses an explicitly labeled cubic speed approximation for propulsion fuel
and separate auxiliary generator consumption during anchorage waiting.
NOT an actual certified ship engine performance model.
"""

CO2_FACTOR_TONNES_PER_TONNE_FUEL = 3.114  # Standard IMO marine fuel CO2 factor (approx.)


def estimate_propulsion_fuel_rate_tph(
    speed_knots: float,
    propulsion_coeff: float,
    weather_resistance_factor: float = 1.0,
) -> float:
    """Cubic law approximation: Fuel rate (t/h) = k * V^3 * weather_factor."""
    v = max(0.0, speed_knots)
    return propulsion_coeff * (v ** 3) * weather_resistance_factor / 24.0


def compute_voyage_fuel_and_co2(
    *,
    distance_nm: float,
    speed_knots: float,
    anchorage_wait_hours: float,
    propulsion_coeff: float,
    aux_fuel_tpd: float,
    weather_resistance_factor: float = 1.0,
) -> dict:
    safe_speed = max(1.0, speed_knots)
    sailing_hours = distance_nm / safe_speed
    sailing_fuel_rate_tph = estimate_propulsion_fuel_rate_tph(
        safe_speed, propulsion_coeff, weather_resistance_factor
    )
    # Auxiliary engine runs at sea too (smaller load) and at anchorage
    aux_tph = aux_fuel_tpd / 24.0
    sailing_fuel_tonnes = sailing_fuel_rate_tph * sailing_hours + (aux_tph * 0.45 * sailing_hours)
    anchorage_fuel_tonnes = aux_tph * max(0.0, anchorage_wait_hours)
    total_fuel_tonnes = sailing_fuel_tonnes + anchorage_fuel_tonnes
    co2_tonnes = total_fuel_tonnes * CO2_FACTOR_TONNES_PER_TONNE_FUEL

    return {
        "sailing_hours": round(sailing_hours, 2),
        "anchorage_wait_hours": round(max(0.0, anchorage_wait_hours), 2),
        "sailing_fuel_tonnes": round(sailing_fuel_tonnes, 3),
        "anchorage_fuel_tonnes": round(anchorage_fuel_tonnes, 3),
        "total_fuel_tonnes": round(total_fuel_tonnes, 3),
        "co2_tonnes": round(co2_tonnes, 3),
    }
