"""
SimPy Event-Driven Port Digital Twin Simulation Engine.
Runs discrete-event queueing simulations for all 6 required PORT PULSE scenarios
and computes both Traditional vs PORT PULSE JIT comparison metrics.
"""

from typing import Dict, List
import simpy

from .fuel_service import CO2_FACTOR_TONNES_PER_TONNE_FUEL


SCENARIO_CATALOG: List[Dict] = [
    {
        "scenario_key": "three_simultaneous_arrivals",
        "name": "Scenario 1: Three Vessels Arrive Simultaneously",
        "description": "Three cargo vessels arrive within a 45-minute window at a 2-berth terminal, creating anchorage queuing pressure.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 3,
            "arrival_spread_hours": 0.75,
            "cargo_hours": 18.0,
            "weather_factor": 1.0,
            "berth_unavailable": 0,
            "early_arrival_hours": 5.0,
        },
    },
    {
        "scenario_key": "one_berth_unavailable",
        "name": "Scenario 2: One Berth Becomes Unavailable",
        "description": "One of the demonstration berths enters unplanned maintenance, halving terminal capacity for 36 hours.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 4,
            "arrival_spread_hours": 16.0,
            "cargo_hours": 18.0,
            "weather_factor": 1.0,
            "berth_unavailable": 1,
            "early_arrival_hours": 6.0,
        },
    },
    {
        "scenario_key": "cargo_unloading_delayed",
        "name": "Scenario 3: Cargo Unloading Is Delayed",
        "description": "Crane fault and customs inspection extend active vessel cargo handling duration by +10 hours.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 3,
            "arrival_spread_hours": 10.0,
            "cargo_hours": 28.0,
            "weather_factor": 1.0,
            "berth_unavailable": 0,
            "early_arrival_hours": 8.0,
        },
    },
    {
        "scenario_key": "bad_weather_impact",
        "name": "Scenario 4: Bad Weather Affects Port Operations",
        "description": "Bay of Bengal swell (>2.6m) & 26 kn gusts reduce crane productivity by 30% and cap vessel approach speed.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 3,
            "arrival_spread_hours": 12.0,
            "cargo_hours": 22.0,
            "weather_factor": 1.32,
            "berth_unavailable": 0,
            "early_arrival_hours": 6.5,
        },
    },
    {
        "scenario_key": "operational_restriction_active",
        "name": "Scenario 5: Confirmed Operational Restriction Active",
        "description": "An authorized naval/security or emergency restriction closes one berth slot for 24 hours.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 3,
            "arrival_spread_hours": 14.0,
            "cargo_hours": 17.0,
            "weather_factor": 1.05,
            "berth_unavailable": 1,
            "early_arrival_hours": 9.0,
        },
    },
    {
        "scenario_key": "early_vessel_arrival",
        "name": "Scenario 6: Vessel Arrives Earlier Than Berth Readiness",
        "description": "Container vessel sails at 16.5 kn and reaches anchorage 10 hours before berth release, compared against JIT speed optimization.",
        "default_params": {
            "num_berths": 2,
            "arrivals_count": 2,
            "arrival_spread_hours": 12.0,
            "cargo_hours": 19.0,
            "weather_factor": 1.0,
            "berth_unavailable": 0,
            "early_arrival_hours": 10.0,
        },
    },
]


def _run_simpy_pass(
    *,
    active_berths: int,
    arrivals_count: int,
    arrival_spread_hours: float,
    cargo_hours: float,
    weather_factor: float,
    early_arrival_hours: float,
    jit_enabled: bool,
) -> Dict:
    env = simpy.Environment()
    berth_resource = simpy.Resource(env, capacity=max(1, active_berths))
    vessel_logs: List[Dict] = []

    def vessel_process(idx: int):
        base_arrival = (idx * (arrival_spread_hours / max(1, arrivals_count - 1))) if arrivals_count > 1 else 0.0
        # If JIT enabled, vessel slows down to arrive closer to predicted berth availability
        jit_shift = (early_arrival_hours * 0.72) if jit_enabled else 0.0
        arrival_t = base_arrival + jit_shift

        yield env.timeout(arrival_t)
        req_time = env.now
        with berth_resource.request() as req:
            yield req
            berth_start = env.now
            wait_h = max(0.0, berth_start - req_time)
            service_h = cargo_hours * weather_factor
            yield env.timeout(service_h)
            depart_t = env.now

            # Fuel model (explicitly labeled cubic approximation + aux wait)
            speed_kn = 11.4 if jit_enabled else 15.2
            sailing_h = 180.0 / speed_kn
            prop_fuel = (0.0115 * (speed_kn ** 3) * weather_factor / 24.0) * sailing_h
            aux_fuel = (2.8 / 24.0) * (wait_h + sailing_h * 0.45)
            total_fuel = prop_fuel + aux_fuel
            co2 = total_fuel * CO2_FACTOR_TONNES_PER_TONNE_FUEL

            vessel_logs.append(
                {
                    "vessel_label": f"MV Sim-Vessel {idx + 1}",
                    "arrival_hour": round(arrival_t, 2),
                    "berth_start_hour": round(berth_start, 2),
                    "departure_hour": round(depart_t, 2),
                    "wait_hours": round(wait_h, 2),
                    "speed_knots": speed_kn,
                    "fuel_tonnes": round(total_fuel, 2),
                    "co2_tonnes": round(co2, 2),
                }
            )

    for i in range(arrivals_count):
        env.process(vessel_process(i))

    env.run()

    avg_wait = sum(v["wait_hours"] for v in vessel_logs) / max(1, len(vessel_logs))
    max_wait = max((v["wait_hours"] for v in vessel_logs), default=0.0)
    total_fuel = sum(v["fuel_tonnes"] for v in vessel_logs)
    total_co2 = sum(v["co2_tonnes"] for v in vessel_logs)
    total_horizon = max((v["departure_hour"] for v in vessel_logs), default=24.0)

    return {
        "avg_wait_hours": round(avg_wait, 2),
        "max_wait_hours": round(max_wait, 2),
        "total_fuel_tonnes": round(total_fuel, 2),
        "total_co2_tonnes": round(total_co2, 2),
        "makespan_hours": round(total_horizon, 2),
        "vessels": vessel_logs,
    }


