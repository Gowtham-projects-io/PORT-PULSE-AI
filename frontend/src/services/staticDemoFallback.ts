import {
  AlertItem,
  Berth,
  BerthPredictionItem,
  JITResult,
  MarineWeather,
  OverviewData,
  RestrictionItem,
  User,
  UserRole,
  Vessel,
} from '../types';

const nowMs = Date.now();
const isoOffset = (hours: number) => new Date(nowMs + hours * 3600_000).toISOString();

const DEMO_USERS: Record<UserRole, User> = {
  administrator: {
    id: 1,
    email: 'admin@portpulse.io',
    username: 'admin',
    full_name: 'Capt. Arjun Nair',
    organization: 'PORT PULSE Maritime Command',
    role: 'administrator',
    is_active: true,
    assigned_vessel_imos: [],
    created_at: isoOffset(-720),
  },
  port_operator: {
    id: 2,
    email: 'operator@portpulse.io',
    username: 'port_op',
    full_name: 'Meera Krishnan',
    organization: 'Cuddalore Port Operations Control',
    role: 'port_operator',
    is_active: true,
    assigned_vessel_imos: [],
    created_at: isoOffset(-720),
  },
  shipping_operator: {
    id: 3,
    email: 'shipping@portpulse.io',
    username: 'ship_op',
    full_name: 'Vikram Rao',
    organization: 'Bay of Bengal Container Lines',
    role: 'shipping_operator',
    is_active: true,
    assigned_vessel_imos: ['9741235', '9812044', '9654312'],
    created_at: isoOffset(-720),
  },
  viewer: {
    id: 4,
    email: 'viewer@portpulse.io',
    username: 'viewer',
    full_name: 'Ananya Menon',
    organization: 'Maritime Sustainability Directorate',
    role: 'viewer',
    is_active: true,
    assigned_vessel_imos: [],
    created_at: isoOffset(-720),
  },
};

function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 3440.065;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))).toFixed(2));
}

