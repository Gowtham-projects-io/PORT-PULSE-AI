from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    username = Column(String(100), unique=True, nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    organization = Column(String(255), default="PORT PULSE Maritime Authority")
    role = Column(String(50), nullable=False, default="viewer", index=True)
    # Roles: administrator | port_operator | shipping_operator | viewer
    hashed_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    assigned_vessel_imos = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Vessel(Base):
    __tablename__ = "vessels"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, index=True)
    imo = Column(String(20), unique=True, nullable=False, index=True)
    mmsi = Column(String(20), unique=True, nullable=False, index=True)
    vessel_type = Column(String(80), nullable=False, index=True)
    # Container Ship, Bulk Carrier, Oil Tanker, General Cargo, Coastal Feeder, Tug/Support
    flag = Column(String(80), default="India")
    length_m = Column(Float, default=180.0)
    beam_m = Column(Float, default=28.0)
    draught_m = Column(Float, default=9.5)
    dwt = Column(Float, default=28000.0)
    min_speed_knots = Column(Float, default=7.0)
    max_speed_knots = Column(Float, default=21.0)
    design_speed_knots = Column(Float, default=15.0)
    propulsion_coeff = Column(Float, default=0.0115)  # tonnes/hr at V^3 scaling
    aux_fuel_tpd = Column(Float, default=2.8)  # tonnes/day auxiliary generator at anchorage

    latitude = Column(Float, nullable=False, default=11.7186)
    longitude = Column(Float, nullable=False, default=79.88)
    geom_wkt = Column(String(120), nullable=True)  # PostGIS POINT WKT mirror
    speed_knots = Column(Float, default=12.0)
    heading_deg = Column(Float, default=270.0)
    course_deg = Column(Float, default=270.0)
    destination = Column(String(120), default="Cuddalore Port (INCUD)")
    port_code = Column(String(20), default="INCUD", index=True)
    eta = Column(DateTime(timezone=True), nullable=True)
    operational_status = Column(String(40), default="Approaching", index=True)
    # Sailing, Approaching, Anchored, Waiting, Berthed, Departed
    data_source = Column(String(30), default="SIMULATED")  # LIVE | HISTORICAL | SIMULATED | MANUAL
    last_ais_update = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    ais_positions = relationship("AISPosition", back_populates="vessel", cascade="all, delete-orphan")
    berth_assignments = relationship("BerthAssignment", back_populates="vessel")
    fuel_estimates = relationship("FuelEstimate", back_populates="vessel")
    historical_movements = relationship("HistoricalVesselMovement", back_populates="vessel")