def run_digital_twin_simulation(scenario_key: str, overrides: Dict | None = None) -> Dict:
    template = next((s for s in SCENARIO_CATALOG if s["scenario_key"] == scenario_key), SCENARIO_CATALOG[0])
    params = {**template["default_params"], **(overrides or {})}

    total_berths = max(1, int(params.get("num_berths", 2)))
    unavail = min(total_berths - 1, max(0, int(params.get("berth_unavailable", 0))))
    active_berths = max(1, total_berths - unavail)

    arrivals_count = max(1, min(10, int(params.get("arrivals_count", 3))))
    arrival_spread = float(params.get("arrival_spread_hours", 8.0))
    cargo_hours = max(4.0, float(params.get("cargo_hours", 18.0)))
    weather_factor = max(0.8, float(params.get("weather_factor", 1.0)))
    early_arrival_hours = max(0.0, float(params.get("early_arrival_hours", 6.0)))

    traditional = _run_simpy_pass(
        active_berths=active_berths,
        arrivals_count=arrivals_count,
        arrival_spread_hours=arrival_spread,
        cargo_hours=cargo_hours,
        weather_factor=weather_factor,
        early_arrival_hours=early_arrival_hours,
        jit_enabled=False,
    )
    jit_optimized = _run_simpy_pass(
        active_berths=active_berths,
        arrivals_count=arrivals_count,
        arrival_spread_hours=arrival_spread,
        cargo_hours=cargo_hours,
        weather_factor=weather_factor,
        early_arrival_hours=early_arrival_hours,
        jit_enabled=True,
    )

    congestion_level = "LOW"
    if traditional["avg_wait_hours"] >= 8.0 or active_berths < total_berths:
        congestion_level = "HIGH"
    elif traditional["avg_wait_hours"] >= 3.0:
        congestion_level = "MODERATE"

    fuel_saved = round(max(0.0, traditional["total_fuel_tonnes"] - jit_optimized["total_fuel_tonnes"]), 2)
    co2_avoided = round(max(0.0, traditional["total_co2_tonnes"] - jit_optimized["total_co2_tonnes"]), 2)
    wait_reduced = round(max(0.0, traditional["avg_wait_hours"] - jit_optimized["avg_wait_hours"]), 2)

    return {
        "scenario_key": template["scenario_key"],
        "name": template["name"],
        "description": template["description"],
        "parameters": {
            "total_berths": total_berths,
            "active_berths": active_berths,
            "unavailable_berths": unavail,
            "arrivals_count": arrivals_count,
            "arrival_spread_hours": arrival_spread,
            "cargo_hours": cargo_hours,
            "weather_factor": weather_factor,
            "early_arrival_hours": early_arrival_hours,
        },
        "summary": {
            "updated_berth_availability": f"{active_berths} of {total_berths} operational",
            "congestion_level": congestion_level,
            "traditional_avg_wait_hours": traditional["avg_wait_hours"],
            "jit_avg_wait_hours": jit_optimized["avg_wait_hours"],
            "waiting_time_reduced_hours": wait_reduced,
            "traditional_fuel_tonnes": traditional["total_fuel_tonnes"],
            "jit_fuel_tonnes": jit_optimized["total_fuel_tonnes"],
            "fuel_saved_tonnes": fuel_saved,
            "co2_avoided_tonnes": co2_avoided,
        },
        "traditional": traditional,
        "jit_optimized": jit_optimized,
        "data_source": "SIMULATED",
        "engine": "SimPy Discrete-Event Queueing Engine",
    }
