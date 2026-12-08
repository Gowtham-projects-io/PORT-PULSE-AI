import React, { useEffect, useState } from 'react';
import {
  Anchor,
  Clock,
  Fuel,
  Gauge,
  Info,
  Leaf,
  Pause,
  Play,
  RotateCcw,
  Ship,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { AnimatedCounter, DataBadge, SectionHeader } from '../components/common/UIPrimitives';
import { JITResult } from '../types';

export const JITOptimizerPage: React.FC = () => {
  const { vessels, predictions, weather, selectedVesselId, refreshAll } = usePortData();

  const defaultVessel =
    vessels.find((v) => v.id === selectedVesselId) ||
    vessels.find((v) => v.operational_status === 'Approaching') ||
    vessels[0];

  const [vesselId, setVesselId] = useState<number>(defaultVessel?.id || 2);
  const [distanceNm, setDistanceNm] = useState<number>(180);
  const [currentSpeed, setCurrentSpeed] = useState<number>(16.2);
  const [hoursUntilBerth, setHoursUntilBerth] = useState<number>(16.5);
  const [minSpeed, setMinSpeed] = useState<number>(8.0);
  const [maxSpeed, setMaxSpeed] = useState<number>(21.0);
  const [propCoeff, setPropCoeff] = useState<number>(0.0124);
  const [auxTpd, setAuxTpd] = useState<number>(3.4);
  const [fuelPrice, setFuelPrice] = useState<number>(620);
  const [waveH, setWaveH] = useState<number>(weather?.wave_height_m ?? 1.2);
  const [windKn, setWindKn] = useState<number>(weather?.wind_speed_knots ?? 13.5);
  const [result, setResult] = useState<JITResult | null>(null);
  const [running, setRunning] = useState(false);

  // Voyage Animation state (0..1 normalized simulation timeline)
  const [animPlaying, setAnimPlaying] = useState(false);
  const [animProgressHours, setAnimProgressHours] = useState(0);

  useEffect(() => {
    const v = vessels.find((x) => x.id === vesselId);
    if (v) {
      setDistanceNm(Math.max(40, Math.round(v.distance_to_port_nm > 15 ? v.distance_to_port_nm * 14 : 165)));
      setCurrentSpeed(Math.max(9.0, v.speed_knots || v.design_speed_knots));
      setMinSpeed(v.min_speed_knots);
      setMaxSpeed(v.max_speed_knots);
      setPropCoeff(v.propulsion_coeff);
      setAuxTpd(v.aux_fuel_tpd);
    }
  }, [vesselId, vessels]);

  useEffect(() => {
    if (predictions.length > 0) {
      const pred = predictions[0];
      const hrs = Math.max(
        6,
        (new Date(pred.predicted_release_time).getTime() - Date.now()) / 3600000
      );
      setHoursUntilBerth(Number(hrs.toFixed(1)));
    }
  }, [predictions]);

  const handleOptimize = async (save = true) => {
    setRunning(true);
    try {
      const target = new Date(Date.now() + hoursUntilBerth * 3600 * 1000).toISOString();
      const res = await api.runJIT({
        vessel_id: vesselId,
        remaining_distance_nm: distanceNm,
        current_speed_knots: currentSpeed,
        target_berth_ready_time: target,
        min_speed_knots: minSpeed,
        max_speed_knots: maxSpeed,
        propulsion_coeff: propCoeff,
        aux_fuel_tpd: auxTpd,
        fuel_price_usd_per_tonne: fuelPrice,
        wave_height_m: waveH,
        wind_speed_knots: windKn,
        save_estimate: save,
      });
      setResult(res);
      setAnimProgressHours(0);
      setAnimPlaying(true);
      if (save) refreshAll();
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!result && vessels.length > 0) {
      handleOptimize(false);
    }
  }, [vessels.length]);

  const totalSimHours = result ? Math.max(result.available_travel_hours, result.scenario_a_traditional.sailing_hours) + 1 : 18;

  useEffect(() => {
    if (!animPlaying || !result) return;
    const id = window.setInterval(() => {
      setAnimProgressHours((prev) => {
        const next = prev + totalSimHours / 110;
        if (next >= totalSimHours) {
          setAnimPlaying(false);
          return totalSimHours;
        }
        return next;
      });
    }, 60);
    return () => clearInterval(id);
  }, [animPlaying, result, totalSimHours]);

  const chartData = result
    ? [
        {
          name: 'Sailing Fuel (t)',
          Traditional: result.scenario_a_traditional.sailing_fuel_tonnes,
          Optimized: result.scenario_b_optimized.sailing_fuel_tonnes,
        },
        {
          name: 'Anchorage Fuel (t)',
          Traditional: result.scenario_a_traditional.anchorage_fuel_tonnes,
          Optimized: result.scenario_b_optimized.anchorage_fuel_tonnes,
        },
        {
          name: 'Total Fuel (t)',
          Traditional: result.scenario_a_traditional.total_fuel_tonnes,
          Optimized: result.scenario_b_optimized.total_fuel_tonnes,
        },
        {
          name: 'Est. CO2 (t)',
          Traditional: result.scenario_a_traditional.co2_tonnes,
          Optimized: result.scenario_b_optimized.co2_tonnes,
        },
      ]
    : [];

  // Animation derived positions
  const tradSailingH = result?.scenario_a_traditional.sailing_hours ?? 10;
  const optSailingH = result?.scenario_b_optimized.sailing_hours ?? 16;
  const tradPct = Math.min(100, (animProgressHours / Math.max(0.1, tradSailingH)) * 100);
  const optPct = Math.min(100, (animProgressHours / Math.max(0.1, optSailingH)) * 100);
  const tradWaitingNow =
    animProgressHours > tradSailingH && animProgressHours < hoursUntilBerth;
  const berthCountdown = Math.max(0, hoursUntilBerth - animProgressHours);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="JIT Speed Optimization Engine & Voyage Animation"
        subtitle="SciPy-powered Just-In-Time arrival optimizer minimizing propulsion + anchorage fuel burn"
        source="SIMULATED"
      />

      {/* Disclaimers */}
      <div className="p-3.5 rounded-xl bg-[#E5A441]/10 border border-[#E5A441]/35 text-xs text-[#183247] flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#E5A441] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#E5A441]">Advisory & Fuel Model Notice: </strong>
          Speed recommendations remain <strong>advisory only</strong> and subject to Master, Shipping Operator, and VTS
          approval. Fuel estimates use an explicitly labeled cubic speed propulsion approximation plus separate auxiliary
          generator anchorage burn (not actual ship engine test curves).
        </div>
      </div>

      {/* Inputs + Results Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Inputs Panel */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-3">
          <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#078F91]" /> Voyage & Engine Parameters
          </div>

          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Select Vessel</label>
            <select
              value={vesselId}
              onChange={(e) => setVesselId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            >
              {vessels.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.vessel_type})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Remaining Distance (NM)</label>
              <input
                type="number"
                value={distanceNm}
                onChange={(e) => setDistanceNm(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Current Speed (kn)</label>
              <input
                type="number"
                step={0.1}
                value={currentSpeed}
                onChange={(e) => setCurrentSpeed(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Berth Ready In (hrs)</label>
              <input
                type="number"
                step={0.5}
                value={hoursUntilBerth}
                onChange={(e) => setHoursUntilBerth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Fuel Price ($/t)</label>
              <input
                type="number"
                value={fuelPrice}
                onChange={(e) => setFuelPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Min Safe Speed (kn)</label>
              <input
                type="number"
                step={0.5}
                value={minSpeed}
                onChange={(e) => setMinSpeed(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Max Speed (kn)</label>
              <input
                type="number"
                step={0.5}
                value={maxSpeed}
                onChange={(e) => setMaxSpeed(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Aux Burn (t/day)</label>
              <input
                type="number"
                step={0.1}
                value={auxTpd}
                onChange={(e) => setAuxTpd(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Wave / Wind (m / kn)</label>
              <div className="flex gap-1">
                <input
                  type="number"
                  step={0.1}
                  value={waveH}
                  onChange={(e) => setWaveH(Number(e.target.value))}
                  className="w-1/2 px-2 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
                />
                <input
                  type="number"
                  value={windKn}
                  onChange={(e) => setWindKn(Number(e.target.value))}
                  className="w-1/2 px-2 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-[#183247]"
                />
              </div>
            </div>
          </div>

          <button
            onClick={() => handleOptimize(true)}
            disabled={running}
            className="w-full py-2.5 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs shadow-softCard hover:opacity-95"
          >
            {running ? 'Running SciPy Optimizer...' : 'Run SciPy JIT Optimization'}
          </button>
        </div>

        {/* Right Comparison Cards + Chart */}
        <div className="xl:col-span-8 space-y-4">
          {result && (
            <>
              {/* Top Savings Summary Banner */}
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  ['Fuel Saved', result.comparison.fuel_saved_tonnes, 2, ' t', '#269B72'],
                  ['Fuel Reduction', result.comparison.fuel_reduction_pct, 1, '%', '#078F91'],
                  ['CO2 Avoided', result.comparison.co2_avoided_tonnes, 2, ' t', '#269B72'],
                  ['Wait Reduced', result.comparison.waiting_time_reduced_hours, 1, ' hrs', '#E5A441'],
                  ['Est. Cost Saved', result.comparison.estimated_cost_savings_usd, 0, ' USD', '#078F91'],
                ].map(([label, val, dec, suf, color]: any) => (
                  <div key={label} className="glass-panel rounded-2xl p-3.5">
                    <div className="text-[11px] text-[#718397]">{label}</div>
                    <div className="text-xl font-extrabold mt-1" style={{ color }}>
                      <AnimatedCounter value={val} decimals={dec} suffix={suf} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Scenario A vs Scenario B */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="glass-panel rounded-2xl p-4 border-[#E5A441]/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase text-[#E5A441]">
                      Scenario A: Traditional Arrival
                    </span>
                    <DataBadge source="ESTIMATE" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>Speed: <strong className="font-mono">{result.scenario_a_traditional.speed_knots} kn</strong></div>
                    <div>Sail Time: <strong className="font-mono">{result.scenario_a_traditional.sailing_hours} h</strong></div>
                    <div>Anchorage Wait: <strong className="font-mono text-[#D95F69]">{result.scenario_a_traditional.anchorage_wait_hours} h</strong></div>
                    <div>Sail Fuel: <strong className="font-mono">{result.scenario_a_traditional.sailing_fuel_tonnes} t</strong></div>
                    <div>Anchorage Fuel: <strong className="font-mono">{result.scenario_a_traditional.anchorage_fuel_tonnes} t</strong></div>
                    <div>Total Fuel: <strong className="font-mono text-[#E5A441]">{result.scenario_a_traditional.total_fuel_tonnes} t</strong></div>
                    <div className="col-span-2">Est. CO2: <strong className="font-mono">{result.scenario_a_traditional.co2_tonnes} tonnes</strong></div>
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-4 border-[#269B72]/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase text-[#269B72]">
                      Scenario B: PORT PULSE JIT Arrival
                    </span>
                    <DataBadge source="ESTIMATE" label="SCIPY OPTIMAL" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>JIT Speed: <strong className="font-mono text-[#269B72]">{result.scenario_b_optimized.recommended_speed_knots} kn</strong></div>
                    <div>Sail Time: <strong className="font-mono">{result.scenario_b_optimized.sailing_hours} h</strong></div>
                    <div>Anchorage Wait: <strong className="font-mono text-[#269B72]">{result.scenario_b_optimized.anchorage_wait_hours} h</strong></div>
                    <div>Sail Fuel: <strong className="font-mono">{result.scenario_b_optimized.sailing_fuel_tonnes} t</strong></div>
                    <div>Anchorage Fuel: <strong className="font-mono">{result.scenario_b_optimized.anchorage_fuel_tonnes} t</strong></div>
                    <div>Total Fuel: <strong className="font-mono text-[#269B72]">{result.scenario_b_optimized.total_fuel_tonnes} t</strong></div>
                    <div className="col-span-2">Est. CO2: <strong className="font-mono">{result.scenario_b_optimized.co2_tonnes} tonnes</strong></div>
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-4">
                <div className="text-xs text-[#183247] mb-2 font-medium">{result.advisory_note}</div>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
                      <XAxis dataKey="name" stroke="#718397" fontSize={10} />
                      <YAxis stroke="#718397" fontSize={10} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }}
                      />
                      <Bar dataKey="Traditional" fill="#E5A441" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Optimized" fill="#269B72" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Interactive JIT Voyage Animation Comparison */}
      {result && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#183247]">
                Interactive JIT Voyage Animation — Traditional vs PORT PULSE Arrival
              </h2>
              <p className="text-xs text-[#718397]">
                Elapsed Simulation Time: <strong className="font-mono text-[#078F91]">{animProgressHours.toFixed(1)}h</strong> ·
                Berth Ready Countdown: <strong className="font-mono text-[#269B72]">{berthCountdown.toFixed(1)}h</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAnimPlaying((p) => !p)}
                className="px-3 py-1.5 rounded-xl bg-[#078F91]/20 border border-[#078F91]/45 text-xs font-semibold text-[#078F91] flex items-center gap-1.5"
              >
                {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {animPlaying ? 'Pause' : 'Animate Voyage'}
              </button>
              <button
                onClick={() => {
                  setAnimPlaying(false);
                  setAnimProgressHours(0);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#E8EEF3] border border-[#078F91]/20 text-xs text-[#183247] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {/* Traditional Track */}
            <div className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E5A441]/25 space-y-2">
              <div className="flex flex-wrap items-center justify-between text-xs">
                <span className="font-bold text-[#E5A441]">
                  Track A — Traditional ({result.scenario_a_traditional.speed_knots} kn)
                </span>
                <span className="font-mono text-[#718397]">
                  Remaining: {Math.max(0, distanceNm * (1 - tradPct / 100)).toFixed(1)} NM ·{' '}
                  {tradWaitingNow ? (
                    <span className="text-[#D95F69] font-bold">ANCHORED & BURNING AUX FUEL</span>
                  ) : tradPct >= 100 ? (
                    <span className="text-[#269B72]">Berthed</span>
                  ) : (
                    'Steaming Fast'
                  )}
                </span>
              </div>
              <div className="relative h-8 rounded-lg bg-[#FFFFFF] border border-[#E5A441]/20 flex items-center px-2">
                <div className="h-1 w-full bg-[#E8EEF3] rounded" />
                <div
                  className="absolute top-1.5 transition-all duration-75 flex items-center gap-1 px-2 py-0.5 rounded bg-[#E5A441] text-[#FFFFFF] text-[10px] font-bold"
                  style={{ left: `calc(${Math.min(88, tradPct * 0.88)}%)` }}
                >
                  <Ship className="w-3 h-3" /> {tradWaitingNow ? 'WAITING' : 'SHIP A'}
                </div>
                <div className="ml-auto flex items-center gap-1 text-[10px] text-[#269B72] font-mono pl-2">
                  <Anchor className="w-3.5 h-3.5" /> BERTH
                </div>
              </div>
            </div>

            {/* PORT PULSE JIT Track */}
            <div className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#269B72]/30 space-y-2">
              <div className="flex flex-wrap items-center justify-between text-xs">
                <span className="font-bold text-[#269B72]">
                  Track B — PORT PULSE JIT ({result.scenario_b_optimized.recommended_speed_knots} kn)
                </span>
                <span className="font-mono text-[#718397]">
                  Remaining: {Math.max(0, distanceNm * (1 - optPct / 100)).toFixed(1)} NM ·{' '}
                  {optPct >= 100 ? (
                    <span className="text-[#269B72] font-bold">JUST-IN-TIME BERTH ARRIVAL!</span>
                  ) : (
                    'Eco-Speed Synchronized'
                  )}
                </span>
              </div>
              <div className="relative h-8 rounded-lg bg-[#FFFFFF] border border-[#269B72]/20 flex items-center px-2">
                <div className="h-1 w-full bg-[#E8EEF3] rounded" />
                <div
                  className="absolute top-1.5 transition-all duration-75 flex items-center gap-1 px-2 py-0.5 rounded bg-[#269B72] text-[#FFFFFF] text-[10px] font-bold"
                  style={{ left: `calc(${Math.min(88, optPct * 0.88)}%)` }}
                >
                  <Ship className="w-3 h-3" /> JIT B
                </div>
                <div className="ml-auto flex items-center gap-1 text-[10px] text-[#269B72] font-mono pl-2">
                  <Anchor className="w-3.5 h-3.5" /> BERTH
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
