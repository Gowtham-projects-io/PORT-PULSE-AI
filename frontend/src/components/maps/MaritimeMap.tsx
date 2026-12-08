import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Vessel, Berth } from '../../types';

interface MaritimeMapProps {
  vessels: Vessel[];
  berths: Berth[];
  selectedVesselId?: number | null;
  onSelectVessel?: (id: number) => void;
  heightClass?: string;
  showCongestionRings?: boolean;
  conflictPairs?: Array<{
    vessel_a_id?: number;
    vessel_b_id?: number;
    concern_level?: string;
    cpa_nm?: number;
  }>;
}

type MapStyle = 'street' | 'satellite' | 'nautical';

const TILE_LAYERS: Record<MapStyle, { url: string; labelsUrl?: string; label: string }> = {
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    label: 'Chart Map',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelsUrl:
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    label: 'Satellite',
  },
  nautical: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    label: 'Light Voyager',
  },
};

const PORT_BOUNDARY: [number, number][] = [
  [11.732, 79.772],
  [11.732, 79.805],
  [11.698, 79.805],
  [11.698, 79.770],
];

const APPROACH_CHANNEL_NORTH: [number, number][] = [
  [11.86, 80.32],
  [11.78, 80.02],
  [11.725, 79.84],
  [11.7165, 79.7795],
];

const APPROACH_CHANNEL_SOUTH: [number, number][] = [
  [11.58, 80.22],
  [11.66, 79.96],
  [11.705, 79.83],
  [11.7138, 79.7788],
];