const state: {
  currentUser: User;
  vessels: Vessel[];
  berths: Berth[];
  predictions: BerthPredictionItem[];
  alerts: AlertItem[];
  restrictions: RestrictionItem[];
  jitHistory: any[];
  scenarios: any[];
  historical: any[];
} = {
  currentUser: DEMO_USERS.administrator,
  vessels: [
    {
      id: 1,
      name: 'MV Coromandel Express',
      imo: '9741235',
      mmsi: '419001245',
      vessel_type: 'Container Ship',
      flag: 'India',
      length_m: 186,
      beam_m: 28.4,
      draught_m: 9.8,
      dwt: 29500,
      min_speed_knots: 8.0,
      max_speed_knots: 20.5,
      design_speed_knots: 15.0,
      propulsion_coeff: 0.0118,
      aux_fuel_tpd: 3.1,
      latitude: 11.7165,
      longitude: 79.7795,
      speed_knots: 0.0,
      heading_deg: 182,
      course_deg: 182,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(-8),
      operational_status: 'Berthed',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.03),
      is_ais_stale: false,
      distance_to_port_nm: 0.2,
      movement_history: [],
    },
    {
      id: 2,
      name: 'MV Bay Meridian',
      imo: '9812044',
      mmsi: '419002881',
      vessel_type: 'Container Ship',
      flag: 'Singapore',
      length_m: 198,
      beam_m: 30.2,
      draught_m: 10.2,
      dwt: 34000,
      min_speed_knots: 8.5,
      max_speed_knots: 21.0,
      design_speed_knots: 16.0,
      propulsion_coeff: 0.0124,
      aux_fuel_tpd: 3.4,
      latitude: 11.762,
      longitude: 79.965,
      speed_knots: 15.8,
      heading_deg: 254,
      course_deg: 254,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(7.5),
      operational_status: 'Approaching',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.02),
      is_ais_stale: false,
      distance_to_port_nm: 11.4,
      movement_history: [],
    },
    {
      id: 3,
      name: 'MV Kaveri Horizon',
      imo: '9654312',
      mmsi: '419003912',
      vessel_type: 'Coastal Feeder',
      flag: 'India',
      length_m: 148,
      beam_m: 22.8,
      draught_m: 7.9,
      dwt: 15200,
      min_speed_knots: 7.0,
      max_speed_knots: 17.5,
      design_speed_knots: 13.5,
      propulsion_coeff: 0.0086,
      aux_fuel_tpd: 2.1,
      latitude: 11.688,
      longitude: 79.845,
      speed_knots: 0.3,
      heading_deg: 310,
      course_deg: 310,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(-2),
      operational_status: 'Anchored',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.05),
      is_ais_stale: false,
      distance_to_port_nm: 4.4,
      movement_history: [],
    },
    {
      id: 4,
      name: 'MV Deccan Bulk',
      imo: '9532109',
      mmsi: '563091422',
      vessel_type: 'Bulk Carrier',
      flag: 'Panama',
      length_m: 190,
      beam_m: 32.0,
      draught_m: 10.6,
      dwt: 42000,
      min_speed_knots: 7.5,
      max_speed_knots: 16.5,
      design_speed_knots: 13.2,
      propulsion_coeff: 0.0132,
      aux_fuel_tpd: 2.9,
      latitude: 11.671,
      longitude: 79.862,
      speed_knots: 0.2,
      heading_deg: 285,
      course_deg: 285,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(-3.5),
      operational_status: 'Waiting',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.07),
      is_ais_stale: false,
      distance_to_port_nm: 5.8,
      movement_history: [],
    },
    {
      id: 5,
      name: 'MV Andaman Voyager',
      imo: '9788420',
      mmsi: '419005772',
      vessel_type: 'Container Ship',
      flag: 'India',
      length_m: 204,
      beam_m: 31.0,
      draught_m: 10.4,
      dwt: 36500,
      min_speed_knots: 8.0,
      max_speed_knots: 21.5,
      design_speed_knots: 16.2,
      propulsion_coeff: 0.0128,
      aux_fuel_tpd: 3.5,
      latitude: 11.835,
      longitude: 80.24,
      speed_knots: 16.4,
      heading_deg: 252,
      course_deg: 252,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(13.5),
      operational_status: 'Approaching',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.03),
      is_ais_stale: false,
      distance_to_port_nm: 28.1,
      movement_history: [],
    },
    {
      id: 6,
      name: 'MT Cauvery Star',
      imo: '9611890',
      mmsi: '419008341',
      vessel_type: 'Oil Tanker',
      flag: 'Marshall Islands',
      length_m: 176,
      beam_m: 27.6,
      draught_m: 9.4,
      dwt: 26500,
      min_speed_knots: 7.0,
      max_speed_knots: 16.8,
      design_speed_knots: 13.8,
      propulsion_coeff: 0.0112,
      aux_fuel_tpd: 2.7,
      latitude: 11.615,
      longitude: 80.115,
      speed_knots: 12.6,
      heading_deg: 304,
      course_deg: 304,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(19),
      operational_status: 'Sailing',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.03),
      is_ais_stale: false,
      distance_to_port_nm: 20.8,
      movement_history: [],
    },
    {
      id: 7,
      name: 'MV Pondicherry Trader',
      imo: '9490122',
      mmsi: '419004519',
      vessel_type: 'General Cargo',
      flag: 'India',
      length_m: 138,
      beam_m: 21.5,
      draught_m: 7.4,
      dwt: 12800,
      min_speed_knots: 6.8,
      max_speed_knots: 16.0,
      design_speed_knots: 12.8,
      propulsion_coeff: 0.0081,
      aux_fuel_tpd: 1.9,
      latitude: 11.795,
      longitude: 79.92,
      speed_knots: 11.2,
      heading_deg: 236,
      course_deg: 236,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(5.2),
      operational_status: 'Approaching',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.5),
      is_ais_stale: true,
      distance_to_port_nm: 9.6,
      movement_history: [],
    },
    {
      id: 8,
      name: 'MV Malabar Spirit',
      imo: '9700318',
      mmsi: '419009650',
      vessel_type: 'Coastal Feeder',
      flag: 'India',
      length_m: 152,
      beam_m: 23.6,
      draught_m: 8.1,
      dwt: 16800,
      min_speed_knots: 7.2,
      max_speed_knots: 18.0,
      design_speed_knots: 14.0,
      propulsion_coeff: 0.0091,
      aux_fuel_tpd: 2.2,
      latitude: 11.695,
      longitude: 79.985,
      speed_knots: 14.2,
      heading_deg: 112,
      course_deg: 112,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(-24),
      operational_status: 'Departed',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(-0.08),
      is_ais_stale: false,
      distance_to_port_nm: 12.3,
      movement_history: [],
    },
  ],
  berths: [
    {
      id: 1,
      port_code: 'INCUD',
      port_name: 'Cuddalore Port (Demo)',
      berth_code: 'CUD-B1',
      name: 'Berth B1 — East Quay Container',
      terminal: 'Cuddalore Main Cargo Terminal',
      max_length_m: 215,
      max_draught_m: 11.5,
      cranes_count: 2,
      latitude: 11.7165,
      longitude: 79.7795,
      physical_status: 'Occupied',
      operational_status: 'Occupied',
      is_prototype_assumption: true,
      notes: 'Prototype demonstration berth slot #1 at Cuddalore Port (Static GitHub Pages Demo).',
      current_assignment: {
        id: 1,
        vessel_id: 1,
        vessel_name: 'MV Coromandel Express',
        status: 'Active',
        arrival_time: isoOffset(-8),
        expected_departure: isoOffset(9.5),
        cargo_type: 'Containerized / General',
        cargo_handling_hours: 18,
        delay_hours: 1.5,
        delay_reason: 'Crane hydraulic inspection',
        data_source: 'SIMULATED',
      },
      schedule: [],
      active_restrictions: [],
      latest_prediction: null,
    },
    {
      id: 2,
      port_code: 'INCUD',
      port_name: 'Cuddalore Port (Demo)',
      berth_code: 'CUD-B2',
      name: 'Berth B2 — Multi-Purpose Bulk/Feeder',
      terminal: 'Cuddalore Main Cargo Terminal',
      max_length_m: 195,
      max_draught_m: 10.5,
      cranes_count: 2,
      latitude: 11.7138,
      longitude: 79.7788,
      physical_status: 'Empty',
      operational_status: 'Available',
      is_prototype_assumption: true,
      notes: 'Prototype demonstration berth slot #2 at Cuddalore Port (Static GitHub Pages Demo).',
      current_assignment: null,
      schedule: [],
      active_restrictions: [],
      latest_prediction: null,
    },
  ],
  predictions: [
    {
      berth_id: 1,
      berth_code: 'CUD-B1',
      berth_name: 'Berth B1 — East Quay Container',
      physical_status: 'Occupied',
      operational_status: 'Occupied',
      predicted_release_time: isoOffset(9.5),
      window_start: isoOffset(8.8),
      window_end: isoOffset(10.6),
      confidence_score: 84.5,
      estimated_delay_hours: 1.5,
      uncertainty_hours: 1.4,
      contributing_factors: [
        { factor: 'Cargo handling progress', impact_hours: 9.9, weight_pct: 38, detail: 'Estimated 18.0h cargo operations window' },
        { factor: 'Historical turnaround duration', impact_hours: 8.1, weight_pct: 26, detail: 'Historical baseline 19.2h for vessel class' },
        { factor: 'Weather conditions', impact_hours: 0.4, weight_pct: 19, detail: 'Wave 1.2m / Wind 13 kn' },
        { factor: 'Operational restrictions & delays', impact_hours: 1.5, weight_pct: 17, detail: 'Reported delay 1.5h' },
      ],
      model_name: 'XGBoost-Synthetic-PortTurnaround-v1',
      is_synthetic_model: true,
      data_freshness: 'Fresh (< 5 min)',
      created_at: isoOffset(0),
    },
    {
      berth_id: 2,
      berth_code: 'CUD-B2',
      berth_name: 'Berth B2 — Multi-Purpose Bulk/Feeder',
      physical_status: 'Empty',
      operational_status: 'Available',
      predicted_release_time: isoOffset(0),
      window_start: isoOffset(-0.2),
      window_end: isoOffset(0.4),
      confidence_score: 91.0,
      estimated_delay_hours: 0.0,
      uncertainty_hours: 0.5,
      contributing_factors: [
        { factor: 'Cargo handling progress', impact_hours: 0.0, weight_pct: 38, detail: 'Berth currently clear' },
        { factor: 'Historical turnaround duration', impact_hours: 7.4, weight_pct: 26, detail: 'Historical baseline 17.5h' },
        { factor: 'Weather conditions', impact_hours: 0.2, weight_pct: 19, detail: 'Wave 1.2m / Wind 13 kn' },
        { factor: 'Operational restrictions & delays', impact_hours: 0.0, weight_pct: 17, detail: 'No active restrictions' },
      ],
      model_name: 'XGBoost-Synthetic-PortTurnaround-v1',
      is_synthetic_model: true,
      data_freshness: 'Fresh (< 5 min)',
      created_at: isoOffset(0),
    },
  ],
  alerts: [
    {
      id: 1,
      alert_code: 'ALT-2026-01',
      severity: 'HIGH',
      category: 'Berth Delay',
      affected_vessel: 'MV Coromandel Express',
      affected_berth: 'CUD-B1',
      reason: 'Crane hydraulic inspection added +1.5h to CUD-B1 release window.',
      source: 'PORT PULSE Prediction Engine',
      recommended_review: 'Advise MV Bay Meridian to slow-steam to 11.4 kn JIT target.',
      data_source: 'SIMULATED',
      is_acknowledged: false,
      created_at: isoOffset(-1),
    },
    {
      id: 2,
      alert_code: 'ALT-2026-02',
      severity: 'MODERATE',
      category: 'Stale AIS',
      affected_vessel: 'MV Pondicherry Trader',
      affected_berth: null,
      reason: 'Last AIS update received >20 minutes ago; excluded from CPA/TCPA check.',
      source: 'AIS Monitor',
      recommended_review: 'Verify VHF/AIS transponder health with Cuddalore VTS.',
      data_source: 'SIMULATED',
      is_acknowledged: false,
      created_at: isoOffset(-0.5),
    },
  ],
  restrictions: [
    {
      id: 1,
      port_code: 'INCUD',
      berth_id: null,
      berth_code: 'Channel North',
      title: 'Coastal Dredging Advisory Zone',
      category: 'Channel Restriction',
      severity: 'MODERATE',
      reason: 'Dredger operating along northern approach fairway.',
      start_time: isoOffset(-4),
      end_time: isoOffset(14),
      is_active: true,
      entered_by: 'Meera Krishnan',
      data_source: 'MANUAL',
      created_at: isoOffset(-4),
    },
  ],
  jitHistory: [
    {
      id: 1,
      vessel_name: 'MV Bay Meridian',
      remaining_distance_nm: 120,
      traditional_speed_knots: 15.8,
      optimized_speed_knots: 11.4,
      fuel_saved_tonnes: 6.42,
      co2_avoided_tonnes: 19.99,
      waiting_reduced_hours: 2.9,
      estimated_cost_savings_usd: 3980.4,
      created_at: isoOffset(-2),
    },
  ],
  scenarios: [],
  historical: Array.from({ length: 7 }).map((_, i) => ({
    id: i + 1,
    vessel_name: ['MV Coromandel Express', 'MV Bay Meridian', 'MV Kaveri Horizon', 'MV Deccan Bulk'][i % 4],
    port_code: 'INCUD',
    berth_code: i % 2 === 0 ? 'CUD-B1' : 'CUD-B2',
    arrived_at: isoOffset(-(7 - i) * 24),
    berthed_at: isoOffset(-(7 - i) * 24 + 3.2),
    departed_at: isoOffset(-(7 - i) * 24 + 21.8),
    anchorage_wait_hours: Number((2.6 + (i % 3) * 0.9).toFixed(1)),
    turnaround_hours: Number((17.5 + (i % 4) * 1.1).toFixed(1)),
    predicted_berth_ready_at: isoOffset(-(7 - i) * 24 + 3.0),
    actual_berth_ready_at: isoOffset(-(7 - i) * 24 + 3.6),
    fuel_used_tonnes: Number((11.4 + i * 0.7).toFixed(2)),
    co2_tonnes: Number(((11.4 + i * 0.7) * 3.114).toFixed(2)),
    data_source: 'HISTORICAL',
  })),
};

