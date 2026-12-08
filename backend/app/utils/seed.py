from datetime import datetime, timedelta, timezone
import math
from sqlalchemy.orm import Session

from ..models import (
    AISPosition,
    Alert,
    Berth,
    BerthAssignment,
    FuelEstimate,
    HistoricalVesselMovement,
    OperationalRestriction,
    PortEvent,
    SimulationScenario,
    User,
    Vessel,
    WeatherRecord,
)
from ..services.prediction_service import compute_and_store_berth_predictions
from ..services.simulation_service import SCENARIO_CATALOG, run_digital_twin_simulation
from .security import hash_password


def seed_initial_data(db: Session):
    now = datetime.now(timezone.utc)

    # 1. Users (4 required roles)
    if db.query(User).count() == 0:
        users = [
            User(
                email="admin@portpulse.io",
                username="admin",
                full_name="Capt. Arjun Nair",
                organization="PORT PULSE Maritime Command",
                role="administrator",
                hashed_password=hash_password("Admin@123"),
                assigned_vessel_imos=[],
            ),
            User(
                email="operator@portpulse.io",
                username="port_op",
                full_name="Meera Krishnan",
                organization="Cuddalore Port Operations Control",
                role="port_operator",
                hashed_password=hash_password("PortOp@123"),
                assigned_vessel_imos=[],
            ),
            User(
                email="shipping@portpulse.io",
                username="ship_op",
                full_name="Vikram Rao",
                organization="Bay of Bengal Container Lines",
                role="shipping_operator",
                hashed_password=hash_password("ShipOp@123"),
                assigned_vessel_imos=["9741235", "9812044", "9654312"],
            ),
            User(
                email="viewer@portpulse.io",
                username="viewer",
                full_name="Ananya Menon",
                organization="Maritime Sustainability Directorate",
                role="viewer",
                hashed_password=hash_password("Viewer@123"),
                assigned_vessel_imos=[],
            ),
        ]
        db.add_all(users)
        db.commit()

    # 2. Berths (Cuddalore Port with 2 prototype demonstration berth slots)
    if db.query(Berth).count() == 0:
        berths = [
            Berth(
                port_code="INCUD",
                port_name="Cuddalore Port (Demo)",
                berth_code="CUD-B1",
                name="Berth B1 — East Quay Container",
                terminal="Cuddalore Main Cargo Terminal",
                max_length_m=215.0,
                max_draught_m=11.5,
                cranes_count=2,
                latitude=11.7165,
                longitude=79.7795,
                geom_wkt="POINT(79.7795 11.7165)",
                physical_status="Occupied",
                operational_status="Occupied",
                is_prototype_assumption=True,
                notes="Prototype demonstration berth slot #1 at Cuddalore Port (not live confirmed availability).",
            ),
            Berth(
                port_code="INCUD",
                port_name="Cuddalore Port (Demo)",
                berth_code="CUD-B2",
                name="Berth B2 — Multi-Purpose Bulk/Feeder",
                terminal="Cuddalore Main Cargo Terminal",
                max_length_m=195.0,
                max_draught_m=10.5,
                cranes_count=2,
                latitude=11.7138,
                longitude=79.7788,
                geom_wkt="POINT(79.7788 11.7138)",
                physical_status="Empty",
                operational_status="Available",
                is_prototype_assumption=True,
                notes="Prototype demonstration berth slot #2 at Cuddalore Port (not live confirmed availability).",
            ),
        ]
        db.add_all(berths)
        db.commit()

    # 3. Vessels (8 realistic vessels in Cuddalore / Bay of Bengal corridor)
    if db.query(Vessel).count() == 0:
        vessels_data = [
            {
                "name": "MV Coromandel Express",
                "imo": "9741235",
                "mmsi": "419001245",
                "vessel_type": "Container Ship",
                "flag": "India",
                "length_m": 186.0,
                "beam_m": 28.4,
                "draught_m": 9.8,
                "dwt": 29500.0,
                "min_speed_knots": 8.0,
                "max_speed_knots": 20.5,
                "design_speed_knots": 15.0,
                "propulsion_coeff": 0.0118,
                "aux_fuel_tpd": 3.1,
                "latitude": 11.7165,
                "longitude": 79.7795,
                "speed_knots": 0.0,
                "heading_deg": 182.0,
                "course_deg": 182.0,
                "eta": now - timedelta(hours=8),
                "operational_status": "Berthed",
                "last_ais_update": now - timedelta(minutes=2),
            },
            {
                "name": "MV Bay Meridian",
                "imo": "9812044",
                "mmsi": "419002881",
                "vessel_type": "Container Ship",
                "flag": "Singapore",
                "length_m": 198.0,
                "beam_m": 30.2,
                "draught_m": 10.2,
                "dwt": 34000.0,
                "min_speed_knots": 8.5,
                "max_speed_knots": 21.0,
                "design_speed_knots": 16.0,
                "propulsion_coeff": 0.0124,
                "aux_fuel_tpd": 3.4,
                "latitude": 11.762,
                "longitude": 79.965,
                "speed_knots": 15.8,
                "heading_deg": 254.0,
                "course_deg": 254.0,
                "eta": now + timedelta(hours=7.5),
                "operational_status": "Approaching",
                "last_ais_update": now - timedelta(minutes=1),
            },
            {
                "name": "MV Kaveri Horizon",
                "imo": "9654312",
                "mmsi": "419003912",
                "vessel_type": "Coastal Feeder",
                "flag": "India",
                "length_m": 148.0,
                "beam_m": 22.8,
                "draught_m": 7.9,
                "dwt": 15200.0,
                "min_speed_knots": 7.0,
                "max_speed_knots": 17.5,
                "design_speed_knots": 13.5,
                "propulsion_coeff": 0.0086,
                "aux_fuel_tpd": 2.1,
                "latitude": 11.688,
                "longitude": 79.845,
                "speed_knots": 0.3,
                "heading_deg": 310.0,
                "course_deg": 310.0,
                "eta": now - timedelta(hours=2),
                "operational_status": "Anchored",
                "last_ais_update": now - timedelta(minutes=3),
            },
            {
                "name": "MV Deccan Bulk",
                "imo": "9532109",
                "mmsi": "563091422",
                "vessel_type": "Bulk Carrier",
                "flag": "Panama",
                "length_m": 190.0,
                "beam_m": 32.0,
                "draught_m": 10.6,
                "dwt": 42000.0,
                "min_speed_knots": 7.5,
                "max_speed_knots": 16.5,
                "design_speed_knots": 13.2,
                "propulsion_coeff": 0.0132,
                "aux_fuel_tpd": 2.9,
                "latitude": 11.671,
                "longitude": 79.862,
                "speed_knots": 0.2,
                "heading_deg": 285.0,
                "course_deg": 285.0,
                "eta": now - timedelta(hours=3.5),
                "operational_status": "Waiting",
                "last_ais_update": now - timedelta(minutes=4),
            },
            {
                "name": "MV Andaman Voyager",
                "imo": "9788420",
                "mmsi": "419005772",
                "vessel_type": "Container Ship",
                "flag": "India",
                "length_m": 204.0,
                "beam_m": 31.0,
                "draught_m": 10.4,
                "dwt": 36500.0,
                "min_speed_knots": 8.0,
                "max_speed_knots": 21.5,
                "design_speed_knots": 16.2,
                "propulsion_coeff": 0.0128,
                "aux_fuel_tpd": 3.5,
                "latitude": 11.835,
                "longitude": 80.240,
                "speed_knots": 16.4,
                "heading_deg": 252.0,
                "course_deg": 252.0,
                "eta": now + timedelta(hours=13.5),
                "operational_status": "Approaching",
                "last_ais_update": now - timedelta(minutes=2),
            },
            {
                "name": "MT Cauvery Star",
                "imo": "9611890",
                "mmsi": "419008341",
                "vessel_type": "Oil Tanker",
                "flag": "Marshall Islands",
                "length_m": 176.0,
                "beam_m": 27.6,
                "draught_m": 9.4,
                "dwt": 26500.0,
                "min_speed_knots": 7.0,
                "max_speed_knots": 16.8,
                "design_speed_knots": 13.8,
                "propulsion_coeff": 0.0112,
                "aux_fuel_tpd": 2.7,
                "latitude": 11.615,
                "longitude": 80.115,
                "speed_knots": 12.6,
                "heading_deg": 304.0,
                "course_deg": 304.0,
                "eta": now + timedelta(hours=19.0),
                "operational_status": "Sailing",
                "last_ais_update": now - timedelta(minutes=2),
            },
            {
                "name": "MV Pondicherry Trader",
                "imo": "9490122",
                "mmsi": "419004519",
                "vessel_type": "General Cargo",
                "flag": "India",
                "length_m": 138.0,
                "beam_m": 21.5,
                "draught_m": 7.4,
                "dwt": 12800.0,
                "min_speed_knots": 6.8,
                "max_speed_knots": 16.0,
                "design_speed_knots": 12.8,
                "propulsion_coeff": 0.0081,
                "aux_fuel_tpd": 1.9,
                "latitude": 11.795,
                "longitude": 79.920,
                "speed_knots": 11.2,
                "heading_deg": 236.0,
                "course_deg": 236.0,
                "eta": now + timedelta(hours=5.2),
                "operational_status": "Approaching",
                "last_ais_update": now - timedelta(minutes=29),  # Intentionally stale AIS demo
            },
            {
                "name": "MV Malabar Spirit",
                "imo": "9700318",
                "mmsi": "419009650",
                "vessel_type": "Coastal Feeder",
                "flag": "India",
                "length_m": 152.0,
                "beam_m": 23.6,
                "draught_m": 8.1,
                "dwt": 16800.0,
                "min_speed_knots": 7.2,
                "max_speed_knots": 18.0,
                "design_speed_knots": 14.0,
                "propulsion_coeff": 0.0091,
                "aux_fuel_tpd": 2.2,
                "latitude": 11.695,
                "longitude": 79.985,
                "speed_knots": 14.2,
                "heading_deg": 112.0,
                "course_deg": 112.0,
                "eta": now - timedelta(hours=24),
                "operational_status": "Departed",
                "last_ais_update": now - timedelta(minutes=5),
            },
        ]

        vessel_objs = []
        for vd in vessels_data:
            v = Vessel(
                **vd,
                geom_wkt=f"POINT({vd['longitude']} {vd['latitude']})",
                destination="Cuddalore Port (INCUD)",
                port_code="INCUD",
                data_source="SIMULATED",
            )
            vessel_objs.append(v)
        db.add_all(vessel_objs)
        db.commit()

        # Seed AIS movement trail for each vessel
        for v in vessel_objs:
            for step in range(5, 0, -1):
                back_lon = v.longitude + (0.018 * step if v.operational_status in ("Approaching", "Sailing") else 0.001 * step)
                back_lat = v.latitude + (0.006 * step if v.operational_status in ("Approaching", "Sailing") else 0.0005 * step)
                db.add(
                    AISPosition(
                        vessel_id=v.id,
                        latitude=round(back_lat, 5),
                        longitude=round(back_lon, 5),
                        geom_wkt=f"POINT({back_lon:.5f} {back_lat:.5f})",
                        speed_knots=v.speed_knots,
                        course_deg=v.course_deg,
                        heading_deg=v.heading_deg,
                        nav_status=v.operational_status,
                        data_source="SIMULATED",
                        recorded_at=now - timedelta(minutes=step * 15),
                    )
                )
        db.commit()

    # 4. Berth Assignments
    if db.query(BerthAssignment).count() == 0:
        b1 = db.query(Berth).filter(Berth.berth_code == "CUD-B1").first()
        b2 = db.query(Berth).filter(Berth.berth_code == "CUD-B2").first()
        v1 = db.query(Vessel).filter(Vessel.imo == "9741235").first()
        v2 = db.query(Vessel).filter(Vessel.imo == "9812044").first()
        v3 = db.query(Vessel).filter(Vessel.imo == "9654312").first()
        v5 = db.query(Vessel).filter(Vessel.imo == "9788420").first()

        if b1 and b2 and v1 and v2 and v3 and v5:
            assignments = [
                BerthAssignment(
                    berth_id=b1.id,
                    vessel_id=v1.id,
                    vessel_name_snapshot=v1.name,
                    status="Active",
                    arrival_time=now - timedelta(hours=8),
                    expected_departure=now + timedelta(hours=9),
                    cargo_type="Containerized Electronics & Textiles",
                    cargo_handling_hours=17.0,
                    delay_hours=1.5,
                    delay_reason="Minor crane spreader calibration",
                    data_source="SIMULATED",
                ),
                BerthAssignment(
                    berth_id=b1.id,
                    vessel_id=v2.id,
                    vessel_name_snapshot=v2.name,
                    status="Scheduled",
                    arrival_time=now + timedelta(hours=11),
                    expected_departure=now + timedelta(hours=31),
                    cargo_type="Import Containers",
                    cargo_handling_hours=20.0,
                    delay_hours=0.0,
                    data_source="SIMULATED",
                ),
                BerthAssignment(
                    berth_id=b2.id,
                    vessel_id=v3.id,
                    vessel_name_snapshot=v3.name,
                    status="Scheduled",
                    arrival_time=now + timedelta(hours=2),
                    expected_departure=now + timedelta(hours=18),
                    cargo_type="Coastal Feeder Cargo",
                    cargo_handling_hours=16.0,
                    delay_hours=0.0,
                    data_source="SIMULATED",
                ),
                BerthAssignment(
                    berth_id=b2.id,
                    vessel_id=v5.id,
                    vessel_name_snapshot=v5.name,
                    status="Scheduled",
                    arrival_time=now + timedelta(hours=20),
                    expected_departure=now + timedelta(hours=42),
                    cargo_type="Containerized Industrial Parts",
                    cargo_handling_hours=22.0,
                    delay_hours=0.0,
                    data_source="SIMULATED",
                ),
            ]
            db.add_all(assignments)
            db.commit()

    # 5. Initial Weather Record
    if db.query(WeatherRecord).count() == 0:
        db.add(
            WeatherRecord(
                port_code="INCUD",
                latitude=11.7186,
                longitude=79.7764,
                wind_speed_knots=13.8,
                wind_direction_deg=142.0,
                wave_height_m=1.28,
                wave_period_s=7.5,
                wave_direction_deg=132.0,
                current_velocity_knots=0.82,
                tide_height_m=1.14,
                tide_state="Rising",
                severity_level="LOW",
                operational_impact_note="Calm to slight sea state favorable for pilotage and continuous crane operations.",
                data_source="SIMULATED",
                provider="Simulated Bay of Bengal Baseline",
                recorded_at=now - timedelta(minutes=30),
            )
        )
        db.commit()

    # 6. Historical Vessel Movements (14 days synthetic history)
    if db.query(HistoricalVesselMovement).count() == 0:
        hist_names = [
            "MV Coromandel Express",
            "MV Bay Meridian",
            "MV Kaveri Horizon",
            "MV Deccan Bulk",
            "MV Andaman Voyager",
            "MT Cauvery Star",
        ]
        hist_rows = []
        for day in range(14, 0, -1):
            for slot in range(2):
                arr = now - timedelta(days=day, hours=slot * 11)
                wait_h = round(2.2 + 3.4 * abs(math.sin(day * 0.7 + slot)), 2)
                turn_h = round(16.5 + 5.2 * abs(math.cos(day * 0.5 + slot)), 2)
                berthed = arr + timedelta(hours=wait_h)
                dep = berthed + timedelta(hours=turn_h)
                pred_ready = berthed - timedelta(minutes=35 if day % 2 == 0 else -45)
                fuel_t = round(18.5 + wait_h * 0.25 + turn_h * 0.12, 2)
                hist_rows.append(
                    HistoricalVesselMovement(
                        vessel_name=hist_names[(day + slot) % len(hist_names)],
                        port_code="INCUD",
                        berth_code="CUD-B1" if slot == 0 else "CUD-B2",
                        arrived_at=arr,
                        berthed_at=berthed,
                        departed_at=dep,
                        anchorage_wait_hours=wait_h,
                        turnaround_hours=turn_h,
                        predicted_berth_ready_at=pred_ready,
                        actual_berth_ready_at=berthed,
                        fuel_used_tonnes=fuel_t,
                        co2_tonnes=round(fuel_t * 3.114, 2),
                        data_source="HISTORICAL",
                    )
                )
        db.add_all(hist_rows)
        db.commit()

    # 7. Initial Fuel Estimates (JIT history)
    if db.query(FuelEstimate).count() == 0:
        vessels = db.query(Vessel).limit(4).all()
        for idx, v in enumerate(vessels):
            saved = round(3.8 + idx * 1.4, 2)
            db.add(
                FuelEstimate(
                    vessel_id=v.id,
                    remaining_distance_nm=145.0 + idx * 35.0,
                    traditional_speed_knots=15.8,
                    optimized_speed_knots=11.6,
                    traditional_fuel_tonnes=round(18.4 + idx * 2.5, 2),
                    optimized_fuel_tonnes=round(18.4 + idx * 2.5 - saved, 2),
                    fuel_saved_tonnes=saved,
                    co2_avoided_tonnes=round(saved * 3.114, 2),
                    waiting_reduced_hours=round(5.2 + idx * 1.1, 1),
                    estimated_cost_savings_usd=round(saved * 620.0, 2),
                    is_estimate=True,
                    data_source="SIMULATED",
                    created_at=now - timedelta(hours=(idx + 1) * 6),
                )
            )
        db.commit()

    # 8. Initial Berth Predictions
    compute_and_store_berth_predictions(db)

    # 9. Operational Restrictions (1 historical inactive + 1 sample port notice)
    if db.query(OperationalRestriction).count() == 0:
        b2 = db.query(Berth).filter(Berth.berth_code == "CUD-B2").first()
        db.add(
            OperationalRestriction(
                port_code="INCUD",
                berth_id=b2.id if b2 else None,
                title="Scheduled Fender Inspection Window",
                category="Berth Maintenance",
                severity="MODERATE",
                reason="Routine fender torque inspection completed prior to current shift.",
                start_time=now - timedelta(hours=26),
                end_time=now - timedelta(hours=20),
                is_active=False,
                entered_by="Meera Krishnan",
                data_source="MANUAL",
            )
        )
        db.commit()

    # 10. Alerts covering all 7 categories
    if db.query(Alert).count() == 0:
        initial_alerts = [
            Alert(
                alert_code="ALT-1001",
                severity="MODERATE",
                category="BerthDelay",
                affected_vessel="MV Coromandel Express",
                affected_berth="CUD-B1",
                reason="Crane spreader calibration added +1.5h to unloading schedule at CUD-B1.",
                source="Berth Operations Control",
                recommended_review="Notify MV Bay Meridian to reduce approach speed via JIT Optimizer.",
                data_source="SIMULATED",
                created_at=now - timedelta(minutes=42),
            ),
            Alert(
                alert_code="ALT-1002",
                severity="HIGH",
                category="AISFeed",
                affected_vessel="MV Pondicherry Trader",
                affected_berth=None,
                reason="Last AIS position packet received 29 minutes ago (exceeds 20m freshness threshold).",
                source="AIS Freshness Monitor",
                recommended_review="Verify VHF/radar track and confirm AIS transponder status with vessel.",
                data_source="SIMULATED",
                created_at=now - timedelta(minutes=18),
            ),
            Alert(
                alert_code="ALT-1003",
                severity="MODERATE",
                category="Congestion",
                affected_vessel="MV Deccan Bulk",
                affected_berth="INCUD Anchorage",
                reason="2 vessels holding in outer anchorage while CUD-B1 completes container discharge.",
                source="Congestion Intelligence",
                recommended_review="Stagger incoming feeder ETA windows by 3-5 hours.",
                data_source="SIMULATED",
                created_at=now - timedelta(minutes=30),
            ),
            Alert(
                alert_code="ALT-1004",
                severity="LOW",
                category="VesselETA",
                affected_vessel="MV Bay Meridian",
                affected_berth="CUD-B1",
                reason="Optimized JIT ETA shifts arrival +3.5h to match CUD-B1 predicted release window.",
                source="JIT Speed Optimizer",
                recommended_review="Submit advisory speed 11.4 kn to Master & Shipping Operator.",
                data_source="SIMULATED",
                created_at=now - timedelta(minutes=55),
            ),
            Alert(
                alert_code="ALT-1005",
                severity="LOW",
                category="Weather",
                affected_vessel=None,
                affected_berth="INCUD",
                reason="Bay of Bengal SE swell 1.28m / wind 13.8 kn; operations within safe envelope.",
                source="Marine Weather Monitor",
                recommended_review="Continue standard 3-hour swell forecast watch.",
                data_source="SIMULATED",
                created_at=now - timedelta(hours=1),
            ),
            Alert(
                alert_code="ALT-1006",
                severity="MODERATE",
                category="TrafficConflict",
                affected_vessel="MV Bay Meridian / MV Pondicherry Trader",
                affected_berth="Approach Sector East",
                reason="Projected crossing trajectories within 1.4 NM CPA advisory zone in 42 minutes.",
                source="Traffic Conflict Awareness (Advisory)",
                recommended_review="Advisory only: VTS duty officer monitor approach corridor separation.",
                data_source="SIMULATED",
                created_at=now - timedelta(minutes=12),
            ),
        ]
        db.add_all(initial_alerts)
        db.commit()

    # 11. Simulation Scenarios
    if db.query(SimulationScenario).count() == 0:
        for sc in SCENARIO_CATALOG:
            res = run_digital_twin_simulation(sc["scenario_key"])
            db.add(
                SimulationScenario(
                    scenario_key=sc["scenario_key"],
                    name=sc["name"],
                    description=sc["description"],
                    parameters=res["parameters"],
                    results=res,
                    data_source="SIMULATED",
                    last_run_at=now,
                )
            )
        db.commit()

    # 12. Port Events
    if db.query(PortEvent).count() == 0:
        b1 = db.query(Berth).filter(Berth.berth_code == "CUD-B1").first()
        db.add(
            PortEvent(
                port_code="INCUD",
                berth_id=b1.id if b1 else None,
                event_type="CargoDelay",
                description="Spreader calibration delay logged on Berth B1 (+1.5h).",
                impact_hours=1.5,
                created_by="Meera Krishnan",
                data_source="MANUAL",
                created_at=now - timedelta(hours=1),
            )
        )
        db.commit()