class AISPosition(Base):
    __tablename__ = "ais_positions"

    id = Column(Integer, primary_key=True, index=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id", ondelete="CASCADE"), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    geom_wkt = Column(String(120), nullable=True)
    speed_knots = Column(Float, nullable=False)
    course_deg = Column(Float, nullable=False)
    heading_deg = Column(Float, nullable=False)
    nav_status = Column(String(50), default="Under way using engine")
    data_source = Column(String(30), default="SIMULATED")
    recorded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    vessel = relationship("Vessel", back_populates="ais_positions")

    __table_args__ = (Index("ix_ais_vessel_time", "vessel_id", "recorded_at"),)


class Berth(Base):
    __tablename__ = "berths"

    id = Column(Integer, primary_key=True, index=True)
    port_code = Column(String(20), nullable=False, default="INCUD", index=True)
    port_name = Column(String(120), nullable=False, default="Cuddalore Port (Demo)")
    berth_code = Column(String(30), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    terminal = Column(String(120), default="Main Cargo Terminal")
    max_length_m = Column(Float, default=220.0)
    max_draught_m = Column(Float, default=12.0)
    cranes_count = Column(Integer, default=2)
    latitude = Column(Float, nullable=False, default=11.716)
    longitude = Column(Float, nullable=False, default=79.779)
    geom_wkt = Column(String(120), nullable=True)

    # Physical status vs Operational status (Section 15)
    physical_status = Column(String(40), nullable=False, default="Empty")
    # Empty | Occupied
    operational_status = Column(String(40), nullable=False, default="Available", index=True)
    # Available | Occupied | Reserved | Maintenance | Temporarily Unavailable
    is_prototype_assumption = Column(Boolean, default=True)
    notes = Column(Text, default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    assignments = relationship("BerthAssignment", back_populates="berth", cascade="all, delete-orphan")
    predictions = relationship("BerthPrediction", back_populates="berth", cascade="all, delete-orphan")
    restrictions = relationship("OperationalRestriction", back_populates="berth")


class BerthAssignment(Base):
    __tablename__ = "berth_assignments"

    id = Column(Integer, primary_key=True, index=True)
    berth_id = Column(Integer, ForeignKey("berths.id", ondelete="CASCADE"), nullable=False, index=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id", ondelete="SET NULL"), nullable=True, index=True)
    vessel_name_snapshot = Column(String(200), nullable=False)
    status = Column(String(40), nullable=False, default="Scheduled")
    # Scheduled | Active | Delayed | Completed | Cancelled
    arrival_time = Column(DateTime(timezone=True), nullable=False)
    expected_departure = Column(DateTime(timezone=True), nullable=False)
    cargo_type = Column(String(100), default="Containerized / General")
    cargo_handling_hours = Column(Float, default=18.0)
    delay_hours = Column(Float, default=0.0)
    delay_reason = Column(String(255), default="")
    data_source = Column(String(30), default="SIMULATED")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    berth = relationship("Berth", back_populates="assignments")
    vessel = relationship("Vessel", back_populates="berth_assignments")


class PortEvent(Base):
    __tablename__ = "port_events"

    id = Column(Integer, primary_key=True, index=True)
    port_code = Column(String(20), default="INCUD", index=True)
    berth_id = Column(Integer, ForeignKey("berths.id", ondelete="SET NULL"), nullable=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id", ondelete="SET NULL"), nullable=True)
    event_type = Column(String(80), nullable=False, index=True)
    # CargoDelay | BerthUpdate | VesselArrival | VesselDeparture | Restriction | Maintenance | Simulation
    description = Column(Text, nullable=False)
    impact_hours = Column(Float, default=0.0)
    created_by = Column(String(100), default="system")
    data_source = Column(String(30), default="MANUAL")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class WeatherRecord(Base):
    __tablename__ = "weather_records"

    id = Column(Integer, primary_key=True, index=True)
    port_code = Column(String(20), default="INCUD", index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    wind_speed_knots = Column(Float, nullable=False)
    wind_direction_deg = Column(Float, nullable=False)
    wave_height_m = Column(Float, nullable=False)
    wave_period_s = Column(Float, nullable=False)
    wave_direction_deg = Column(Float, nullable=False)
    current_velocity_knots = Column(Float, default=0.8)
    tide_height_m = Column(Float, default=1.1)
    tide_state = Column(String(30), default="Rising")
    severity_level = Column(String(30), default="LOW")  # LOW | MODERATE | HIGH
    operational_impact_note = Column(Text, default="")
    data_source = Column(String(30), default="SIMULATED")  # LIVE | SIMULATED
    provider = Column(String(80), default="Open-Meteo Marine / Fallback")
    recorded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class BerthPrediction(Base):
    __tablename__ = "berth_predictions"

    id = Column(Integer, primary_key=True, index=True)
    berth_id = Column(Integer, ForeignKey("berths.id", ondelete="CASCADE"), nullable=False, index=True)
    predicted_release_time = Column(DateTime(timezone=True), nullable=False)
    window_start = Column(DateTime(timezone=True), nullable=False)
    window_end = Column(DateTime(timezone=True), nullable=False)
    confidence_score = Column(Float, nullable=False)  # 0-100
    estimated_delay_hours = Column(Float, default=0.0)
    uncertainty_hours = Column(Float, default=1.5)
    contributing_factors = Column(JSON, default=list)
    model_name = Column(String(100), default="XGBoost-Synthetic-PortTurnaround-v1")
    is_synthetic_model = Column(Boolean, default=True)
    data_freshness = Column(String(60), default="Fresh (< 5 min)")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    berth = relationship("Berth", back_populates="predictions")


class FuelEstimate(Base):
    __tablename__ = "fuel_estimates"

    id = Column(Integer, primary_key=True, index=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id", ondelete="CASCADE"), nullable=False, index=True)
    remaining_distance_nm = Column(Float, nullable=False)
    traditional_speed_knots = Column(Float, nullable=False)
    optimized_speed_knots = Column(Float, nullable=False)
    traditional_fuel_tonnes = Column(Float, nullable=False)
    optimized_fuel_tonnes = Column(Float, nullable=False)
    fuel_saved_tonnes = Column(Float, nullable=False)
    co2_avoided_tonnes = Column(Float, nullable=False)
    waiting_reduced_hours = Column(Float, nullable=False)
    estimated_cost_savings_usd = Column(Float, nullable=False)
    is_estimate = Column(Boolean, default=True)
    data_source = Column(String(30), default="SIMULATED")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    vessel = relationship("Vessel", back_populates="fuel_estimates")


class OperationalRestriction(Base):
    __tablename__ = "operational_restrictions"

    id = Column(Integer, primary_key=True, index=True)
    port_code = Column(String(20), default="INCUD", index=True)
    berth_id = Column(Integer, ForeignKey("berths.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(60), nullable=False, index=True)
    # Berth Maintenance | Emergency Closure | Weather Restriction | Naval/Security Restriction | Port Restriction
    severity = Column(String(30), default="HIGH")
    reason = Column(Text, nullable=False)
    zone_wkt = Column(Text, nullable=True)  # PostGIS Polygon WKT if zone restriction
    start_time = Column(DateTime(timezone=True), nullable=False)
    end_time = Column(DateTime(timezone=True), nullable=False)
    is_active = Column(Boolean, default=True, index=True)
    entered_by = Column(String(120), default="Port Operator")
    data_source = Column(String(30), default="MANUAL")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    berth = relationship("Berth", back_populates="restrictions")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_code = Column(String(40), unique=True, nullable=False, index=True)
    severity = Column(String(20), nullable=False, index=True)  # LOW | MODERATE | HIGH | CRITICAL
    category = Column(String(60), nullable=False, index=True)
    # VesselETA | BerthDelay | Congestion | Weather | AISFeed | OperationalRestriction | TrafficConflict
    affected_vessel = Column(String(200), nullable=True)
    affected_berth = Column(String(80), nullable=True)
    reason = Column(Text, nullable=False)
    source = Column(String(100), nullable=False, default="PORT PULSE Engine")
    recommended_review = Column(Text, nullable=False)
    data_source = Column(String(30), default="SIMULATED")
    is_acknowledged = Column(Boolean, default=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"

    id = Column(Integer, primary_key=True, index=True)
    scenario_key = Column(String(60), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    parameters = Column(JSON, default=dict)
    results = Column(JSON, default=dict)
    data_source = Column(String(30), default="SIMULATED")
    last_run_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class HistoricalVesselMovement(Base):
    __tablename__ = "historical_vessel_movements"

    id = Column(Integer, primary_key=True, index=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id", ondelete="SET NULL"), nullable=True, index=True)
    vessel_name = Column(String(200), nullable=False)
    port_code = Column(String(20), default="INCUD", index=True)
    berth_code = Column(String(30), nullable=False)
    arrived_at = Column(DateTime(timezone=True), nullable=False, index=True)
    berthed_at = Column(DateTime(timezone=True), nullable=False)
    departed_at = Column(DateTime(timezone=True), nullable=False)
    anchorage_wait_hours = Column(Float, nullable=False)
    turnaround_hours = Column(Float, nullable=False)
    predicted_berth_ready_at = Column(DateTime(timezone=True), nullable=True)
    actual_berth_ready_at = Column(DateTime(timezone=True), nullable=True)
    fuel_used_tonnes = Column(Float, default=0.0)
    co2_tonnes = Column(Float, default=0.0)
    data_source = Column(String(30), default="HISTORICAL")

    vessel = relationship("Vessel", back_populates="historical_movements")
