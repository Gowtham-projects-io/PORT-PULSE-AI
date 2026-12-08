import React, { useEffect, useState } from 'react';
import {
  Anchor,
  Camera,
  Eye,
  Fuel,
  Info,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
  Ship,
  Sparkles,
  Waves,
} from 'lucide-react';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import {
  deriveOperationalStage,
  MARITIME_OPERATIONAL_STAGES,
  OceanScene3D,
} from '../components/three/OceanScene3D';
import { MaritimeMap } from '../components/maps/MaritimeMap';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';

export const OceanIntelligence3DPage: React.FC = () => {
  const {
    vessels,
    berths,
    predictions,
    weather,
    overview,
    selectedVesselId,
    setSelectedVesselId,
    stepAIS,
  } = usePortData();

  const [showRoutes, setShowRoutes] = useState(true);
  const [showAnchorage, setShowAnchorage] = useState(true);
  const [showBerths, setShowBerths] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [cameraMode, setCameraMode] = useState('port');
  const [fallback2D, setFallback2D] = useState(false);
  const [conflictVesselIds, setConflictVesselIds] = useState<number[]>([]);
  const [stageIndex, setStageIndex] = useState<number | null>(null);
  const [playingStages, setPlayingStages] = useState(false);

  useEffect(() => {
    api
      .getConflicts()
      .then((res) => {
        const ids = new Set<number>();
        (res.conflicts || []).forEach((c: any) => {
          if (c.concern_level !== 'LOW CONCERN') {
            if (c.vessel_a?.id) ids.add(c.vessel_a.id);
            if (c.vessel_b?.id) ids.add(c.vessel_b.id);
          }
        });
        setConflictVesselIds(Array.from(ids));
      })
      .catch(() => {});
  }, [vessels.length]);

  useEffect(() => {
    if (!playingStages) return;
    const id = window.setInterval(() => {
      setStageIndex((prev) => {
        const cur = prev === null ? 0 : prev + 1;
        if (cur >= MARITIME_OPERATIONAL_STAGES.length) {
          setPlayingStages(false);
          return 0;
        }
        return cur;
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [playingStages]);

  const selectedVessel = vessels.find((v) => v.id === selectedVesselId) || vessels[0] || null;
  const latestPred = predictions[0];
  const stage =
    stageIndex !== null
      ? MARITIME_OPERATIONAL_STAGES[stageIndex]
      : selectedVessel
      ? deriveOperationalStage(selectedVessel)
      : 'Monitoring';

  const recSpeed = selectedVessel
    ? Math.max(
        selectedVessel.min_speed_knots,
        Math.min(selectedVessel.max_speed_knots, Number((selectedVessel.speed_knots * 0.76).toFixed(1)))
      )
    : 11.4;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="3D Photorealistic Cuddalore Port Digital Twin"
        subtitle="See the Port. Predict the Arrival. Optimize the Voyage. — Geographically grounded satellite twin & AI arrival paths"
        source="SIMULATED"
        actions={
          <>
            <button
              onClick={() => setFallback2D((v) => !v)}
              aria-pressed={fallback2D}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] hover:border-[#078F91] text-[#183247] text-xs font-semibold shadow-softCard transition"
            >
              {fallback2D ? 'Switch to 3D Twin' : 'Accessible 2D Map Fallback'}
            </button>
            <button
              onClick={() => stepAIS()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] text-xs font-semibold shadow-softCard transition"
            >
              Advance Simulated AIS
            </button>
          </>
        }
      />

      <div className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] shadow-softCard text-xs text-[#183247] flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#078F91] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#183247]">Configurable Demonstration Infrastructure:</strong> Satellite ground imagery
          is Web Mercator-aligned to Cuddalore Port (11.7165°N, 79.7764°E); two berth slots and vessel tracks are
          demonstration models rather than a verified hydrographic survey.
        </span>
      </div>

      {/* Main 3D Viewport with Clean Arctic White Controls */}
      <div className="glass-panel rounded-2xl p-3 sm:p-4 space-y-3">
        {/* 5 Required Camera Modes + Digital Twin Layer Toggles */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <span className="text-[11px] text-[#718397] font-semibold flex items-center gap-1 mr-1 shrink-0">
              <Camera className="w-3.5 h-3.5 text-[#078F91]" /> Camera:
            </span>
            {[
              ['satellite', 'Satellite View'],
              ['drone', 'Drone View'],
              ['port', 'Port Overview'],
              ['vessel', 'Vessel Follow View'],
              ['berth', 'Berth Inspection View'],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setCameraMode(key)}
                className={`shrink-0 min-h-[38px] sm:min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  cameraMode === key
                    ? 'bg-[#078F91] text-[#FFFFFF] border-[#078F91]'
                    : 'bg-[#F4F7FA] text-[#718397] border-[#DCE5EC] hover:text-[#183247]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              [showRoutes, setShowRoutes, 'Teal AI Route', Route],
              [showAnchorage, setShowAnchorage, 'Anchorage', Navigation],
              [showBerths, setShowBerths, 'Demo Berths', Anchor],
              [showLabels, setShowLabels, 'Labels', Eye],
            ].map(([active, setter, label, Icon]: any) => (
              <button
                key={label}
                onClick={() => setter(!active)}
                className={`min-h-[36px] sm:min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition ${
                  active
                    ? 'bg-[#078F91]/10 text-[#078F91] border-[#078F91]/40'
                    : 'bg-[#F4F7FA] text-[#718397] border-[#DCE5EC]'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* 3D Canvas — Unobstructed */}
        <div className="relative h-[clamp(320px,58vh,620px)] rounded-xl overflow-hidden border border-[#DCE5EC]">
          {fallback2D ? (
            <MaritimeMap
              vessels={vessels}
              berths={berths}
              selectedVesselId={selectedVessel?.id ?? null}
              onSelectVessel={(id) => setSelectedVesselId(id)}
              heightClass="h-full"
            />
          ) : (
            <OceanScene3D
              vessels={vessels}
              berths={berths}
              weather={weather}
              selectedVesselId={selectedVessel?.id ?? null}
              onSelectVessel={(id) => {
                setSelectedVesselId(id);
                setCameraMode('vessel');
              }}
              showRoutes={showRoutes}
              showAnchorage={showAnchorage}
              showBerths={showBerths}
              showLabels={showLabels}
              cameraPreset={cameraMode}
              onCameraInteract={() => setCameraMode('free')}
              conflictVesselIds={conflictVesselIds}
              operationStageIndex={stageIndex}
            />
          )}
        </div>

        {/* 10 Maritime Operational Stages Sequence Controls */}
        <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold font-display text-[#183247]">
              Maritime Operations Lifecycle (10 Stages):{' '}
              <span className="text-[#078F91]">{stage}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (stageIndex === null) setStageIndex(0);
                  setPlayingStages((p) => !p);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#078F91] text-[#FFFFFF] text-[11px] font-semibold flex items-center gap-1"
              >
                {playingStages ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {playingStages ? 'Pause Sequence' : 'Play 10-Stage Sequence'}
              </button>
              <button
                onClick={() => {
                  setPlayingStages(false);
                  setStageIndex(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#DCE5EC] text-[#183247] text-[11px] font-medium flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Live AIS Pos
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {MARITIME_OPERATIONAL_STAGES.map((st, idx) => (
              <button
                key={st}
                onClick={() => {
                  setPlayingStages(false);
                  setStageIndex(idx);
                }}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-medium border transition ${
                  stageIndex === idx
                    ? 'bg-[#183247] text-[#FFFFFF] border-[#183247]'
                    : 'bg-[#FFFFFF] text-[#718397] border-[#DCE5EC] hover:text-[#183247]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Telemetry & Legend Bar Below 3D Canvas */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] text-[11px]">
          <span className="flex items-center gap-1.5 text-[#183247] font-medium">
            <Waves className="w-3.5 h-3.5 text-[#078F91]" />
            Wave {weather?.wave_height_m ?? 1.2}m · Wind {weather?.wind_speed_knots ?? 13.5} kn · Tide{' '}
            {weather?.tide_height_m ?? 1.1}m
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1 text-[#078F91] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#078F91]" /> Recommended Route
            </span>
            <span className="flex items-center gap-1 text-[#39B9C6] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#39B9C6]" /> Current Position
            </span>
            <span className="flex items-center gap-1 text-[#E5A441] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#E5A441]" /> Waiting
            </span>
            <span className="flex items-center gap-1 text-[#D95F69] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#D95F69]" /> Conflict Advisory
            </span>
          </div>
        </div>
      </div>

      {/* Selected Vessel & AI Virtual Arrival Summary Cards Below 3D Scene */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {selectedVessel && (
          <div className="glass-panel rounded-2xl p-4 text-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase text-[#078F91] font-semibold flex items-center gap-1.5">
                  <span>Selected Vessel</span>
                  <DataBadge source={selectedVessel.data_source} />
                </div>
                <div className="text-base font-bold font-display text-[#183247] mt-0.5">
                  {selectedVessel.name}
                </div>
              </div>
              <StatusPill status={selectedVessel.operational_status} />
            </div>

            <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] text-[#718397]">Operational Stage</div>
                <div className="font-semibold text-[#078F91]">{stage}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#718397]">AI Slow-Steam Target</div>
                <div className="font-mono font-bold text-[#269B72]">{recSpeed} kn</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
              <div className="p-2 rounded-lg bg-[#F4F7FA] border border-[#DCE5EC] text-[#718397]">
                Speed: <strong className="text-[#183247] block">{selectedVessel.speed_knots.toFixed(1)} kn</strong>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA] border border-[#DCE5EC] text-[#718397]">
                HDG: <strong className="text-[#183247] block">{selectedVessel.heading_deg.toFixed(0)}°</strong>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA] border border-[#DCE5EC] text-[#718397]">
                Dist: <strong className="text-[#183247] block">{selectedVessel.distance_to_port_nm} NM</strong>
              </div>
              <div className="p-2 rounded-lg bg-[#F4F7FA] border border-[#DCE5EC] text-[#718397]">
                IMO: <strong className="text-[#183247] block">{selectedVessel.imo}</strong>
              </div>
            </div>
          </div>
        )}

        <div className="glass-panel rounded-2xl p-4 text-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold font-display text-sm text-[#078F91] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> AI Virtual Arrival Layer
            </span>
            <span className="font-mono text-xs text-[#183247] font-semibold">
              {latestPred?.confidence_score ?? 82}% conf.
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[#718397] text-[10px]">Berth Occupancy</div>
              <div className="font-mono font-bold text-[#183247] mt-0.5">
                {overview?.kpis.occupied_berths ?? 1} / {overview?.kpis.total_berths ?? 2} Occupied
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[#718397] text-[10px]">Avg Wait Time</div>
              <div className="font-mono font-bold text-[#E5A441] mt-0.5">
                {overview?.kpis.avg_anchorage_wait_hours ?? 3.8} hrs
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[#718397] text-[10px]">Est. Fuel Saved</div>
              <div className="font-mono font-bold text-[#078F91] mt-0.5">
                {overview?.kpis.predicted_fuel_savings_tonnes ?? 0} t
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC]">
              <div className="text-[#718397] text-[10px]">Est. CO₂ Avoided</div>
              <div className="font-mono font-bold text-[#269B72] mt-0.5">
                {overview?.kpis.estimated_co2_reduction_tonnes ?? 0} t
              </div>
            </div>
          </div>
          <div className="text-[11px] text-[#718397] pt-0.5">
            Predicted berth release:{' '}
            <strong className="text-[#183247] font-mono">
              {latestPred
                ? new Date(latestPred.predicted_release_time).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Available'}
            </strong>{' '}
            (Advisory estimate — not guaranteed)
          </div>
        </div>
      </div>

      {/* Fleet Selector Strip */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-bold font-display text-[#183247] flex items-center gap-2">
            <Ship className="w-4 h-4 text-[#078F91]" /> Select Vessel to Track in 3D ({vessels.length})
          </div>
          <div className="text-[11px] text-[#718397] hidden sm:flex items-center gap-1">
            <Fuel className="w-3.5 h-3.5 text-[#078F91]" /> Click any vessel card or 3D ship hull to follow
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {vessels.map((v) => (
            <button
              key={v.id}
              onClick={() => {
                setStageIndex(null);
                setSelectedVesselId(v.id);
                setCameraMode('vessel');
              }}
              className={`text-left p-3 rounded-xl border text-xs transition ${
                v.id === selectedVessel?.id
                  ? 'bg-[#078F91]/10 border-[#078F91] text-[#183247]'
                  : 'bg-[#F4F7FA] border-[#DCE5EC] text-[#718397] hover:text-[#183247] hover:border-[#39B9C6]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#183247] truncate">{v.name}</span>
                <StatusPill status={v.operational_status} />
              </div>
              <div className="text-[10px] font-mono mt-1 text-[#078F91] font-medium">{deriveOperationalStage(v)}</div>
              <div className="text-[10px] font-mono mt-0.5 text-[#718397]">
                {v.speed_knots.toFixed(1)} kn · {v.distance_to_port_nm} NM · {v.vessel_type}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
