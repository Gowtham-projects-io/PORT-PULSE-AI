import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Compass, Globe, Search, Ship, X } from 'lucide-react';
import { usePortData } from '../context/PortDataContext';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';
import { MaritimeMap } from '../components/maps/MaritimeMap';

export const VesselMonitoringPage: React.FC = () => {
  const {
    vessels,
    berths,
    aisFeedStatus,
    selectedVesselId,
    setSelectedVesselId,
    stepAIS,
  } = usePortData();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [destFilter, setDestFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'eta' | 'speed' | 'distance'>('eta');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const types = ['All', ...Array.from(new Set(vessels.map((v) => v.vessel_type)))];
  const statuses = ['All', 'Sailing', 'Approaching', 'Anchored', 'Waiting', 'Berthed', 'Departed'];
  const destinations = ['All', ...Array.from(new Set(vessels.map((v) => v.destination)))];

  const filtered = useMemo(() => {
    return vessels
      .filter((v) => {
        if (typeFilter !== 'All' && v.vessel_type !== typeFilter) return false;
        if (statusFilter !== 'All' && v.operational_status !== statusFilter) return false;
        if (destFilter !== 'All' && v.destination !== destFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          if (
            !v.name.toLowerCase().includes(q) &&
            !v.imo.includes(q) &&
            !v.mmsi.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'speed') return b.speed_knots - a.speed_knots;
        if (sortBy === 'distance') return a.distance_to_port_nm - b.distance_to_port_nm;
        const ea = a.eta ? new Date(a.eta).getTime() : Number.MAX_SAFE_INTEGER;
        const eb = b.eta ? new Date(b.eta).getTime() : Number.MAX_SAFE_INTEGER;
        return ea - eb;
      });
  }, [vessels, typeFilter, statusFilter, destFilter, search, sortBy]);

  const activeVessel = vessels.find((v) => v.id === selectedVesselId) || filtered[0] || null;

  const handleSelectVessel = (id: number) => {
    setSelectedVesselId(id);
    setMobileSheetOpen(true);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <SectionHeader
        title="Vessel Monitoring & AIS Tracking"
        subtitle="AISStream.io WebSocket-ready vessel tracker with stale AIS detection and simulated telemetry fallback"
        source={aisFeedStatus?.aisstream_configured ? 'LIVE' : 'SIMULATED'}
        actions={
          <button
            onClick={() => stepAIS()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#E8EEF3] border border-[#078F91]/40 text-xs font-semibold text-[#078F91] hover:bg-[#E8EEF3]"
          >
            Simulate Next AIS Tick
          </button>
        }
      />

      {/* AIS Feed Banner */}
      <div className="glass-panel rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#718397]">
          <Ship className="w-4 h-4 text-[#078F91] shrink-0" />
          <span>{aisFeedStatus?.note || 'Simulated AIS movement active (never labeled as live AIS).'}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#718397]">Stale threshold: &gt; 20 min</span>
          <DataBadge source={aisFeedStatus?.aisstream_configured ? 'LIVE' : 'SIMULATED'} />
        </div>
      </div>

      {/* Filters Bar */}
      <div className="glass-panel rounded-2xl p-3 sm:p-4 grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <div className="relative xs:col-span-2 lg:col-span-1">
          <Search className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
          <input
            aria-label="Filter vessels by Name, IMO, or MMSI"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, IMO, MMSI..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247]"
          />
        </div>
        <select
          aria-label="Filter by vessel type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247]"
        >
          {types.map((t) => (
            <option key={t} value={t}>
              Type: {t}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by operational status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247]"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by destination"
          value={destFilter}
          onChange={(e) => setDestFilter(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247]"
        >
          {destinations.map((d) => (
            <option key={d} value={d}>
              Dest: {d}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort vessels"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247]"
        >
          <option value="eta">Sort by ETA</option>
          <option value="distance">Sort by Distance (NM)</option>
          <option value="speed">Sort by Speed (kn)</option>
        </select>
      </div>

      {/* Mobile & Tablet (< xl): Map Priority + Compact Vessel Cards (No wide horizontal table scroll!) */}
      <div className="xl:hidden space-y-4">
        <div className="glass-panel rounded-2xl p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold font-display text-[#183247]">Live Tracking Map (Tap Vessel)</span>
            <DataBadge source="SIMULATED" />
          </div>
          <MaritimeMap
            vessels={filtered}
            berths={berths}
            selectedVesselId={activeVessel?.id ?? null}
            onSelectVessel={handleSelectVessel}
            heightClass="h-[clamp(240px,38vh,320px)]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((v) => (
            <button
              key={v.id}
              onClick={() => handleSelectVessel(v.id)}
              className={`text-left p-3.5 rounded-2xl border transition space-y-2 ${
                v.id === activeVessel?.id
                  ? 'bg-[#078F91]/12 border-[#078F91]'
                  : 'glass-panel hover:border-[#078F91]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#183247] truncate">{v.name}</div>
                  <div className="text-[10px] font-mono text-[#718397]">IMO {v.imo}</div>
                </div>
                <StatusPill status={v.operational_status} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-[#718397]">
                <div>SOG: <strong className="text-[#269B72]">{v.speed_knots.toFixed(1)} kn</strong></div>
                <div>HDG: <strong className="text-[#183247]">{v.heading_deg.toFixed(0)}°</strong></div>
                <div>Dist: <strong className="text-[#078F91]">{v.distance_to_port_nm} NM</strong></div>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#718397]">
                  ETA: {v.eta ? new Date(v.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'In Port'}
                </span>
                {v.is_ais_stale ? (
                  <span className="text-[#D95F69] font-semibold">STALE AIS</span>
                ) : (
                  <span className="text-[#078F91]">Fresh AIS</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Bottom Sheet for Selected Vessel Details */}
      {mobileSheetOpen && activeVessel && (
        <div className="xl:hidden fixed inset-x-0 bottom-16 z-40 px-3 pb-2">
          <div className="glass-panel border-[#078F91] rounded-2xl p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold font-display text-[#183247]">{activeVessel.name}</div>
                <div className="text-[11px] font-mono text-[#718397]">
                  IMO {activeVessel.imo} · {activeVessel.vessel_type}
                </div>
              </div>
              <button
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close vessel bottom sheet"
                className="p-2 rounded-lg bg-[#F4F7FA] text-[#718397]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
              <div className="p-2 rounded-lg bg-[#F4F7FA]">
                <div className="text-[9px] text-[#718397]">SPEED</div>
                <div className="text-[#269B72] font-bold">{activeVessel.speed_knots.toFixed(1)} kn</div>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA]">
                <div className="text-[9px] text-[#718397]">HDG</div>
                <div className="text-[#183247] font-bold">{activeVessel.heading_deg.toFixed(0)}°</div>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA]">
                <div className="text-[9px] text-[#718397]">DIST</div>
                <div className="text-[#078F91] font-bold">{activeVessel.distance_to_port_nm} NM</div>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA]">
                <div className="text-[9px] text-[#718397]">DRAUGHT</div>
                <div className="text-[#183247] font-bold">{activeVessel.draught_m} m</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setSelectedVesselId(activeVessel.id);
                  navigate('/ocean-3d');
                }}
                className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-[#078F91] text-[#FFFFFF] font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" /> Show on 3D Twin
              </button>
              <button
                onClick={() => {
                  setSelectedVesselId(activeVessel.id);
                  navigate('/jit-optimizer');
                }}
                className="min-h-[42px] py-2 px-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/40 text-[#269B72] text-xs font-semibold flex items-center gap-1"
              >
                <Compass className="w-3.5 h-3.5" /> JIT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop (>= xl): Full AIS Table + Side Detail Panel */}
      <div className="hidden xl:grid xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[#718397] uppercase text-[10px] tracking-wider border-b border-[#078F91]/15">
                <tr>
                  <th className="py-3 px-4">Vessel / IMO / MMSI</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Position</th>
                  <th className="py-3 px-3">SOG / COG</th>
                  <th className="py-3 px-3">Draught</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">AIS Freshness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#078F91]/10">
                {filtered.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedVesselId(v.id)}
                    className={`cursor-pointer transition ${
                      v.id === activeVessel?.id ? 'bg-[#078F91]/10' : 'hover:bg-[#F4F7FA]'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#183247] flex items-center gap-2">
                        {v.name}
                        <DataBadge source={v.data_source} />
                      </div>
                      <div className="text-[11px] text-[#718397] font-mono">
                        IMO {v.imo} · MMSI {v.mmsi}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#183247]">{v.vessel_type}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#718397]">
                      {v.latitude.toFixed(3)}°N, {v.longitude.toFixed(3)}°E
                      <div className="text-[#078F91]">{v.distance_to_port_nm} NM</div>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <span className="text-[#269B72] font-semibold">{v.speed_knots.toFixed(1)} kn</span>
                      <div className="text-[11px] text-[#718397]">{v.course_deg.toFixed(0)}°</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[#183247]">{v.draught_m.toFixed(1)} m</td>
                    <td className="py-3 px-3">
                      <StatusPill status={v.operational_status} />
                    </td>
                    <td className="py-3 px-3">
                      {v.is_ais_stale ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D95F69]/15 text-[#D95F69] border border-[#D95F69]/40 text-[10px] font-semibold">
                          <AlertCircle className="w-3 h-3" /> STALE AIS
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#269B72]">
                          Fresh ({new Date(v.last_ais_update).toLocaleTimeString()})
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Desktop Vessel Detail Panel */}
        <div className="xl:col-span-4 space-y-4">
          {activeVessel && (
            <div className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#183247]">{activeVessel.name}</h3>
                  <div className="text-xs text-[#718397] font-mono">
                    IMO {activeVessel.imo} · {activeVessel.flag}
                  </div>
                </div>
                <StatusPill status={activeVessel.operational_status} />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setSelectedVesselId(activeVessel.id);
                    navigate('/ocean-3d');
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#078F91] text-[#FFFFFF] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5" /> Show on 3D Ocean
                </button>
                <button
                  onClick={() => {
                    setSelectedVesselId(activeVessel.id);
                    navigate('/jit-optimizer');
                  }}
                  className="py-2 px-3 rounded-xl bg-[#E8EEF3] border border-[#078F91]/35 text-[#078F91] text-xs font-semibold flex items-center gap-1"
                >
                  <Compass className="w-3.5 h-3.5" /> Optimize JIT
                </button>
              </div>

              <MaritimeMap
                vessels={[activeVessel]}
                berths={berths}
                selectedVesselId={activeVessel.id}
                heightClass="h-[190px]"
              />

              <div>
                <div className="text-xs font-semibold text-[#183247] mb-2">
                  Recent AIS Movement History ({activeVessel.movement_history.length} waypoints)
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {activeVessel.movement_history
                    .slice()
                    .reverse()
                    .map((pt, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-[#F4F7FA] border border-[#078F91]/10 font-mono"
                      >
                        <span className="text-[#718397]">
                          {pt.latitude.toFixed(3)}°, {pt.longitude.toFixed(3)}°
                        </span>
                        <span className="text-[#078F91]">{pt.speed_knots.toFixed(1)} kn</span>
                        <span className="text-[#718397]">
                          {new Date(pt.recorded_at).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
