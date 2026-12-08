import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DataBadge, PortPulseLogo, StatusPill } from '../components/common/UIPrimitives';
import { AuthPages } from '../pages/AuthPages';
import { ExecutiveDashboard } from '../pages/ExecutiveDashboard';
import { OceanIntelligence3DPage } from '../pages/OceanIntelligence3DPage';

// Mock Auth & PortData contexts
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      email: 'admin@portpulse.io',
      username: 'admin',
      full_name: 'Capt. Arjun Nair',
      organization: 'PORT PULSE AI',
      role: 'administrator',
      is_active: true,
      assigned_vessel_imos: [],
      created_at: new Date().toISOString(),
    },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    demoLogin: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    canEditBerths: true,
    canManageUsers: true,
    canOptimizeJIT: true,
  }),
}));

const mockVessels = [
  {
    id: 1,
    name: 'MV Bay Meridian',
    imo: '9812044',
    mmsi: '419002881',
    vessel_type: 'Container Ship',
    flag: 'Singapore',
    length_m: 198,
    beam_m: 30,
    draught_m: 10.2,
    dwt: 34000,
    min_speed_knots: 8.5,
    max_speed_knots: 21,
    design_speed_knots: 16,
    propulsion_coeff: 0.0124,
    aux_fuel_tpd: 3.4,
    latitude: 11.76,
    longitude: 79.96,
    speed_knots: 15.8,
    heading_deg: 254,
    course_deg: 254,
    destination: 'Cuddalore Port (INCUD)',
    port_code: 'INCUD',
    eta: new Date(Date.now() + 7 * 3600000).toISOString(),
    operational_status: 'Approaching' as const,
    data_source: 'SIMULATED',
    last_ais_update: new Date().toISOString(),
    is_ais_stale: false,
    distance_to_port_nm: 12.4,
    movement_history: [],
  },
];

const mockBerths = [
  {
    id: 1,
    port_code: 'INCUD',
    port_name: 'Cuddalore Port (Demo)',
    berth_code: 'CUD-B1',
    name: 'Berth B1',
    terminal: 'Main Cargo Terminal',
    max_length_m: 215,
    max_draught_m: 11.5,
    cranes_count: 2,
    latitude: 11.7165,
    longitude: 79.7795,
    physical_status: 'Occupied' as const,
    operational_status: 'Occupied' as const,
    is_prototype_assumption: true,
    notes: '',
    current_assignment: {
      id: 1,
      vessel_id: 2,
      vessel_name: 'MV Coromandel Express',
      status: 'Active',
      arrival_time: new Date().toISOString(),
      expected_departure: new Date(Date.now() + 8 * 3600000).toISOString(),
      cargo_type: 'Containers',
      cargo_handling_hours: 18,
      delay_hours: 1.5,
      delay_reason: '',
    },
    schedule: [],
    active_restrictions: [],
    latest_prediction: {
      predicted_release_time: new Date(Date.now() + 8 * 3600000).toISOString(),
      window_start: new Date(Date.now() + 7.5 * 3600000).toISOString(),
      window_end: new Date(Date.now() + 9 * 3600000).toISOString(),
      confidence_score: 82,
      estimated_delay_hours: 1.5,
      uncertainty_hours: 1.5,
      contributing_factors: [],
      is_synthetic_model: true,
      data_freshness: 'Fresh',
    },
  },
];

vi.mock('../context/PortDataContext', () => ({
  usePortData: () => ({
    vessels: mockVessels,
    aisFeedStatus: { aisstream_configured: false, mode: 'SIMULATED_AIS_DEMO', note: 'Simulated' },
    berths: mockBerths,
    prototypeNotice: 'Demo 2 berths',
    predictions: [
      {
        berth_id: 1,
        berth_code: 'CUD-B1',
        berth_name: 'Berth B1',
        predicted_release_time: new Date(Date.now() + 8 * 3600000).toISOString(),
        window_start: new Date(Date.now() + 7.5 * 3600000).toISOString(),
        window_end: new Date(Date.now() + 9 * 3600000).toISOString(),
        confidence_score: 82,
        estimated_delay_hours: 1.5,
        uncertainty_hours: 1.5,
        contributing_factors: [],
        is_synthetic_model: true,
        data_freshness: 'Fresh',
      },
    ],
    modelEval: null,
    weather: {
      port_code: 'INCUD',
      latitude: 11.7186,
      longitude: 79.7764,
      wind_speed_knots: 13.5,
      wind_direction_deg: 142,
      wave_height_m: 1.2,
      wave_period_s: 7.5,
      wave_direction_deg: 130,
      current_velocity_knots: 0.85,
      tide_height_m: 1.1,
      tide_state: 'Rising',
      severity_level: 'LOW' as const,
      operational_impact_note: 'Calm',
      impacts: {
        vessel_eta: 'Low impact',
        port_operations: 'Normal',
        cargo_handling: 'Nominal',
        berth_availability: 'On schedule',
        anchorage_waiting: 'Stable',
      },
      data_source: 'SIMULATED',
      provider: 'Simulated Fallback',
      incois_status: { configured: false, mode: 'SIMULATED_FALLBACK_ACTIVE', note: 'Fallback' },
      recorded_at: new Date().toISOString(),
      forecast: [],
    },
    alerts: [],
    unackAlertCount: 0,
    restrictions: [],
    overview: {
      kpis: {
        total_monitored_vessels: 8,
        approaching_vessels: 3,
        vessels_at_anchorage: 2,
        occupied_berths: 1,
        available_berths: 1,
        total_berths: 2,
        avg_anchorage_wait_hours: 3.8,
        avg_turnaround_hours: 19.2,
        predicted_fuel_savings_tonnes: 18.4,
        estimated_co2_reduction_tonnes: 57.3,
        estimated_fuel_consumed_tonnes: 42.1,
        estimated_co2_emitted_tonnes: 131.1,
        anchorage_wait_reduced_hours: 24.5,
        berth_occupancy_pct: 50,
        active_restrictions: 0,
        congestion_level: 'MODERATE' as const,
      },
      congestion_forecasts: {
        '24h': { level: 'MODERATE', expected_arrivals: 3, projected_wait_hours: 3.5 },
        '48h': { level: 'MODERATE', expected_arrivals: 2, projected_wait_hours: 2.8 },
        '72h': { level: 'LOW', expected_arrivals: 3, projected_wait_hours: 1.9 },
      },
      daily_trend: [],
      recent_alerts: [],
      data_labels: {},
    },
    selectedVesselId: 1,
    setSelectedVesselId: vi.fn(),
    demoMode: true,
    setDemoMode: vi.fn(),
    loading: false,
    refreshAll: vi.fn(),
    stepAIS: vi.fn(),
  }),
}));