state.berths[0].latest_prediction = state.predictions[0];
state.berths[1].latest_prediction = state.predictions[1];

function runStaticSim(key: string, name: string, description: string, params: any) {
  const numBerths = Math.max(1, Number(params.num_berths ?? 2));
  const unavail = Math.min(numBerths - 1, Math.max(0, Number(params.berth_unavailable ?? 0)));
  const activeBerths = Math.max(1, numBerths - unavail);
  const arrivals = Math.max(1, Number(params.arrivals_count ?? 3));
  const cargoHours = Math.max(4, Number(params.cargo_hours ?? 18));
  const weatherFactor = Math.max(0.8, Number(params.weather_factor ?? 1.0));
  const tradWait = Number((((arrivals / activeBerths) * cargoHours * weatherFactor) / 4.2).toFixed(2));
  const jitWait = Number((tradWait * 0.24).toFixed(2));
  const tradFuel = Number((arrivals * (14.2 * weatherFactor + tradWait * 0.14)).toFixed(2));
  const jitFuel = Number((arrivals * (9.1 * weatherFactor + jitWait * 0.14)).toFixed(2));
  const fuelSaved = Number(Math.max(0, tradFuel - jitFuel).toFixed(2));
  const co2Avoided = Number((fuelSaved * 3.114).toFixed(2));
  return {
    scenario_key: key,
    name,
    description,
    parameters: {
      total_berths: numBerths,
      active_berths: activeBerths,
      unavailable_berths: unavail,
      arrivals_count: arrivals,
      cargo_hours: cargoHours,
      weather_factor: weatherFactor,
    },
    summary: {
      updated_berth_availability: `${activeBerths} of ${numBerths} operational`,
      congestion_level: tradWait >= 8 || activeBerths < numBerths ? 'HIGH' : tradWait >= 3 ? 'MODERATE' : 'LOW',
      traditional_avg_wait_hours: tradWait,
      jit_avg_wait_hours: jitWait,
      waiting_time_reduced_hours: Number((tradWait - jitWait).toFixed(2)),
      traditional_fuel_tonnes: tradFuel,
      jit_fuel_tonnes: jitFuel,
      fuel_saved_tonnes: fuelSaved,
      co2_avoided_tonnes: co2Avoided,
    },
    data_source: 'SIMULATED',
    engine: 'Client-Side Static Twin Demo',
  };
}

