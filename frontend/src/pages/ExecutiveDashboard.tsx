import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Anchor,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Fuel,
  Leaf,
  Navigation,
  Ship,
  Sparkles,
  TrendingDown,
  Waves,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import {
  AnimatedCounter,
  DataBadge,
  LoadingPulse,
  SectionHeader,
  StatusPill,
} from '../components/common/UIPrimitives';
import { MaritimeMap } from '../components/maps/MaritimeMap';
import { OceanScene3D } from '../components/three/OceanScene3D';

export const ExecutiveDashboard: React.FC = () => {
  const {
    overview,
    vessels,
    berths,
    predictions,
    weather,
    selectedVesselId,
    setSelectedVesselId,
    loading,
  } = usePortData();
  const navigate = useNavigate();
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');

  useEffect(() => {
    api
      .getConflicts()
      .then((res) => {
        const mapped = (res.conflicts || []).map((c: any) => ({
          vessel_a_id: c.vessel_a?.id,
          vessel_b_id: c.vessel_b?.id,
          concern_level: c.concern_level,
          cpa_nm: c.cpa_nm,
        }));
        setConflicts(mapped);
      })
      .catch(() => {});
  }, [vessels.length]);

  if (loading && !overview) return <LoadingPulse />;
  const k = overview?.kpis;
  const trend = overview?.daily_trend || [];

  const kpiCards = [
    {
      label: 'Total Vessels',
      val: k?.total_monitored_vessels ?? vessels.length,
      decimals: 0,
      suffix: '',
      trend: `${k?.vessels_at_anchorage ?? 0} anchored`,
      trendUp: true,
      icon: Ship,
      color: '#183247',
      source: 'SIMULATED',
    },
    {
      label: 'Vessels Approaching',
      val: k?.approaching_vessels ?? 0,
      decimals: 0,
      suffix: '',
      trend: 'Bay of Bengal corridor',
      trendUp: true,
      icon: Navigation,
      color: '#078F91',
      source: 'SIMULATED',
    },
    {
      label: 'Berth Availability',
      val: k?.available_berths ?? 0,
      decimals: 0,
      suffix: ` / ${k?.total_berths ?? 2}`,
      trend: `${k?.berth_occupancy_pct ?? 0}% occupied`,
      trendUp: (k?.available_berths ?? 0) > 0,
      icon: Anchor,
      color: '#269B72',
      source: 'SIMULATED',
    },
    {
      label: 'Predicted Waiting Time',
      val: k?.avg_anchorage_wait_hours ?? 0,
      decimals: 1,
      suffix: ' hrs',
      trend: `${k?.anchorage_wait_reduced_hours ?? 0}h saved via JIT`,
      trendUp: false,
      icon: Clock,
      color: '#E5A441',
      source: 'HISTORICAL',
    },
    {
      label: 'Estimated Fuel Savings',
      val: k?.predicted_fuel_savings_tonnes ?? 0,
      decimals: 1,
      suffix: ' t',
      trend: 'Cubic speed JIT model',
      trendUp: true,
      icon: Fuel,
      color: '#078F91',
      source: 'ESTIMATE',
    },
    {
      label: 'CO₂ Emission Reduction',
      val: k?.estimated_co2_reduction_tonnes ?? 0,
      decimals: 1,
      suffix: ' t',
      trend: 'Advisory estimate',
      trendUp: true,
      icon: Leaf,
      color: '#269B72',
      source: 'ESTIMATE',
    },
  ];

  const approachingVessel =
    vessels.find((v) => v.id === selectedVesselId && v.operational_status === 'Approaching') ||
    vessels.find((v) => v.operational_status === 'Approaching') ||
    vessels[0];
  const targetBerth = berths.find((b) => b.operational_status !== 'Maintenance') || berths[0];
  const targetPred = predictions.find((p) => p.berth_code === targetBerth?.berth_code) || predictions[0];

  const isCompatible =
    approachingVessel && targetBerth
      ? approachingVessel.length_m <= targetBerth.max_length_m &&
        approachingVessel.draught_m <= targetBerth.max_draught_m
      : true;

  const recommendedSlowSpeed = approachingVessel
    ? Math.max(
        approachingVessel.min_speed_knots,
        Math.min(approachingVessel.max_speed_knots, Number((approachingVessel.speed_knots * 0.74).toFixed(1)))
      )
    : 11.4;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="PORT PULSE AI Command Center"
        subtitle="See the Port. Predict the Arrival. Optimize the Voyage. — Enterprise berth outlook & JIT arrival intelligence"
        source="SIMULATED"
        actions={
          <>
            <button
              onClick={() => navigate('/ocean-3d')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-semibold text-xs shadow-softCard transition"
            >
              Launch 3D Ocean Twin
            </button>
            <button
              onClick={() => navigate('/jit-optimizer')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] hover:border-[#078F91] text-[#183247] font-semibold text-xs shadow-softCard transition"
            >
              Open JIT Optimizer
            </button>
          </>
        }
      />

      {/* 6 Main Dashboard KPI Cards */}
      <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              className="glass-panel glass-panel-hover rounded-2xl p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[11px] text-[#718397] font-semibold leading-tight">{card.label}</span>
                <DataBadge source={card.source} />
              </div>
              <div className="flex items-end justify-between mt-1">
                <div>
                  <div className="text-2xl font-bold font-display text-[#183247]">
                    <AnimatedCounter value={card.val} decimals={card.decimals} suffix={card.suffix} />
                  </div>
                  <div className="text-[10px] text-[#718397] mt-1 flex items-center gap-1">
                    {card.trendUp ? (
                      <ArrowUpRight className="w-3 h-3 text-[#269B72]" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3 text-[#078F91]" />
                    )}
                    <span className="truncate">{card.trend}</span>
                  </div>
                </div>
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0"
                  style={{
                    backgroundColor: `${card.color}14`,
                    borderColor: `${card.color}30`,
                    color: card.color,
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* AI Recommendation Panel + AI Virtual Arrival Engine */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="xl:col-span-5 ai-emerald-glow rounded-2xl p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#078F91]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#078F91] font-display">
                  AI Recommendation Panel
                </span>
              </div>
              <DataBadge source="ESTIMATE" label="ADVISORY" />
            </div>

            <p className="text-sm font-medium text-[#183247] leading-relaxed">
              AI Recommendation: <strong className="text-[#078F91]">{approachingVessel?.name || 'MV Bay Meridian'}</strong>{' '}
              can reduce fuel consumption by adjusting its arrival speed to{' '}
              <strong className="font-mono text-[#183247]">{recommendedSlowSpeed} kn</strong> to match the predicted{' '}
              <strong className="font-mono text-[#183247]">{targetBerth?.berth_code || 'CUD-B1'}</strong> availability
              window.
            </p>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
                <div className="text-[10px] text-[#718397] uppercase font-semibold">Recommended Action</div>
                <div className="font-semibold text-[#183247] mt-0.5">
                  Advisory slow-steam to {recommendedSlowSpeed} kn
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
                <div className="text-[10px] text-[#718397] uppercase font-semibold">Expected Benefit</div>
                <div className="font-semibold text-[#269B72] mt-0.5 flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5" /> ~18–35% lower anchorage wait
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
                <div className="text-[10px] text-[#718397] uppercase font-semibold">Confidence Level</div>
                <div className="font-mono font-bold text-[#078F91] mt-0.5">
                  {targetPred?.confidence_score ?? 82}% (Probabilistic)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
                <div className="text-[10px] text-[#718397] uppercase font-semibold">Reason</div>
                <div className="text-[#718397] mt-0.5">
                  {targetBerth?.berth_code} unloading + {weather?.wave_height_m ?? 1.2}m swell margin
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-[#718397]">
              Subject to Master, Operator & VTS approval. Predictions are not guaranteed outcomes.
            </span>
            <button
              onClick={() => navigate('/jit-optimizer')}
              className="shrink-0 px-3.5 py-2 rounded-lg bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-semibold text-xs transition"
            >
              Simulate JIT
            </button>
          </div>
        </motion.div>

        {/* AI Virtual Arrival Engine Panel */}
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display text-[#183247] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#078F91]" /> AI Virtual Arrival Engine
              </h2>
              <p className="text-xs text-[#718397]">
                Focus Vessel: <strong className="text-[#183247]">{approachingVessel?.name}</strong> →{' '}
                {targetBerth?.berth_code} (Probabilistic 48–72h Forecast)
              </p>
            </div>
            <button
              onClick={() => navigate('/predictions')}
              className="text-xs text-[#078F91] hover:text-[#183247] font-semibold"
            >
              Full AI Prediction Engine →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Estimated Arrival (ETA)</div>
              <div className="font-mono font-bold text-[#183247] mt-1">
                {approachingVessel?.eta
                  ? new Date(approachingVessel.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : 'In Port'}
              </div>
              <div className="text-[10px] text-[#718397]">
                {approachingVessel?.distance_to_port_nm ?? 0} NM remaining
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Predicted Berth Ready</div>
              <div className="font-mono font-bold text-[#078F91] mt-1">
                {targetPred
                  ? new Date(targetPred.predicted_release_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Immediate'}
              </div>
              <div className="text-[10px] text-[#718397]">±{targetPred?.uncertainty_hours ?? 1.5}h band</div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Recommended Window</div>
              <div className="font-mono font-bold text-[#183247] mt-1">
                {targetPred
                  ? `${new Date(targetPred.window_start).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}–${new Date(targetPred.window_end).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'Open Window'}
              </div>
              <div className="text-[10px] text-[#718397]">Uncertainty window</div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Recommended Slow Speed</div>
              <div className="font-mono font-bold text-[#269B72] mt-1">{recommendedSlowSpeed} kn</div>
              <div className="text-[10px] text-[#718397]">
                Current: {approachingVessel?.speed_knots.toFixed(1)} kn
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] sm:col-span-2">
              <div className="text-[10px] text-[#718397] font-medium flex items-center gap-1">
                <Waves className="w-3 h-3 text-[#078F91]" /> Weather & Tide Conditions
              </div>
              <div className="font-mono text-[#183247] mt-1 font-medium">
                Wave {weather?.wave_height_m ?? 1.2}m · Wind {weather?.wind_speed_knots ?? 13.5} kn · Tide{' '}
                {weather?.tide_height_m ?? 1.1}m ({weather?.tide_state || 'Rising'})
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Berth Compatibility</div>
              <div className={`font-bold mt-1 ${isCompatible ? 'text-[#269B72]' : 'text-[#D95F69]'}`}>
                {isCompatible ? 'Compatible' : 'Check Draught/LOA'}
              </div>
              <div className="text-[10px] text-[#718397] font-mono">
                {approachingVessel?.draught_m}m / {targetBerth?.max_draught_m}m max
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[10px] text-[#718397] font-medium">Confidence Score</div>
              <div className="font-mono font-bold text-[#078F91] mt-1">
                {targetPred?.confidence_score ?? 82}%
              </div>
              <div className="text-[10px] text-[#718397]">Synthetic ML baseline</div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Visual Focus: 3D Photorealistic Port Digital Twin + Berth Status */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-panel rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold font-display text-[#183247]">
                Cuddalore Port Real-World 3D Digital Twin
              </h2>
              <p className="text-xs text-[#718397]">
                Satellite-grounded coastline, Bay of Bengal vessels, AI teal arrival routes & conflict advisories
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg overflow-hidden border border-[#DCE5EC] bg-[#F4F7FA]">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition ${
                    viewMode === '3d' ? 'bg-[#078F91] text-[#FFFFFF]' : 'text-[#718397]'
                  }`}
                >
                  3D Twin
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition ${
                    viewMode === '2d' ? 'bg-[#078F91] text-[#FFFFFF]' : 'text-[#718397]'
                  }`}
                >
                  2D Map
                </button>
              </div>
              <DataBadge source="SIMULATED" label="SIMULATED AIS" />
            </div>
          </div>
          {viewMode === '3d' ? (
            <div className="h-[clamp(280px,42vh,400px)] rounded-xl overflow-hidden border border-[#DCE5EC]">
              <OceanScene3D
                vessels={vessels}
                berths={berths}
                weather={weather}
                selectedVesselId={selectedVesselId}
                onSelectVessel={(id) => setSelectedVesselId(id)}
                showRoutes
                showAnchorage
                showBerths
                cameraPreset="port"
              />
            </div>
          ) : (
            <MaritimeMap
              vessels={vessels}
              berths={berths}
              selectedVesselId={selectedVesselId}
              onSelectVessel={(id) => setSelectedVesselId(id)}
              heightClass="h-[clamp(280px,42vh,400px)]"
              conflictPairs={conflicts}
            />
          )}
        </div>

        {/* Berth Management Status Summary */}
        <div className="xl:col-span-4 space-y-4">
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-display text-[#183247]">Berth Allocation & Status</h2>
              <button
                onClick={() => navigate('/berths')}
                className="text-xs text-[#078F91] hover:text-[#183247] font-semibold"
              >
                72h Timeline →
              </button>
            </div>
            <div className="space-y-2.5">
              {berths.map((b) => (
                <div
                  key={b.id}
                  onClick={() => navigate('/berths')}
                  className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] hover:border-[#078F91] cursor-pointer transition space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#183247] font-mono">{b.berth_code}</span>
                    <StatusPill status={b.operational_status} />
                  </div>
                  <div className="text-[11px] text-[#718397]">
                    Vessel: <strong className="text-[#183247]">{b.current_assignment?.vessel_name || 'Unoccupied'}</strong>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#718397]">
                    <span>Physical: {b.physical_status}</span>
                    <span className="text-[#078F91] font-semibold">
                      Release:{' '}
                      {b.latest_prediction
                        ? new Date(b.latest_prediction.predicted_release_time).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Now'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-bold font-display text-[#183247]">Recent Operational Alerts</h2>
              <button
                onClick={() => navigate('/reports-alerts')}
                className="text-xs text-[#078F91] hover:text-[#183247] font-semibold"
              >
                Alert Centre
              </button>
            </div>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {(overview?.recent_alerts || []).slice(0, 3).map((a) => (
                <div key={a.id} className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#183247]">{a.category}</span>
                    <StatusPill status={a.severity} />
                  </div>
                  <p className="text-[11px] text-[#718397] mt-1 line-clamp-1">{a.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold font-display text-[#183247]">Anchorage Waiting Trend</h3>
            <DataBadge source="HISTORICAL" />
          </div>
          <div className="h-48 sm:h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="arcticWaitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#078F91" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#078F91" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EEF3" />
                <XAxis dataKey="date" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DCE5EC', borderRadius: 10, color: '#183247' }}
                />
                <Area
                  type="monotone"
                  dataKey="anchorage_wait_h"
                  name="Wait (hrs)"
                  stroke="#078F91"
                  strokeWidth={2}
                  fill="url(#arcticWaitGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold font-display text-[#183247]">Estimated Fuel & CO₂ Impact</h3>
            <DataBadge source="ESTIMATE" />
          </div>
          <div className="h-48 sm:h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend.slice(-8)} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EEF3" />
                <XAxis dataKey="date" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #DCE5EC', borderRadius: 10, color: '#183247' }}
                />
                <Bar dataKey="fuel_tonnes" name="Est. Fuel (t)" fill="#183247" radius={[4, 4, 0, 0]} />
                <Bar dataKey="co2_tonnes" name="Est. CO2 (t)" fill="#39B9C6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
