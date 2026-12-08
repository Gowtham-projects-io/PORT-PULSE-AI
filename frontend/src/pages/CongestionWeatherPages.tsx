import React, { useState } from 'react';
import { CloudRain, Compass, RefreshCw, ShieldCheck, Waves, Wind } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';
import { MaritimeMap } from '../components/maps/MaritimeMap';

export const CongestionIntelligencePage: React.FC = () => {
  const { overview, vessels, berths, predictions } = usePortData();
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const k = overview?.kpis;
  const fc = overview?.congestion_forecasts;
  const waitingVessels = vessels.filter((v) => ['Anchored', 'Waiting'].includes(v.operational_status));

  const dailyData = overview?.daily_trend || [];
  const weeklyData = [
    { label: 'Week 1', wait_h: 4.8, occupancy: 72 },
    { label: 'Week 2', wait_h: 3.9, occupancy: 68 },
    { label: 'Week 3', wait_h: 5.4, occupancy: 84 },
    { label: 'Current', wait_h: k?.avg_anchorage_wait_hours ?? 3.6, occupancy: k?.berth_occupancy_pct ?? 50 },
  ];
  const monthlyData = [
    { label: 'Sep', wait_h: 5.6, occupancy: 78 },
    { label: 'Oct', wait_h: 4.9, occupancy: 74 },
    { label: 'Nov', wait_h: 4.1, occupancy: 69 },
    { label: 'Dec', wait_h: k?.avg_anchorage_wait_hours ?? 3.6, occupancy: k?.berth_occupancy_pct ?? 50 },
  ];

  const seriesData =
    timeframe === 'daily'
      ? dailyData.map((d) => ({ label: d.date, wait_h: d.anchorage_wait_h, occupancy: d.turnaround_h * 3 }))
      : timeframe === 'weekly'
      ? weeklyData
      : monthlyData;

  const badgeColor =
    k?.congestion_level === 'HIGH'
      ? 'text-[#D95F69] border-[#D95F69]/40 bg-[#D95F69]/15'
      : k?.congestion_level === 'MODERATE'
      ? 'text-[#E5A441] border-[#E5A441]/40 bg-[#E5A441]/15'
      : 'text-[#269B72] border-[#269B72]/40 bg-[#269B72]/15';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Port Congestion Intelligence"
        subtitle="Anchorage density, berth delay ripple analysis & 24h / 48h / 72h congestion forecasts"
        source="SIMULATED"
        actions={
          <div className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold ${badgeColor}`}>
            CONGESTION STATUS: {k?.congestion_level || 'MODERATE'}
          </div>
        }
      />

      <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          ['Vessels Waiting', waitingVessels.length, '#E5A441'],
          ['Avg Anchorage Wait', `${k?.avg_anchorage_wait_hours ?? 0} hrs`, '#078F91'],
          ['Anchorage Density', `${waitingVessels.length} / 6 slots`, '#078F91'],
          ['Berth Occupancy', `${k?.berth_occupancy_pct ?? 0}%`, '#269B72'],
          ['Expected Arrivals', k?.approaching_vessels ?? 0, '#183247'],
        ].map(([label, val, color]) => (
          <div key={String(label)} className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-[#718397]">{label}</div>
            <div className="text-2xl font-extrabold font-mono mt-1" style={{ color: String(color) }}>
              {val}
            </div>
          </div>
        ))}
      </div>

      {/* 24h / 48h / 72h Forecasts + Berth Delay Ripple */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['24h', '48h', '72h'] as const).map((h) => (
          <div key={h} className="glass-panel rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#718397] uppercase">{h} Congestion Prediction</div>
              <div className="text-lg font-bold text-[#183247] mt-1">
                Est. Wait: {fc?.[h]?.projected_wait_hours ?? 2.4} hrs
              </div>
              <div className="text-xs text-[#718397] mt-0.5">
                Expected arrivals: {fc?.[h]?.expected_arrivals ?? 2} vessels
              </div>
            </div>
            <StatusPill status={fc?.[h]?.level || 'MODERATE'} />
          </div>
        ))}
      </div>

      {/* Congestion Map & Ripple Impact */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#183247]">Live-Style Anchorage & Approach Congestion Map</h3>
            <DataBadge source="SIMULATED" />
          </div>
          <MaritimeMap vessels={vessels} berths={berths} heightClass="h-[310px]" showCongestionRings />
        </div>

        <div className="xl:col-span-5 glass-panel rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#183247]">Berth Delay Ripple Effect on Incoming Vessels</h3>
          <p className="text-xs text-[#718397]">
            Predicted berth release delays directly propagate into outer anchorage queues unless offset via JIT speed
            reduction.
          </p>
          <div className="space-y-2.5">
            {predictions.map((p) => (
              <div key={p.berth_code} className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#078F91]">{p.berth_code}</span>
                  <span className="font-mono text-[#E5A441]">+{p.estimated_delay_hours}h predicted delay</span>
                </div>
                <div className="text-[11px] text-[#718397] mt-1">
                  Window: {new Date(p.window_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                  {new Date(p.window_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({p.confidence_score}% conf.)
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Historical Congestion Chart with Daily / Weekly / Monthly Switcher */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#183247]">Congestion Trend Analysis</h3>
            <DataBadge source="HISTORICAL" />
          </div>
          <div className="flex gap-1.5">
            {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize border ${
                  timeframe === tf
                    ? 'bg-[#078F91]/20 text-[#078F91] border-[#078F91]/45'
                    : 'bg-[#F4F7FA] text-[#718397] border-[#078F91]/15'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={seriesData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
              <XAxis dataKey="label" stroke="#718397" fontSize={10} />
              <YAxis stroke="#718397" fontSize={10} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }}
              />
              <Area type="monotone" dataKey="wait_h" name="Avg Wait (hrs)" stroke="#E5A441" fill="#E5A44128" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export const MarineWeatherPage: React.FC = () => {
  const { weather, refreshAll } = usePortData();
  const [refreshing, setRefreshing] = useState(false);

  const handleFetchWeather = async () => {
    setRefreshing(true);
    try {
      await api.getWeather(true);
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Marine Weather & Sea-State Monitoring"
        subtitle="Open-Meteo Marine API integration with INCOIS readiness & simulated Bay of Bengal fallback"
        source={weather?.data_source || 'SIMULATED'}
        actions={
          <button
            onClick={handleFetchWeather}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl bg-[#E8EEF3] border border-[#078F91]/35 text-xs font-semibold text-[#078F91] flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Fetch Live Open-Meteo Marine
          </button>
        }
      />

      {/* Provider & INCOIS Status */}
      <div className="glass-panel rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <CloudRain className="w-4 h-4 text-[#078F91]" />
          <span className="text-[#183247] font-semibold">Provider: {weather?.provider}</span>
          <DataBadge source={weather?.data_source || 'SIMULATED'} />
        </div>
        <div className="flex items-center gap-2 text-[#718397]">
          <ShieldCheck className="w-4 h-4 text-[#269B72]" />
          <span>INCOIS Integration: {weather?.incois_status.note}</span>
        </div>
      </div>

      {/* Weather Metrics Grid */}
      <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
        {[
          ['Wind Speed', `${weather?.wind_speed_knots ?? 0} kn`, Wind, '#078F91'],
          ['Wind Direction', `${weather?.wind_direction_deg ?? 0}°`, Compass, '#078F91'],
          ['Wave Height', `${weather?.wave_height_m ?? 0} m`, Waves, '#269B72'],
          ['Wave Period', `${weather?.wave_period_s ?? 0} s`, Waves, '#078F91'],
          ['Ocean Current', `${weather?.current_velocity_knots ?? 0} kn`, Compass, '#E5A441'],
          ['Tide Level', `${weather?.tide_height_m ?? 0} m (${weather?.tide_state || ''})`, Waves, '#183247'],
        ].map(([label, val, Icon, color]: any) => (
          <div key={label} className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-[#718397]">
              <span>{label}</span>
              <Icon className="w-4 h-4" style={{ color }} />
            </div>
            <div className="text-xl font-bold font-mono text-[#183247] mt-2">{val}</div>
          </div>
        ))}
      </div>

      {/* Operational Impact Explanations */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#183247]">Operational Weather Impact Assessment</h3>
          <StatusPill status={weather?.severity_level || 'LOW'} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
          {weather &&
            [
              ['Vessel ETA', weather.impacts.vessel_eta],
              ['Port Operations', weather.impacts.port_operations],
              ['Cargo Handling', weather.impacts.cargo_handling],
              ['Berth Availability', weather.impacts.berth_availability],
              ['Anchorage Waiting', weather.impacts.anchorage_waiting],
            ].map(([title, desc]) => (
              <div key={title} className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15">
                <div className="font-semibold text-[#078F91] mb-1">{title}</div>
                <p className="text-[#718397] leading-relaxed">{desc}</p>
              </div>
            ))}
        </div>
      </div>

      {/* 72h Marine Forecast Chart */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#183247]">72-Hour Wave, Wind & Tide Forecast</h3>
          <DataBadge source={weather?.data_source || 'SIMULATED'} />
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weather?.forecast || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
              <XAxis
                dataKey="time"
                stroke="#718397"
                fontSize={10}
                tickFormatter={(v) => new Date(v).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit' })}
              />
              <YAxis stroke="#718397" fontSize={10} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }}
              />
              <Line type="monotone" dataKey="wave_height_m" name="Wave (m)" stroke="#269B72" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="wind_speed_knots" name="Wind (kn)" stroke="#078F91" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="tide_height_m" name="Tide (m)" stroke="#E5A441" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
