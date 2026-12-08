import React, { useEffect, useState } from 'react';
import { Box, Pause, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';
import { OceanScene3D } from '../components/three/OceanScene3D';

export const DigitalTwinSimulationPage: React.FC = () => {
  const { vessels, berths, weather, selectedVesselId, setSelectedVesselId, refreshAll } = usePortData();
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [selectedKey, setSelectedKey] = useState('three_simultaneous_arrivals');
  const [activeResult, setActiveResult] = useState<any>(null);
  const [compareResults, setCompareResults] = useState<any[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [simTick, setSimTick] = useState(0);

  // Adjustable parameter overrides
  const [arrivalsCount, setArrivalsCount] = useState(3);
  const [cargoHours, setCargoHours] = useState(18);
  const [weatherFactor, setWeatherFactor] = useState(1.0);
  const [unavailBerths, setUnavailBerths] = useState(0);

  useEffect(() => {
    api.listScenarios().then((res) => {
      setScenarios(res.items || []);
      if (res.items?.[0]) {
        const first = res.items[0];
        setSelectedKey(first.scenario_key);
        setActiveResult(first.results);
        setCompareResults(res.items.map((x: any) => x.results).filter(Boolean));
        const p = first.parameters || {};
        setArrivalsCount(p.arrivals_count ?? 3);
        setCargoHours(p.cargo_hours ?? 18);
        setWeatherFactor(p.weather_factor ?? 1.0);
        setUnavailBerths(p.unavailable_berths ?? 0);
      }
    });
  }, []);

  const handleSelectScenario = (sc: any) => {
    setSelectedKey(sc.scenario_key);
    setActiveResult(sc.results);
    const p = sc.parameters || sc.results?.parameters || {};
    setArrivalsCount(p.arrivals_count ?? 3);
    setCargoHours(p.cargo_hours ?? 18);
    setWeatherFactor(p.weather_factor ?? 1.0);
    setUnavailBerths(p.unavailable_berths ?? 0);
    setSimTick(0);
  };

  const handleRun = async () => {
    const res = await api.runScenario({
      scenario_key: selectedKey,
      overrides: {
        num_berths: Math.max(2, berths.length),
        arrivals_count: arrivalsCount,
        cargo_hours: cargoHours,
        weather_factor: weatherFactor,
        berth_unavailable: unavailBerths,
      },
      apply_to_shared_state: true,
    });
    setActiveResult(res);
    setIsPlaying(true);
    setSimTick(1);
    setCompareResults((prev) => {
      const others = prev.filter((x) => x.scenario_key !== res.scenario_key);
      return [...others, res];
    });
    refreshAll();
  };

  const handleReset = () => {
    setIsPlaying(false);
    setSimTick(0);
    const sc = scenarios.find((s) => s.scenario_key === selectedKey);
    if (sc) handleSelectScenario(sc);
  };

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setSimTick((t) => (t >= 100 ? 0 : t + 2));
    }, 120);
    return () => clearInterval(id);
  }, [isPlaying]);

  // Reflect scenario adjustments dynamically in 3D twin preview
  const simulatedBerths = berths.map((b, idx) =>
    idx < unavailBerths ? { ...b, operational_status: 'Temporarily Unavailable' as const } : b
  );
  const simulatedVessels = vessels.map((v, idx) =>
    isPlaying && v.operational_status === 'Approaching'
      ? {
          ...v,
          longitude: v.longitude - (simTick * 0.0012 * (idx % 2 === 0 ? 1 : 0.8)),
        }
      : v
  );

  const s = activeResult?.summary;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Interactive 3D Digital Twin Simulation"
        subtitle="SimPy discrete-event queueing engine coupled with 3D terminal visualization across 6 disruption scenarios"
        source="SIMULATED"
      />

      {/* Scenario Selector Tabs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {scenarios.map((sc) => (
          <button
            key={sc.scenario_key}
            onClick={() => handleSelectScenario(sc)}
            className={`text-left p-3.5 rounded-2xl border transition ${
              selectedKey === sc.scenario_key
                ? 'bg-[#078F91]/15 border-[#078F91] shadow-softCard'
                : 'glass-panel hover:border-[#078F91]/40'
            }`}
          >
            <div className="text-xs font-bold text-[#183247]">{sc.name}</div>
            <p className="text-[11px] text-[#718397] mt-1 line-clamp-2">{sc.description}</p>
          </button>
        ))}
      </div>

      {/* Controls + 3D Twin + Results */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-4">
          <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <Box className="w-4 h-4 text-[#078F91]" /> Simulation Control Panel
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="flex justify-between text-[#718397] mb-1">
                <span>Incoming Vessels</span>
                <strong className="text-[#078F91] font-mono">{arrivalsCount}</strong>
              </label>
              <input
                type="range"
                min={1}
                max={8}
                value={arrivalsCount}
                onChange={(e) => setArrivalsCount(Number(e.target.value))}
                className="w-full accent-[#078F91]"
              />
            </div>
            <div>
              <label className="flex justify-between text-[#718397] mb-1">
                <span>Cargo Unloading Duration (hrs)</span>
                <strong className="text-[#078F91] font-mono">{cargoHours}h</strong>
              </label>
              <input
                type="range"
                min={8}
                max={40}
                value={cargoHours}
                onChange={(e) => setCargoHours(Number(e.target.value))}
                className="w-full accent-[#078F91]"
              />
            </div>
            <div>
              <label className="flex justify-between text-[#718397] mb-1">
                <span>Weather Slowdown Factor</span>
                <strong className="text-[#E5A441] font-mono">{weatherFactor.toFixed(2)}x</strong>
              </label>
              <input
                type="range"
                min={0.9}
                max={1.8}
                step={0.05}
                value={weatherFactor}
                onChange={(e) => setWeatherFactor(Number(e.target.value))}
                className="w-full accent-[#E5A441]"
              />
            </div>
            <div>
              <label className="flex justify-between text-[#718397] mb-1">
                <span>Unavailable / Restricted Berths</span>
                <strong className="text-[#D95F69] font-mono">{unavailBerths}</strong>
              </label>
              <input
                type="range"
                min={0}
                max={Math.max(1, berths.length - 1)}
                value={unavailBerths}
                onChange={(e) => setUnavailBerths(Number(e.target.value))}
                className="w-full accent-[#D95F69]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRun}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> Run Simulation
            </button>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className="py-2.5 px-3 rounded-xl bg-[#E8EEF3] border border-[#078F91]/30 text-xs text-[#183247]"
              title="Pause / Resume Twin Animation"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleReset}
              className="py-2.5 px-3 rounded-xl bg-[#E8EEF3] border border-[#078F91]/30 text-xs text-[#183247]"
              title="Reset Scenario"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {s && (
            <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15">
                <div className="text-[10px] text-[#718397]">Berth Availability</div>
                <div className="font-bold text-[#078F91] mt-0.5">{s.updated_berth_availability}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15">
                <div className="text-[10px] text-[#718397]">Congestion Level</div>
                <div className="mt-0.5">
                  <StatusPill status={s.congestion_level} />
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15">
                <div className="text-[10px] text-[#718397]">Trad → JIT Avg Wait</div>
                <div className="font-mono font-bold text-[#269B72] mt-0.5">
                  {s.traditional_avg_wait_hours}h → {s.jit_avg_wait_hours}h
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15">
                <div className="text-[10px] text-[#718397]">Fuel & CO2 Saved</div>
                <div className="font-mono font-bold text-[#269B72] mt-0.5">
                  {s.fuel_saved_tonnes}t / {s.co2_avoided_tonnes}t
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3D Digital Twin View */}
        <div className="xl:col-span-8 glass-panel rounded-2xl p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-[#183247]">
              Live Digital Twin Canvas {isPlaying ? `(Sim Tick ${simTick}%)` : '(Ready)'}
            </span>
            <DataBadge source="SIMULATED" label="SIMPY + 3D TWIN" />
          </div>
          <div className="h-[clamp(280px,46vh,430px)]">
            <OceanScene3D
              vessels={simulatedVessels}
              berths={simulatedBerths}
              weather={
                weather
                  ? { ...weather, wave_height_m: weather.wave_height_m * weatherFactor }
                  : null
              }
              selectedVesselId={selectedVesselId}
              onSelectVessel={(id) => setSelectedVesselId(id)}
              showRoutes
              showAnchorage
              showBerths
              cameraPreset="overview"
            />
          </div>
        </div>
      </div>

      {/* Scenario Comparison Chart */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#183247]">Compare Scenarios — Traditional vs JIT Waiting Time (hrs)</h3>
          <DataBadge source="SIMULATED" />
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={compareResults.map((r) => ({
                name: r.name.split(':')[0],
                TraditionalWait: r.summary?.traditional_avg_wait_hours ?? 0,
                JITWait: r.summary?.jit_avg_wait_hours ?? 0,
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
              <XAxis dataKey="name" stroke="#718397" fontSize={11} />
              <YAxis stroke="#718397" fontSize={10} />
              <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }} />
              <Bar dataKey="TraditionalWait" name="Traditional Avg Wait (h)" fill="#E5A441" radius={[4, 4, 0, 0]} />
              <Bar dataKey="JITWait" name="PORT PULSE JIT Wait (h)" fill="#269B72" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export const OperationalRestrictionsPage: React.FC = () => {
  const { berths, restrictions, refreshAll } = usePortData();
  const { canEditBerths } = useAuth();

  const [berthId, setBerthId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Naval/Security Restriction');
  const [severity, setSeverity] = useState('HIGH');
  const [reason, setReason] = useState('');
  const [durationHours, setDurationHours] = useState(18);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const now = new Date();
      const end = new Date(now.getTime() + durationHours * 3600 * 1000);
      const res = await api.createRestriction({
        port_code: 'INCUD',
        berth_id: berthId ? Number(berthId) : null,
        title,
        category,
        severity,
        reason,
        start_time: now.toISOString(),
        end_time: end.toISOString(),
        is_active: true,
      });
      setTitle('');
      setReason('');
      await refreshAll();
      setFeedback(
        `Restriction activated. Cascaded updates: marked ${res.cascade?.affected_berths?.join(', ')} unavailable, recalculated ${res.cascade?.recalculated_predictions} predictions, generated alert ${res.cascade?.alert_code}.`
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggle = async (id: number) => {
    setError('');
    try {
      await api.toggleRestriction(id);
      await refreshAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Naval & Operational Restrictions Management"
        subtitle="Confirmed port, maintenance, weather, emergency & authorized naval/security restrictions with automated cascading"
        source="MANUAL"
      />

      <div className="p-3.5 rounded-xl bg-[#D95F69]/10 border border-[#D95F69]/35 text-xs text-[#183247] flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#D95F69] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#D95F69]">Operational Security & Status Separation: </strong>
          PORT PULSE <strong>never predicts classified naval movements</strong>. Restrictions must be manually entered
          by authorized operators. Physical Status (Empty/Occupied) is strictly separated from Operational Status
          (whether a berth can actually be used).
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-[#269B72]/15 border border-[#269B72]/40 text-xs text-[#269B72]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#D95F69]/15 border border-[#D95F69]/40 text-xs text-[#D95F69]">
          {error}
        </div>
      )}

      {/* Current Physical vs Operational Berth Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {berths.map((b) => (
          <div key={b.id} className="glass-panel rounded-2xl p-4 space-y-2">
            <div className="text-sm font-bold text-[#183247]">{b.berth_code}</div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#718397]">Physical Status:</span>
              <StatusPill status={b.physical_status} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#718397]">Operational Status:</span>
              <StatusPill status={b.operational_status} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form onSubmit={handleCreate} className="xl:col-span-5 glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#183247]">Enter Confirmed Operational Restriction</h3>
          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Affected Scope</label>
            <select
              disabled={!canEditBerths}
              value={berthId}
              onChange={(e) => setBerthId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            >
              <option value="">Port-Wide (All Berths)</option>
              {berths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.berth_code} — {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Restriction Title</label>
            <input
              required
              disabled={!canEditBerths}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Authorized Coast Guard Security Window"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Category</label>
              <select
                disabled={!canEditBerths}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
              >
                <option>Naval/Security Restriction</option>
                <option>Berth Maintenance</option>
                <option>Emergency Closure</option>
                <option>Weather Restriction</option>
                <option>Port Restriction</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Duration (hours)</label>
              <input
                type="number"
                min={1}
                max={168}
                disabled={!canEditBerths}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Confirmed Reason / Authority Reference</label>
            <textarea
              required
              rows={3}
              disabled={!canEditBerths}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Notice to Mariners ref #2026-14..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            />
          </div>
          <button
            type="submit"
            disabled={!canEditBerths}
            className="w-full py-2.5 rounded-xl bg-[#D95F69] hover:bg-[#b84c56] text-[#FFFFFF] font-bold text-xs disabled:opacity-40"
          >
            Activate Restriction & Cascade Updates
          </button>
        </form>

        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#183247]">Restriction Log ({restrictions.length})</h3>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {restrictions.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#183247]">{r.title}</span>
                    <DataBadge source={r.data_source} />
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={r.is_active ? 'HIGH' : 'LOW'} />
                    {canEditBerths && (
                      <button
                        onClick={() => handleToggle(r.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#E8EEF3] border border-[#078F91]/30 text-[11px] text-[#078F91]"
                      >
                        {r.is_active ? 'Lift Restriction' : 'Re-Activate'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-[#078F91] font-mono">
                  {r.berth_code} · {r.category} · Entered by {r.entered_by}
                </div>
                <p className="text-[#718397]">{r.reason}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