const SCENARIO_DEFS = [
  ['three_simultaneous_arrivals', 'Scenario 1: Three Vessels Arrive Simultaneously', 'Three cargo vessels arrive within a 45-minute window at a 2-berth terminal.', { arrivals_count: 3, cargo_hours: 18, weather_factor: 1.0, berth_unavailable: 0 }],
  ['one_berth_unavailable', 'Scenario 2: One Berth Becomes Unavailable', 'One demonstration berth enters unplanned maintenance, halving capacity.', { arrivals_count: 4, cargo_hours: 18, weather_factor: 1.0, berth_unavailable: 1 }],
  ['cargo_unloading_delayed', 'Scenario 3: Cargo Unloading Is Delayed', 'Crane fault and customs inspection extend active cargo handling by +10h.', { arrivals_count: 3, cargo_hours: 28, weather_factor: 1.0, berth_unavailable: 0 }],
  ['bad_weather_impact', 'Scenario 4: Bad Weather Affects Port Operations', 'Bay of Bengal swell (>2.6m) & 26 kn gusts reduce crane productivity.', { arrivals_count: 3, cargo_hours: 22, weather_factor: 1.32, berth_unavailable: 0 }],
  ['operational_restriction_active', 'Scenario 5: Confirmed Operational Restriction Active', 'An authorized naval/security restriction closes one berth slot for 24h.', { arrivals_count: 3, cargo_hours: 17, weather_factor: 1.05, berth_unavailable: 1 }],
  ['early_vessel_arrival', 'Scenario 6: Vessel Arrives Earlier Than Berth Readiness', 'Container vessel sails at 16.5 kn and reaches anchorage 10h early.', { arrivals_count: 2, cargo_hours: 19, weather_factor: 1.0, berth_unavailable: 0 }],
] as const;

