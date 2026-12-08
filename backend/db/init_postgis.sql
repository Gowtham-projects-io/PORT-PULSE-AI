-- PORT PULSE PostgreSQL + PostGIS Schema Reference
-- Run on PostgreSQL 15+ with PostGIS 3+ enabled

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    organization VARCHAR(255) DEFAULT 'PORT PULSE Maritime Authority',
    role VARCHAR(50) NOT NULL DEFAULT 'viewer',
    hashed_password VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_vessel_imos JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vessels (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    imo VARCHAR(20) UNIQUE NOT NULL,
    mmsi VARCHAR(20) UNIQUE NOT NULL,
    vessel_type VARCHAR(80) NOT NULL,
    flag VARCHAR(80) DEFAULT 'India',
    length_m DOUBLE PRECISION DEFAULT 180.0,
    beam_m DOUBLE PRECISION DEFAULT 28.0,
    draught_m DOUBLE PRECISION DEFAULT 9.5,
    dwt DOUBLE PRECISION DEFAULT 28000.0,
    min_speed_knots DOUBLE PRECISION DEFAULT 7.0,
    max_speed_knots DOUBLE PRECISION DEFAULT 21.0,
    design_speed_knots DOUBLE PRECISION DEFAULT 15.0,
    propulsion_coeff DOUBLE PRECISION DEFAULT 0.0115,
    aux_fuel_tpd DOUBLE PRECISION DEFAULT 2.8,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom GEOGRAPHY(POINT, 4326),
    speed_knots DOUBLE PRECISION DEFAULT 12.0,
    heading_deg DOUBLE PRECISION DEFAULT 270.0,
    course_deg DOUBLE PRECISION DEFAULT 270.0,
    destination VARCHAR(120) DEFAULT 'Cuddalore Port (INCUD)',
    port_code VARCHAR(20) DEFAULT 'INCUD',
    eta TIMESTAMPTZ,
    operational_status VARCHAR(40) DEFAULT 'Approaching',
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    last_ais_update TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vessels_geom ON vessels USING GIST (geom);

CREATE TABLE IF NOT EXISTS ais_positions (
    id SERIAL PRIMARY KEY,
    vessel_id INTEGER NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom GEOGRAPHY(POINT, 4326),
    speed_knots DOUBLE PRECISION NOT NULL,
    course_deg DOUBLE PRECISION NOT NULL,
    heading_deg DOUBLE PRECISION NOT NULL,
    nav_status VARCHAR(50) DEFAULT 'Under way using engine',
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ais_positions_geom ON ais_positions USING GIST (geom);

CREATE TABLE IF NOT EXISTS berths (
    id SERIAL PRIMARY KEY,
    port_code VARCHAR(20) NOT NULL DEFAULT 'INCUD',
    port_name VARCHAR(120) NOT NULL DEFAULT 'Cuddalore Port (Demo)',
    berth_code VARCHAR(30) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    terminal VARCHAR(120) DEFAULT 'Main Cargo Terminal',
    max_length_m DOUBLE PRECISION DEFAULT 220.0,
    max_draught_m DOUBLE PRECISION DEFAULT 12.0,
    cranes_count INTEGER DEFAULT 2,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom GEOGRAPHY(POINT, 4326),
    physical_status VARCHAR(40) NOT NULL DEFAULT 'Empty',
    operational_status VARCHAR(40) NOT NULL DEFAULT 'Available',
    is_prototype_assumption BOOLEAN DEFAULT TRUE,
    notes TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS berth_assignments (
    id SERIAL PRIMARY KEY,
    berth_id INTEGER NOT NULL REFERENCES berths(id) ON DELETE CASCADE,
    vessel_id INTEGER REFERENCES vessels(id) ON DELETE SET NULL,
    vessel_name_snapshot VARCHAR(200) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Scheduled',
    arrival_time TIMESTAMPTZ NOT NULL,
    expected_departure TIMESTAMPTZ NOT NULL,
    cargo_type VARCHAR(100) DEFAULT 'Containerized / General',
    cargo_handling_hours DOUBLE PRECISION DEFAULT 18.0,
    delay_hours DOUBLE PRECISION DEFAULT 0.0,
    delay_reason VARCHAR(255) DEFAULT '',
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS port_events (
    id SERIAL PRIMARY KEY,
    port_code VARCHAR(20) DEFAULT 'INCUD',
    berth_id INTEGER REFERENCES berths(id) ON DELETE SET NULL,
    vessel_id INTEGER REFERENCES vessels(id) ON DELETE SET NULL,
    event_type VARCHAR(80) NOT NULL,
    description TEXT NOT NULL,
    impact_hours DOUBLE PRECISION DEFAULT 0.0,
    created_by VARCHAR(100) DEFAULT 'system',
    data_source VARCHAR(30) DEFAULT 'MANUAL',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weather_records (
    id SERIAL PRIMARY KEY,
    port_code VARCHAR(20) DEFAULT 'INCUD',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    wind_speed_knots DOUBLE PRECISION NOT NULL,
    wind_direction_deg DOUBLE PRECISION NOT NULL,
    wave_height_m DOUBLE PRECISION NOT NULL,
    wave_period_s DOUBLE PRECISION NOT NULL,
    wave_direction_deg DOUBLE PRECISION NOT NULL,
    current_velocity_knots DOUBLE PRECISION DEFAULT 0.8,
    tide_height_m DOUBLE PRECISION DEFAULT 1.1,
    tide_state VARCHAR(30) DEFAULT 'Rising',
    severity_level VARCHAR(30) DEFAULT 'LOW',
    operational_impact_note TEXT DEFAULT '',
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    provider VARCHAR(80) DEFAULT 'Open-Meteo Marine / Fallback',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS berth_predictions (
    id SERIAL PRIMARY KEY,
    berth_id INTEGER NOT NULL REFERENCES berths(id) ON DELETE CASCADE,
    predicted_release_time TIMESTAMPTZ NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    window_end TIMESTAMPTZ NOT NULL,
    confidence_score DOUBLE PRECISION NOT NULL,
    estimated_delay_hours DOUBLE PRECISION DEFAULT 0.0,
    uncertainty_hours DOUBLE PRECISION DEFAULT 1.5,
    contributing_factors JSONB DEFAULT '[]'::jsonb,
    model_name VARCHAR(100) DEFAULT 'XGBoost-Synthetic-PortTurnaround-v1',
    is_synthetic_model BOOLEAN DEFAULT TRUE,
    data_freshness VARCHAR(60) DEFAULT 'Fresh (< 5 min)',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fuel_estimates (
    id SERIAL PRIMARY KEY,
    vessel_id INTEGER NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
    remaining_distance_nm DOUBLE PRECISION NOT NULL,
    traditional_speed_knots DOUBLE PRECISION NOT NULL,
    optimized_speed_knots DOUBLE PRECISION NOT NULL,
    traditional_fuel_tonnes DOUBLE PRECISION NOT NULL,
    optimized_fuel_tonnes DOUBLE PRECISION NOT NULL,
    fuel_saved_tonnes DOUBLE PRECISION NOT NULL,
    co2_avoided_tonnes DOUBLE PRECISION NOT NULL,
    waiting_reduced_hours DOUBLE PRECISION NOT NULL,
    estimated_cost_savings_usd DOUBLE PRECISION NOT NULL,
    is_estimate BOOLEAN DEFAULT TRUE,
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS operational_restrictions (
    id SERIAL PRIMARY KEY,
    port_code VARCHAR(20) DEFAULT 'INCUD',
    berth_id INTEGER REFERENCES berths(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(60) NOT NULL,
    severity VARCHAR(30) DEFAULT 'HIGH',
    reason TEXT NOT NULL,
    zone_geom GEOGRAPHY(POLYGON, 4326),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    entered_by VARCHAR(120) DEFAULT 'Port Operator',
    data_source VARCHAR(30) DEFAULT 'MANUAL',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    alert_code VARCHAR(40) UNIQUE NOT NULL,
    severity VARCHAR(20) NOT NULL,
    category VARCHAR(60) NOT NULL,
    affected_vessel VARCHAR(200),
    affected_berth VARCHAR(80),
    reason TEXT NOT NULL,
    source VARCHAR(100) NOT NULL DEFAULT 'PORT PULSE Engine',
    recommended_review TEXT NOT NULL,
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    is_acknowledged BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulation_scenarios (
    id SERIAL PRIMARY KEY,
    scenario_key VARCHAR(60) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    parameters JSONB DEFAULT '{}'::jsonb,
    results JSONB DEFAULT '{}'::jsonb,
    data_source VARCHAR(30) DEFAULT 'SIMULATED',
    last_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS historical_vessel_movements (
    id SERIAL PRIMARY KEY,
    vessel_id INTEGER REFERENCES vessels(id) ON DELETE SET NULL,
    vessel_name VARCHAR(200) NOT NULL,
    port_code VARCHAR(20) DEFAULT 'INCUD',
    berth_code VARCHAR(30) NOT NULL,
    arrived_at TIMESTAMPTZ NOT NULL,
    berthed_at TIMESTAMPTZ NOT NULL,
    departed_at TIMESTAMPTZ NOT NULL,
    anchorage_wait_hours DOUBLE PRECISION NOT NULL,
    turnaround_hours DOUBLE PRECISION NOT NULL,
    predicted_berth_ready_at TIMESTAMPTZ,
    actual_berth_ready_at TIMESTAMPTZ,
    fuel_used_tonnes DOUBLE PRECISION DEFAULT 0.0,
    co2_tonnes DOUBLE PRECISION DEFAULT 0.0,
    data_source VARCHAR(30) DEFAULT 'HISTORICAL'
);