// Mock Leaflet & Three.js Canvas for jsdom unit tests
vi.mock('../components/maps/MaritimeMap', () => ({
  MaritimeMap: () => <div data-testid="maritime-map">Interactive Maritime Map</div>,
}));

vi.mock('../components/three/OceanScene3D', async () => {
  const actual = await vi.importActual<any>('../components/three/OceanScene3D');
  return {
    ...actual,
    OceanScene3D: ({ cameraPreset }: { cameraPreset: string }) => (
      <div data-testid="ocean-3d-canvas">3D Scene Mode: {cameraPreset}</div>
    ),
  };
});

describe('PORT PULSE AI Frontend QA Suite', () => {
  it('renders brand logo, tagline, and accessible text status pills', () => {
    render(
      <>
        <PortPulseLogo />
        <DataBadge source="SIMULATED" />
        <StatusPill status="Available" />
        <StatusPill status="Maintenance" />
      </>
    );
    expect(screen.getByText(/PORT PULSE/i)).toBeInTheDocument();
    expect(screen.getByText(/See the Port\. Predict the Arrival\. Optimize the Voyage\./i)).toBeInTheDocument();
    expect(screen.getByText('SIMULATED')).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Maintenance')).toBeInTheDocument();
  });

  it('renders AuthPages tabs and keeps password reset token-protected', () => {
    render(<AuthPages />);
    expect(screen.getByText('Administrator')).toBeInTheDocument();
    expect(screen.getByText('Viewer')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Reset Password'));
    expect(screen.getByLabelText(/Signed Recovery Token/i)).toBeInTheDocument();
  });

  it('renders ExecutiveDashboard 6 KPIs, AI Recommendation Panel, and AI Virtual Arrival Engine', () => {
    render(
      <MemoryRouter>
        <ExecutiveDashboard />
      </MemoryRouter>
    );
    expect(screen.getByText('Total Vessels')).toBeInTheDocument();
    expect(screen.getByText('Vessels Approaching')).toBeInTheDocument();
    expect(screen.getByText('Berth Availability')).toBeInTheDocument();
    expect(screen.getByText('Predicted Waiting Time')).toBeInTheDocument();
    expect(screen.getByText('Estimated Fuel Savings')).toBeInTheDocument();
    expect(screen.getByText('CO₂ Emission Reduction')).toBeInTheDocument();

    expect(screen.getByText(/AI Recommendation Panel/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Virtual Arrival Engine/i)).toBeInTheDocument();
    expect(screen.getByText(/Predictions are not guaranteed outcomes/i)).toBeInTheDocument();
  });

  it('renders OceanIntelligence3DPage with all 5 camera modes and 2D accessible fallback', () => {
    render(
      <MemoryRouter>
        <OceanIntelligence3DPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Satellite View')).toBeInTheDocument();
    expect(screen.getByText('Drone View')).toBeInTheDocument();
    expect(screen.getByText('Port Overview')).toBeInTheDocument();
    expect(screen.getByText('Vessel Follow View')).toBeInTheDocument();
    expect(screen.getByText('Berth Inspection View')).toBeInTheDocument();

    expect(screen.getByTestId('ocean-3d-canvas')).toHaveTextContent('port');
    fireEvent.click(screen.getByText('Satellite View'));
    expect(screen.getByTestId('ocean-3d-canvas')).toHaveTextContent('satellite');

    fireEvent.click(screen.getByText('Accessible 2D Map Fallback'));
    expect(screen.getByTestId('maritime-map')).toBeInTheDocument();
  });
});