state.scenarios = SCENARIO_DEFS.map(([key, name, desc, params]) => ({
  scenario_key: key,
  name,
  description: desc,
  parameters: params,
  results: runStaticSim(key, name, desc, params),
}));

function buildWeather(): MarineWeather {
  return {
    port_code: 'INCUD',
    latitude: 11.7186,
    longitude: 79.7764,
    wind_speed_knots: 13.5,
    wind_direction_deg: 142,
    wave_height_m: 1.2,
    wave_period_s: 7.5,
    wave_direction_deg: 130,
    current_velocity_knots: 0.85,
    tide_height_m: 1.12,
    tide_state: 'Rising',
    severity_level: 'LOW',
    operational_impact_note: 'Nominal Bay of Bengal approach conditions at Cuddalore Port (Static Demo).',
    impacts: {
      vessel_eta: 'Minimal speed penalty',
      port_operations: 'Normal terminal operations',
      cargo_handling: 'Standard crane productivity',
      berth_availability: 'On predicted schedule',
      anchorage_waiting: 'Safe holding ground',
    },
    data_source: 'SIMULATED',
    provider: 'Static Marine Weather Model (Bay of Bengal)',
    incois_status: { configured: false, mode: 'SIMULATED_FALLBACK_ACTIVE', note: 'Static GitHub Pages Demo Mode' },
    recorded_at: isoOffset(0),
    forecast: Array.from({ length: 12 }).map((_, i) => ({
      time: isoOffset(i * 3),
      wave_height_m: Number((1.15 + Math.sin(i * 0.5) * 0.2).toFixed(2)),
      wave_period_s: 7.5,
      wind_speed_knots: Number((12.8 + Math.cos(i * 0.4) * 2.1).toFixed(1)),
      wind_direction_deg: 140,
      tide_height_m: Number((0.9 + Math.sin(i * 0.7) * 0.45).toFixed(2)),
    })),
  };
}

function buildOverview(): OverviewData {
  const occupied = state.berths.filter((b) => b.physical_status === 'Occupied').length;
  const avail = state.berths.filter((b) => b.operational_status === 'Available').length;
  return {
    kpis: {
      total_monitored_vessels: state.vessels.length,
      approaching_vessels: state.vessels.filter((v) => v.operational_status === 'Approaching' || v.operational_status === 'Sailing').length,
      vessels_at_anchorage: state.vessels.filter((v) => v.operational_status === 'Anchored' || v.operational_status === 'Waiting').length,
      occupied_berths: occupied,
      available_berths: avail,
      total_berths: state.berths.length,
      avg_anchorage_wait_hours: 3.4,
      avg_turnaround_hours: 18.8,
      predicted_fuel_savings_tonnes: Number(state.jitHistory.reduce((acc, x) => acc + x.fuel_saved_tonnes, 12.0).toFixed(2)),
      estimated_co2_reduction_tonnes: Number(state.jitHistory.reduce((acc, x) => acc + x.co2_avoided_tonnes, 37.3).toFixed(2)),
      estimated_fuel_consumed_tonnes: 42.1,
      estimated_co2_emitted_tonnes: 131.1,
      anchorage_wait_reduced_hours: 24.5,
      berth_occupancy_pct: Math.round((occupied / Math.max(1, state.berths.length)) * 100),
      active_restrictions: state.restrictions.filter((r) => r.is_active).length,
      congestion_level: occupied === state.berths.length ? 'HIGH' : 'MODERATE',
    },
    congestion_forecasts: {
      '24h': { level: 'MODERATE', expected_arrivals: 3, projected_wait_hours: 3.2 },
      '48h': { level: 'MODERATE', expected_arrivals: 2, projected_wait_hours: 2.5 },
      '72h': { level: 'LOW', expected_arrivals: 2, projected_wait_hours: 1.8 },
    },
    daily_trend: state.historical.map((h) => ({
      date: h.arrived_at.slice(5, 10),
      vessel: h.vessel_name,
      anchorage_wait_h: h.anchorage_wait_hours,
      turnaround_h: h.turnaround_hours,
      fuel_tonnes: h.fuel_used_tonnes,
      co2_tonnes: h.co2_tonnes,
      predicted_vs_actual_err_h: 0.6,
    })),
    recent_alerts: state.alerts,
    data_labels: { mode: 'STATIC_GITHUB_PAGES_DEMO' },
  };
}

