import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, isStaticDemoMode } from '../services/api';
import {
  AlertItem,
  Berth,
  BerthPredictionItem,
  MarineWeather,
  OverviewData,
  RestrictionItem,
  Vessel,
} from '../types';
import { useAuth } from './AuthContext';

interface PortDataContextValue {
  vessels: Vessel[];
  aisFeedStatus: { aisstream_configured: boolean; mode: string; note: string } | null;
  berths: Berth[];
  prototypeNotice: string;
  predictions: BerthPredictionItem[];
  modelEval: any;
  weather: MarineWeather | null;
  alerts: AlertItem[];
  unackAlertCount: number;
  restrictions: RestrictionItem[];
  overview: OverviewData | null;
  selectedVesselId: number | null;
  setSelectedVesselId: (id: number | null) => void;
  demoMode: boolean;
  setDemoMode: (val: boolean) => void;
  loading: boolean;
  refreshAll: () => Promise<void>;
  stepAIS: () => Promise<void>;
}

const PortDataContext = createContext<PortDataContextValue | null>(null);

export const PortDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [aisFeedStatus, setAisFeedStatus] = useState<any>(null);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [prototypeNotice, setPrototypeNotice] = useState('');
  const [predictions, setPredictions] = useState<BerthPredictionItem[]>([]);
  const [modelEval, setModelEval] = useState<any>(null);
  const [weather, setWeather] = useState<MarineWeather | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [unackAlertCount, setUnackAlertCount] = useState(0);
  const [restrictions, setRestrictions] = useState<RestrictionItem[]>([]);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [selectedVesselId, setSelectedVesselId] = useState<number | null>(null);
  const [demoMode, setDemoMode] = useState(true);
  const [loading, setLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [vRes, bRes, pRes, wRes, aRes, rRes, oRes] = await Promise.all([
        api.listVessels(),
        api.listBerths(),
        api.getPredictions(),
        api.getWeather(false),
        api.listAlerts(),
        api.listRestrictions(),
        api.getOverview(),
      ]);
      setVessels(vRes.items);
      setAisFeedStatus(vRes.feed_status);
      setBerths(bRes.items);
      setPrototypeNotice(bRes.prototype_notice);
      setPredictions(pRes.items || []);
      setModelEval(pRes.model_evaluation || null);
      setWeather(wRes);
      setAlerts(aRes.items || []);
      setUnackAlertCount(aRes.unacknowledged || 0);
      setRestrictions(rRes.items || []);
      setOverview(oRes);
      setSelectedVesselId((prev) => prev ?? (vRes.items[1]?.id || vRes.items[0]?.id || null));
    } catch (err) {
      console.error('Failed to sync PORT PULSE data:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const stepAIS = useCallback(async () => {
    try {
      const res = await api.stepAIS();
      if (res.items) setVessels(res.items);
    } catch {
      // ignore background step error
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshAll();
  }, [user, refreshAll]);

  // WebSocket AIS real-time/simulated telemetry stream
  useEffect(() => {
    if (!user || !demoMode || isStaticDemoMode()) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/ais`;
    let ws: WebSocket | null = null;
    let cancelled = false;

    // Delay slightly so React StrictMode double-mount does not abort an in-flight handshake
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => {
          if (cancelled && ws) {
            ws.close();
          }
        };
        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'ais_update' && Array.isArray(msg.vessels)) {
              setVessels((prev) =>
                prev.map((v) => {
                  const match = msg.vessels.find((u: any) => u.id === v.id);
                  return match
                    ? {
                        ...v,
                        latitude: match.latitude,
                        longitude: match.longitude,
                        speed_knots: match.speed_knots,
                        heading_deg: match.heading_deg,
                        operational_status: match.operational_status,
                        data_source: match.data_source,
                      }
                    : v;
                })
              );
            }
          } catch {
            // ignore malformed packet
          }
        };
        ws.onerror = () => {
          // ignore transient socket errors when toggling demo stream
        };
      } catch {
        // fallback silently if ws not active
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [user, demoMode]);

  return (
    <PortDataContext.Provider
      value={{
        vessels,
        aisFeedStatus,
        berths,
        prototypeNotice,
        predictions,
        modelEval,
        weather,
        alerts,
        unackAlertCount,
        restrictions,
        overview,
        selectedVesselId,
        setSelectedVesselId,
        demoMode,
        setDemoMode,
        loading,
        refreshAll,
        stepAIS,
      }}
    >
      {children}
    </PortDataContext.Provider>
  );
};

export function usePortData() {
  const ctx = useContext(PortDataContext);
  if (!ctx) throw new Error('usePortData must be used inside PortDataProvider');
  return ctx;
}