export const MaritimeMap: React.FC<MaritimeMapProps> = ({
  vessels,
  berths,
  selectedVesselId,
  onSelectVessel,
  heightClass = 'h-[360px]',
  showCongestionRings = false,
  conflictPairs = [],
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyle>('satellite');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [11.72, 79.92],
      zoom: 11,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: true,
      attributionControl: false,
    });

    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

    const tileGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileGroupRef.current = tileGroup;
    overlayGroupRef.current = overlayGroup;

    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileGroupRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const tileGroup = tileGroupRef.current;
    if (!tileGroup) return;
    tileGroup.clearLayers();

    const cfg = TILE_LAYERS[mapStyle];
    L.tileLayer(cfg.url, { maxZoom: 18 }).addTo(tileGroup);
    if (cfg.labelsUrl) {
      L.tileLayer(cfg.labelsUrl, { maxZoom: 18, opacity: 0.88 }).addTo(tileGroup);
    }
  }, [mapStyle]);

  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    L.polygon(PORT_BOUNDARY, {
      color: '#078F91',
      weight: 2,
      dashArray: '5 4',
      fillColor: '#078F91',
      fillOpacity: 0.1,
    })
      .bindTooltip('Cuddalore Port Operational Boundary (INCUD)', { direction: 'top' })
      .addTo(group);

    L.polyline(APPROACH_CHANNEL_NORTH, {
      color: '#078F91',
      weight: 2.5,
      opacity: 0.9,
      dashArray: '7 5',
      interactive: false,
    }).addTo(group);
    L.polyline(APPROACH_CHANNEL_SOUTH, {
      color: '#39B9C6',
      weight: 2.2,
      opacity: 0.85,
      dashArray: '5 6',
      interactive: false,
    }).addTo(group);

    L.circle([11.682, 79.852], {
      radius: 3000,
      color: showCongestionRings ? '#E5A441' : '#39B9C6',
      weight: 2,
      dashArray: '6 5',
      fillColor: showCongestionRings ? '#E5A441' : '#39B9C6',
      fillOpacity: showCongestionRings ? 0.2 : 0.1,
    })
      .bindTooltip('Cuddalore Outer Anchorage Zone (Simulated)', { direction: 'top' })
      .addTo(group);

    conflictPairs.forEach((cp) => {
      const va = vessels.find((v) => v.id === cp.vessel_a_id);
      const vb = vessels.find((v) => v.id === cp.vessel_b_id);
      if (va && vb) {
        L.polyline(
          [
            [va.latitude, va.longitude],
            [vb.latitude, vb.longitude],
          ],
          {
            color: cp.concern_level === 'HIGH CONCERN' ? '#D95F69' : '#E5A441',
            weight: 2.2,
            dashArray: '3 5',
            opacity: 0.9,
          }
        )
          .bindTooltip(`Advisory CPA: ${cp.cpa_nm} NM (${cp.concern_level})`)
          .addTo(group);
      }
    });

    berths.forEach((b) => {
      const color =
        b.operational_status === 'Available'
          ? '#269B72'
          : b.operational_status === 'Reserved'
          ? '#E5A441'
          : b.operational_status === 'Maintenance'
          ? '#718397'
          : '#D95F69';

      L.circleMarker([b.latitude, b.longitude], {
        radius: 8,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.96,
      })
        .bindTooltip(
          `<b>${b.berth_code}</b><br/>Physical: ${b.physical_status}<br/>Operational: ${b.operational_status}`,
          { direction: 'top' }
        )
        .addTo(group);
    });

    vessels.forEach((v) => {
      const isSelected = v.id === selectedVesselId;
      const color =
        v.operational_status === 'Berthed'
          ? '#269B72'
          : v.operational_status === 'Anchored' || v.operational_status === 'Waiting'
          ? '#E5A441'
          : '#078F91';

      if (v.movement_history && v.movement_history.length > 1) {
        const coords = v.movement_history.map((p) => [p.latitude, p.longitude] as [number, number]);
        coords.push([v.latitude, v.longitude]);
        L.polyline(coords, {
          color,
          weight: isSelected ? 3.2 : 2.1,
          opacity: isSelected ? 0.98 : 0.78,
          dashArray: '4 4',
        }).addTo(group);
      }

      if (isSelected || v.operational_status === 'Approaching') {
        L.circleMarker([v.latitude, v.longitude], {
          radius: isSelected ? 15 : 11,
          color: isSelected ? '#183247' : '#39B9C6',
          weight: 1.8,
          fillColor: color,
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(group);
      }

      const marker = L.circleMarker([v.latitude, v.longitude], {
        radius: isSelected ? 8.5 : 6.5,
        color: '#FFFFFF',
        weight: isSelected ? 2.4 : 1.6,
        fillColor: color,
        fillOpacity: 0.98,
      }).addTo(group);

      const etaText = v.eta ? new Date(v.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Berthed';
      marker.bindTooltip(
        `<div style="font-size:11px">
          <b>${v.name}</b> (${v.data_source})<br/>
          Status: ${v.operational_status} | ${v.speed_knots.toFixed(1)} kn<br/>
          ETA: ${etaText} | Dist: ${v.distance_to_port_nm} NM<br/>
          IMO: ${v.imo}
        </div>`,
        { direction: 'top' }
      );
      if (onSelectVessel) {
        marker.on('click', () => onSelectVessel(v.id));
      }
    });
  }, [vessels, berths, selectedVesselId, onSelectVessel, showCongestionRings, conflictPairs]);

  const focusPort = () => {
    mapRef.current?.setView([11.716, 79.79], 13, { animate: true });
  };

  const fitFleet = () => {
    const map = mapRef.current;
    if (!map || vessels.length === 0) return;
    const bounds = L.latLngBounds(vessels.map((v) => [v.latitude, v.longitude] as [number, number]));
    bounds.extend([11.7165, 79.7795]);
    map.fitBounds(bounds.pad(0.18), { animate: true });
  };

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#DCE5EC] bg-[#E8EEF3]`}
      style={{ minHeight: '220px' }}
    >
      <div
        ref={containerRef}
        className="w-full h-full z-0"
        style={{ width: '100%', height: '100%', minHeight: '220px', background: '#E8EEF3' }}
      />

      {/* Top-right Map Style & View Controls (Arctic White) */}
      <div className="absolute top-2.5 right-2.5 z-[400] max-w-[calc(100%-56px)] flex flex-wrap justify-end items-center gap-1.5">
        <div className="flex rounded-lg overflow-hidden border border-[#DCE5EC] bg-[#FFFFFF]/95 shadow-softCard">
          {(Object.keys(TILE_LAYERS) as MapStyle[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setMapStyle(st)}
              className={`px-2.5 py-1 text-[10px] font-semibold transition ${
                mapStyle === st
                  ? 'bg-[#078F91] text-[#FFFFFF]'
                  : 'text-[#183247] hover:bg-[#F4F7FA]'
              }`}
            >
              {TILE_LAYERS[st].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={focusPort}
          className="px-2.5 py-1 rounded-lg bg-[#FFFFFF]/95 border border-[#DCE5EC] text-[10px] font-semibold text-[#183247] hover:border-[#078F91] shadow-softCard"
        >
          Port Harbor
        </button>
        <button
          type="button"
          onClick={fitFleet}
          className="px-2.5 py-1 rounded-lg bg-[#FFFFFF]/95 border border-[#DCE5EC] text-[10px] font-semibold text-[#078F91] hover:border-[#078F91] shadow-softCard"
        >
          Fit Fleet
        </button>
      </div>

      <div className="absolute bottom-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-lg bg-[#FFFFFF]/95 border border-[#DCE5EC] text-[10px] text-[#183247] font-medium flex items-center gap-3 shadow-softCard">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#078F91]" /> Approaching</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#E5A441]" /> Anchored/Waiting</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#269B72]" /> Berthed/Available</span>
      </div>
    </div>
  );
};