export async function staticDemoRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const cleanPath = path.split('?')[0];

  if (cleanPath.startsWith('/api/auth/demo-login/')) {
    const role = cleanPath.split('/').pop() as UserRole;
    state.currentUser = DEMO_USERS[role] || DEMO_USERS.administrator;
    return { access_token: `static-demo-${state.currentUser.role}`, user: state.currentUser } as T;
  }
  if (cleanPath === '/api/auth/login' || cleanPath === '/api/auth/register') {
    const role = (body.role as UserRole) || 'administrator';
    state.currentUser = DEMO_USERS[role] || DEMO_USERS.administrator;
    return { access_token: `static-demo-${state.currentUser.role}`, user: state.currentUser } as T;
  }
  if (cleanPath === '/api/auth/me') {
    if (method === 'PUT') {
      state.currentUser = { ...state.currentUser, ...body };
    }
    return state.currentUser as T;
  }
  if (cleanPath === '/api/auth/users') {
    return Object.values(DEMO_USERS) as T;
  }
  if (cleanPath === '/api/auth/forgot-password' || cleanPath === '/api/auth/reset-password' || cleanPath === '/api/auth/change-password') {
    return { status: 'ok', message: 'Static demo mode: password actions are simulated client-side.' } as T;
  }
  if (cleanPath === '/api/health') {
    return { status: 'ok', app: 'PORT PULSE', mode: 'STATIC_GITHUB_PAGES_DEMO' } as T;
  }
  if (cleanPath === '/api/vessels' && method === 'GET') {
    return {
      feed_status: { aisstream_configured: false, mode: 'STATIC_PAGES_DEMO', note: 'Running client-side simulated AIS demo.' },
      count: state.vessels.length,
      items: state.vessels,
    } as T;
  }
  if (cleanPath === '/api/vessels/simulate-ais-step') {
    state.vessels = state.vessels.map((v) =>
      v.operational_status === 'Approaching' || v.operational_status === 'Sailing'
        ? {
            ...v,
            longitude: Number((v.longitude - 0.008).toFixed(5)),
            distance_to_port_nm: haversineNm(v.latitude, v.longitude - 0.008, 11.7186, 79.7764),
            last_ais_update: isoOffset(0),
          }
        : v
    );
    return { items: state.vessels } as T;
  }
  if (cleanPath === '/api/vessels/conflicts/awareness') {
    return {
      generated_at: isoOffset(0),
      advisory_warning: 'ADVISORY PROTOTYPE ONLY: COLREGs and authorized VTS personnel remain authoritative.',
      conflicts: [
        {
          pair_id: '9812044-9611890',
          vessel_a: { id: 2, name: 'MV Bay Meridian', imo: '9812044', speed_knots: 15.8, course_deg: 254, status: 'Approaching', data_source: 'SIMULATED' },
          vessel_b: { id: 6, name: 'MT Cauvery Star', imo: '9611890', speed_knots: 12.6, course_deg: 304, status: 'Sailing', data_source: 'SIMULATED' },
          current_distance_nm: 12.5,
          cpa_nm: 1.42,
          tcpa_minutes: 34.5,
          concern_level: 'MODERATE CONCERN',
          ais_freshness: 'Valid (< 20 min)',
        },
      ],
      skipped_vessels: [
        { vessel_id: 7, vessel_name: 'MV Pondicherry Trader', reason: 'Stale AIS (>20 min)' },
      ],
      summary: { high_concern: 0, moderate_concern: 1, low_concern: 0 },
    } as T;
  }
  if (cleanPath === '/api/vessels' && method === 'POST') {
    const newVessel: Vessel = {
      id: state.vessels.length + 1,
      name: body.name || 'MV Demo Vessel',
      imo: body.imo || '9900001',
      mmsi: body.mmsi || '419009999',
      vessel_type: body.vessel_type || 'Container Ship',
      flag: body.flag || 'India',
      length_m: Number(body.length_m ?? 180),
      beam_m: Number(body.beam_m ?? 28),
      draught_m: Number(body.draught_m ?? 9.5),
      dwt: Number(body.dwt ?? 28000),
      min_speed_knots: 7.5,
      max_speed_knots: 20,
      design_speed_knots: 15,
      propulsion_coeff: 0.0115,
      aux_fuel_tpd: 2.8,
      latitude: Number(body.latitude ?? 11.75),
      longitude: Number(body.longitude ?? 79.95),
      speed_knots: Number(body.speed_knots ?? 14),
      heading_deg: 255,
      course_deg: 255,
      destination: 'Cuddalore Port (INCUD)',
      port_code: 'INCUD',
      eta: isoOffset(8),
      operational_status: 'Approaching',
      data_source: 'SIMULATED',
      last_ais_update: isoOffset(0),
      is_ais_stale: false,
      distance_to_port_nm: haversineNm(Number(body.latitude ?? 11.75), Number(body.longitude ?? 79.95), 11.7186, 79.7764),
      movement_history: [],
    };
    state.vessels = [...state.vessels, newVessel];
    return newVessel as T;
  }
  if (cleanPath === '/api/berths' && method === 'GET') {
    return {
      prototype_notice: 'Cuddalore Port (INCUD) — 2 configurable demonstration berth slots.',
      summary: { total: state.berths.length },
      items: state.berths,
    } as T;
  }
  if (cleanPath.startsWith('/api/berths/') && method === 'PUT') {
    const id = Number(cleanPath.split('/')[3]);
    state.berths = state.berths.map((b) => (b.id === id ? { ...b, ...body } : b));
    return state.berths.find((b) => b.id === id) as T;
  }
  if (cleanPath === '/api/predictions') {
    return {
      items: state.predictions,
      model_evaluation: {
        model_name: 'XGBoost-Synthetic-PortTurnaround-v1',
        is_synthetic: true,
        dataset_samples: 1800,
        mae_hours: 1.599,
        rmse_hours: 2.55,
        r2_score: 0.9546,
      },
    } as T;
  }
  if (cleanPath === '/api/predictions/run') {
    return { status: 'ok', items: state.predictions } as T;
  }
  if (cleanPath === '/api/optimizer/jit') {
    const dist = Number(body.remaining_distance_nm ?? 120);
    const curSpeed = Number(body.current_speed_knots ?? 15.8);
    const minS = Number(body.min_speed_knots ?? 8.0);
    const maxS = Number(body.max_speed_knots ?? 20.5);
    const targetMs = body.target_berth_ready_time ? new Date(body.target_berth_ready_time).getTime() : nowMs + 10 * 3600_000;
    const availH = Math.max(1, (targetMs - nowMs) / 3600_000);
    const reqSpeed = dist / availH;
    const optSpeed = Number(Math.max(minS, Math.min(maxS, reqSpeed)).toFixed(2));
    const tradSailH = dist / Math.max(1, curSpeed);
    const tradWaitH = Math.max(0, availH - tradSailH);
    const optSailH = dist / Math.max(1, optSpeed);
    const optWaitH = Math.max(0, availH - optSailH);
    const propCoeff = 0.0118;
    const auxTpd = 3.1;
    const tradFuel = Number(((propCoeff * curSpeed ** 3 / 24) * tradSailH + (auxTpd / 24) * (tradWaitH + tradSailH * 0.45)).toFixed(3));
    const optFuel = Number(((propCoeff * optSpeed ** 3 / 24) * optSailH + (auxTpd / 24) * (optWaitH + optSailH * 0.45)).toFixed(3));
    const fuelSaved = Number(Math.max(0, tradFuel - optFuel).toFixed(3));
    const res: JITResult = {
      vessel_name: body.vessel_name || 'MV Bay Meridian',
      remaining_distance_nm: Number(dist.toFixed(2)),
      available_travel_hours: Number(availH.toFixed(2)),
      required_average_speed_knots: Number(reqSpeed.toFixed(2)),
      weather_speed_cap_knots: maxS,
      weather_resistance_factor: 1.02,
      scenario_a_traditional: {
        speed_knots: curSpeed,
        estimated_arrival_time: new Date(nowMs + tradSailH * 3600_000).toISOString(),
        sailing_hours: Number(tradSailH.toFixed(2)),
        anchorage_wait_hours: Number(tradWaitH.toFixed(2)),
        sailing_fuel_tonnes: Number((tradFuel * 0.85).toFixed(3)),
        anchorage_fuel_tonnes: Number((tradFuel * 0.15).toFixed(3)),
        total_fuel_tonnes: tradFuel,
        co2_tonnes: Number((tradFuel * 3.114).toFixed(3)),
      },
      scenario_b_optimized: {
        recommended_speed_knots: optSpeed,
        estimated_arrival_time: new Date(nowMs + optSailH * 3600_000).toISOString(),
        sailing_hours: Number(optSailH.toFixed(2)),
        anchorage_wait_hours: Number(optWaitH.toFixed(2)),
        sailing_fuel_tonnes: Number((optFuel * 0.92).toFixed(3)),
        anchorage_fuel_tonnes: Number((optFuel * 0.08).toFixed(3)),
        total_fuel_tonnes: optFuel,
        co2_tonnes: Number((optFuel * 3.114).toFixed(3)),
      },
      comparison: {
        fuel_saved_tonnes: fuelSaved,
        fuel_reduction_pct: tradFuel > 0 ? Number(((fuelSaved / tradFuel) * 100).toFixed(1)) : 0,
        co2_avoided_tonnes: Number((fuelSaved * 3.114).toFixed(3)),
        waiting_time_reduced_hours: Number(Math.max(0, tradWaitH - optWaitH).toFixed(2)),
        estimated_cost_savings_usd: Number((fuelSaved * 620).toFixed(2)),
      },
      model_disclosure: 'Client-side cubic speed propulsion approximation (Static GitHub Pages Demo).',
      advisory_disclaimer: 'ADVISORY ONLY: Speed recommendation requires Master, Shipping Operator, and VTS approval.',
      advisory_note: `Optimal JIT speed of ${optSpeed} kn aligns arrival with predicted berth readiness.`,
    };
    state.jitHistory = [
      {
        id: state.jitHistory.length + 1,
        vessel_name: res.vessel_name,
        remaining_distance_nm: res.remaining_distance_nm,
        traditional_speed_knots: curSpeed,
        optimized_speed_knots: optSpeed,
        fuel_saved_tonnes: fuelSaved,
        co2_avoided_tonnes: res.comparison.co2_avoided_tonnes,
        waiting_reduced_hours: res.comparison.waiting_time_reduced_hours,
        estimated_cost_savings_usd: res.comparison.estimated_cost_savings_usd,
        created_at: isoOffset(0),
      },
      ...state.jitHistory,
    ];
    return res as T;
  }
  if (cleanPath === '/api/optimizer/history') {
    return { items: state.jitHistory } as T;
  }
  if (cleanPath === '/api/weather') {
    return buildWeather() as T;
  }
  if (cleanPath === '/api/alerts') {
    return {
      items: state.alerts,
      unacknowledged: state.alerts.filter((a) => !a.is_acknowledged).length,
    } as T;
  }
  if (cleanPath.endsWith('/acknowledge')) {
    const id = Number(cleanPath.split('/')[3]);
    state.alerts = state.alerts.map((a) => (a.id === id ? { ...a, is_acknowledged: true } : a));
    return { status: 'ok' } as T;
  }
  if (cleanPath === '/api/restrictions' && method === 'GET') {
    return { notice: 'Operational restrictions (Static Demo)', items: state.restrictions } as T;
  }
  if (cleanPath === '/api/restrictions' && method === 'POST') {
    const item: RestrictionItem = {
      id: state.restrictions.length + 1,
      port_code: 'INCUD',
      berth_id: body.berth_id ?? null,
      berth_code: body.berth_id ? `CUD-B${body.berth_id}` : 'Port-Wide',
      title: body.title || 'Operational Restriction',
      category: body.category || 'Berth Maintenance',
      severity: body.severity || 'HIGH',
      reason: body.reason || 'Demo restriction',
      start_time: body.start_time || isoOffset(0),
      end_time: body.end_time || isoOffset(12),
      is_active: true,
      entered_by: state.currentUser.full_name,
      data_source: 'MANUAL',
      created_at: isoOffset(0),
    };
    state.restrictions = [item, ...state.restrictions];
    return { restriction_id: item.id, item } as T;
  }
  if (cleanPath.endsWith('/toggle')) {
    const id = Number(cleanPath.split('/')[3]);
    state.restrictions = state.restrictions.map((r) => (r.id === id ? { ...r, is_active: !r.is_active } : r));
    return { status: 'ok' } as T;
  }
  if (cleanPath === '/api/simulation/scenarios') {
    return { items: state.scenarios } as T;
  }
  if (cleanPath === '/api/simulation/run') {
    const found = state.scenarios.find((s) => s.scenario_key === body.scenario_key) || state.scenarios[0];
    return runStaticSim(found.scenario_key, found.name, found.description, body.overrides || found.parameters) as T;
  }
  if (cleanPath === '/api/analytics/overview') {
    return buildOverview() as T;
  }
  if (cleanPath === '/api/analytics/historical') {
    return {
      data_source: 'HISTORICAL (STATIC DEMO)',
      count: state.historical.length,
      summary: {
        avg_waiting_hours: 3.4,
        avg_turnaround_hours: 18.8,
        total_fuel_tonnes: 94.5,
        total_co2_tonnes: 294.3,
      },
      items: state.historical,
    } as T;
  }
  return {} as T;
}

export function buildStaticCsvBlob(): Blob {
  const header = 'Vessel Name,Port,Berth,Anchorage Wait (h),Turnaround (h),Fuel (t),CO2 (t)\n';
  const rows = state.historical
    .map((h) => `${h.vessel_name},${h.port_code},${h.berth_code},${h.anchorage_wait_hours},${h.turnaround_hours},${h.fuel_used_tonnes},${h.co2_tonnes}`)
    .join('\n');
  return new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
}
