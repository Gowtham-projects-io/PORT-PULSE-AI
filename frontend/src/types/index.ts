export type UserRole = 'administrator' | 'port_operator' | 'shipping_operator' | 'viewer';

export type DataSourceType = 'LIVE' | 'HISTORICAL' | 'SIMULATED' | 'MANUAL' | string;

export interface User {
  id: number;
  email: string;
  username: string;
  full_name: string;
  organization: string;
  role: UserRole;
  is_active: boolean;
  assigned_vessel_imos: string[];
  created_at: string;
}

export interface AISHistoryPoint {
  latitude: number;
  longitude: number;
  speed_knots: number;
  course_deg: number;
  recorded_at: string;
  data_source: DataSourceType;
}

export interface Vessel {
  id: number;
  name: string;
  imo: string;
  mmsi: string;
  vessel_type: string;
  flag: string;
  length_m: number;
  beam_m: number;
  draught_m: number;
  dwt: number;
  min_speed_knots: number;
  max_speed_knots: number;
  design_speed_knots: number;
  propulsion_coeff: number;
  aux_fuel_tpd: number;
  latitude: number;
  longitude: number;
  speed_knots: number;
  heading_deg: number;
  course_deg: number;
  destination: string;
  port_code: string;
  eta: string | null;
  operational_status: 'Sailing' | 'Approaching' | 'Anchored' | 'Waiting' | 'Berthed' | 'Departed';
  data_source: DataSourceType;
  last_ais_update: string;
  is_ais_stale: boolean;
  distance_to_port_nm: number;
  movement_history: AISHistoryPoint[];
}

export interface BerthAssignmentItem {
  id: number;
  vessel_id: number | null;
  vessel_name: string;
  status: string;
  arrival_time: string;
  expected_departure: string;
  cargo_type: string;
  cargo_handling_hours: number;
  delay_hours: number;
  delay_reason: string;
  data_source?: DataSourceType;
}

export interface ContributingFactor {
  factor: string;
  impact_hours: number;
  weight_pct: number;
  detail: string;
}

export interface BerthPredictionItem {
  berth_id?: number;
  berth_code?: string;
  berth_name?: string;
  physical_status?: string;
  operational_status?: string;
  predicted_release_time: string;
  window_start: string;
  window_end: string;
  confidence_score: number;
  estimated_delay_hours: number;
  uncertainty_hours: number;
  contributing_factors: ContributingFactor[];
  model_name?: string;
  is_synthetic_model: boolean;
  data_freshness: string;
  created_at?: string;
}

export interface Berth {
  id: number;
  port_code: string;
  port_name: string;
  berth_code: string;
  name: string;
  terminal: string;
  max_length_m: number;
  max_draught_m: number;
  cranes_count: number;
  latitude: number;
  longitude: number;
  physical_status: 'Empty' | 'Occupied';
  operational_status: 'Available' | 'Occupied' | 'Reserved' | 'Maintenance' | 'Temporarily Unavailable';
  is_prototype_assumption: boolean;
  notes: string;
  current_assignment: BerthAssignmentItem | null;
  schedule: BerthAssignmentItem[];
  active_restrictions: Array<{
    id: number;
    title: string;
    category: string;
    severity: string;
    reason: string;
    end_time: string;
  }>;
  latest_prediction: BerthPredictionItem | null;
}

export interface WeatherForecastPoint {
  time: string;
  wave_height_m: number;
  wave_period_s: number;
  wind_speed_knots: number;
  wind_direction_deg: number;
  tide_height_m: number;
}

export interface MarineWeather {
  port_code: string;
  latitude: number;
  longitude: number;
  wind_speed_knots: number;
  wind_direction_deg: number;
  wave_height_m: number;
  wave_period_s: number;
  wave_direction_deg: number;
  current_velocity_knots: number;
  tide_height_m: number;
  tide_state: string;
  severity_level: 'LOW' | 'MODERATE' | 'HIGH';
  operational_impact_note: string;
  impacts: {
    vessel_eta: string;
    port_operations: string;
    cargo_handling: string;
    berth_availability: string;
    anchorage_waiting: string;
  };
  data_source: DataSourceType;
  provider: string;
  incois_status: {
    configured: boolean;
    mode: string;
    note: string;
  };
  recorded_at: string;
  forecast: WeatherForecastPoint[];
}

export interface AlertItem {
  id: number;
  alert_code: string;
  severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  category: string;
  affected_vessel: string | null;
  affected_berth: string | null;
  reason: string;
  source: string;
  recommended_review: string;
  data_source: DataSourceType;
  is_acknowledged: boolean;
  created_at: string;
}

export interface RestrictionItem {
  id: number;
  port_code: string;
  berth_id: number | null;
  berth_code: string;
  title: string;
  category: string;
  severity: string;
  reason: string;
  start_time: string;
  end_time: string;
  is_active: boolean;
  entered_by: string;
  data_source: DataSourceType;
  created_at: string;
}

export interface OverviewData {
  kpis: {
    total_monitored_vessels: number;
    approaching_vessels: number;
    vessels_at_anchorage: number;
    occupied_berths: number;
    available_berths: number;
    total_berths: number;
    avg_anchorage_wait_hours: number;
    avg_turnaround_hours: number;
    predicted_fuel_savings_tonnes: number;
    estimated_co2_reduction_tonnes: number;
    estimated_fuel_consumed_tonnes: number;
    estimated_co2_emitted_tonnes: number;
    anchorage_wait_reduced_hours: number;
    berth_occupancy_pct: number;
    active_restrictions: number;
    congestion_level: 'LOW' | 'MODERATE' | 'HIGH';
  };
  congestion_forecasts: Record<
    '24h' | '48h' | '72h',
    { level: 'LOW' | 'MODERATE' | 'HIGH'; expected_arrivals: number; projected_wait_hours: number }
  >;
  daily_trend: Array<{
    date: string;
    vessel: string;
    anchorage_wait_h: number;
    turnaround_h: number;
    fuel_tonnes: number;
    co2_tonnes: number;
    predicted_vs_actual_err_h: number;
  }>;
  recent_alerts: AlertItem[];
  data_labels: Record<string, string>;
}

export interface JITResult {
  vessel_name: string;
  remaining_distance_nm: number;
  available_travel_hours: number;
  required_average_speed_knots: number;
  weather_speed_cap_knots: number;
  weather_resistance_factor: number;
  scenario_a_traditional: {
    speed_knots: number;
    estimated_arrival_time: string;
    sailing_hours: number;
    anchorage_wait_hours: number;
    sailing_fuel_tonnes: number;
    anchorage_fuel_tonnes: number;
    total_fuel_tonnes: number;
    co2_tonnes: number;
  };
  scenario_b_optimized: {
    recommended_speed_knots: number;
    estimated_arrival_time: string;
    sailing_hours: number;
    anchorage_wait_hours: number;
    sailing_fuel_tonnes: number;
    anchorage_fuel_tonnes: number;
    total_fuel_tonnes: number;
    co2_tonnes: number;
  };
  comparison: {
    fuel_saved_tonnes: number;
    fuel_reduction_pct: number;
    co2_avoided_tonnes: number;
    waiting_time_reduced_hours: number;
    estimated_cost_savings_usd: number;
  };
  model_disclosure: string;
  advisory_disclaimer: string;
  advisory_note: string;
}
