import React, { useEffect, useState } from 'react';
import { AlertTriangle, Compass, Globe, Leaf, ShieldAlert, Sparkles } from 'lucide-react';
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
import { api } from '../services/api';
import { usePortData } from '../context/PortDataContext';
import { AnimatedCounter, DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';
import { MaritimeMap } from '../components/maps/MaritimeMap';

export const TrafficConflictAwarenessPage: React.FC = () => {
  const { vessels, berths } = usePortData();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadConflicts = async () => {
    setLoading(true);
    try {
      const res = await api.getConflicts();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConflicts();
  }, [vessels.length]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Maritime Traffic Conflict Awareness"
        subtitle="Projected trajectory intersections, CPA & TCPA calculations for valid non-stale AIS tracks"
        source="SIMULATED"
        actions={
          <button
            onClick={loadConflicts}
            className="px-3.5 py-2 rounded-xl bg-[#E8EEF3] border border-[#078F91]/35 text-xs font-semibold text-[#078F91]"
          >
            Recompute CPA / TCPA
          </button>
        }
      />

      {/* Mandatory COLREGs / VTS Advisory Warning */}
      <div className="p-4 rounded-xl bg-[#D95F69]/12 border border-[#D95F69]/40 text-xs text-[#183247] flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 text-[#D95F69] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#D95F69]">ADVISORY AWARENESS PROTOTYPE — NOT CERTIFIED COLLISION AVOIDANCE: </strong>
          {data?.advisory_warning ||
            'COLREGs and authorized VTS personnel remain authoritative. PORT PULSE never automatically changes routes or issues navigational instructions. CPA/TCPA are calculated only when sufficient valid AIS data is available.'}
        </div>
      </div>

      {/* Concern Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {[
          ['High Concern Pairs', data?.summary?.high_concern ?? 0, '#D95F69'],
          ['Moderate Concern Pairs', data?.summary?.moderate_concern ?? 0, '#E5A441'],
          ['Low Concern Pairs', data?.summary?.low_concern ?? 0, '#269B72'],
          ['Skipped (Stale/Invalid AIS)', data?.skipped_vessels?.length ?? 0, '#718397'],
        ].map(([label, val, color]) => (
          <div key={String(label)} className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-[#718397]">{label}</div>
            <div className="text-2xl font-extrabold font-mono mt-1" style={{ color: String(color) }}>
              {val}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#183247]">Traffic Density & Projected Trajectories</h3>
            <DataBadge source="SIMULATED" />
          </div>
          <MaritimeMap vessels={vessels} berths={berths} heightClass="h-[340px]" />
        </div>

        <div className="xl:col-span-6 glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#183247]">Pairwise CPA / TCPA Assessment</h3>
            <span className="text-[11px] text-[#718397]">{loading ? 'Computing...' : `${data?.conflicts?.length || 0} pairs`}</span>
          </div>
          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {(data?.conflicts || []).map((c: any) => (
              <div key={c.pair_id} className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#183247]">
                    {c.vessel_a.name} ↔ {c.vessel_b.name}
                  </span>
                  <StatusPill status={c.concern_level} />
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-[#718397]">
                  <div>Dist: <strong className="text-[#183247]">{c.current_distance_nm} NM</strong></div>
                  <div>CPA: <strong className="text-[#078F91]">{c.cpa_nm} NM</strong></div>
                  <div>TCPA: <strong className="text-[#E5A441]">{c.tcpa_minutes} min</strong></div>
                </div>
                <div className="text-[10px] text-[#718397]">AIS Freshness: {c.ais_freshness}</div>
              </div>
            ))}

            {data?.skipped_vessels?.length > 0 && (
              <div className="p-3 rounded-xl bg-[#E5A441]/10 border border-[#E5A441]/30 text-xs">
                <div className="font-semibold text-[#E5A441] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Excluded from CPA/TCPA due to Stale/Insufficient AIS:
                </div>
                {data.skipped_vessels.map((s: any) => (
                  <div key={s.vessel_id} className="text-[11px] text-[#183247] mt-1">
                    {s.vessel_name} — {s.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const EnvironmentalAnalyticsPage: React.FC = () => {
  const { overview } = usePortData();
  const [jitHistory, setJitHistory] = useState<any[]>([]);

  useEffect(() => {
    api.getJITHistory().then((res) => setJitHistory(res.items || [])).catch(() => {});
  }, []);

  const k = overview?.kpis;
  const trend = overview?.daily_trend || [];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Environmental Impact & Decarbonization Analytics"
        subtitle="Estimated fuel savings, CO2 reduction & UN Sustainable Development Goals (SDG 9, 13, 14) alignment"
        source="ESTIMATE"
      />

      <div className="p-3 rounded-xl bg-[#269B72]/10 border border-[#269B72]/30 text-xs text-[#183247]">
        <strong>Estimation Disclosure:</strong> All fuel consumption and CO2 values shown below are engineering{' '}
        <strong>estimates</strong> derived from cubic speed approximations and anchorage auxiliary loads unless
        replaced by measured onboard bunker flowmeter telemetry.
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ['Est. Fuel Consumed', k?.estimated_fuel_consumed_tonnes ?? 0, ' t', '#078F91'],
          ['Est. Fuel Saved (JIT)', k?.predicted_fuel_savings_tonnes ?? 0, ' t', '#269B72'],
          ['Est. CO2 Emissions', k?.estimated_co2_emitted_tonnes ?? 0, ' t', '#E5A441'],
          ['Est. CO2 Avoided', k?.estimated_co2_reduction_tonnes ?? 0, ' t', '#269B72'],
          ['Anchorage Wait Reduced', k?.anchorage_wait_reduced_hours ?? 0, ' hrs', '#078F91'],
        ].map(([label, val, suf, color]: any) => (
          <div key={label} className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#718397]">{label}</span>
              <DataBadge source="ESTIMATE" />
            </div>
            <div className="text-2xl font-extrabold mt-2" style={{ color }}>
              <AnimatedCounter value={val} decimals={1} suffix={suf} />
            </div>
          </div>
        ))}
      </div>

      {/* SDG Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          [
            'SDG 9 — Industry, Innovation & Infrastructure',
            'AI berth prediction + port digital twin modernize coastal terminal scheduling without costly physical dredging.',
            Compass,
            '#078F91',
          ],
          [
            'SDG 13 — Climate Action',
            'Just-In-Time arrival eliminates unnecessary high-speed steaming followed by idle auxiliary fuel burn at anchorage.',
            Leaf,
            '#269B72',
          ],
          [
            'SDG 14 — Life Below Water',
            'Reduced vessel speeds & lower anchorage density decrease underwater radiated noise, anchor-scour, and coastal emissions.',
            Globe,
            '#078F91',
          ],
        ].map(([title, desc, Icon, color]: any) => (
          <div key={title} className="glass-panel rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold" style={{ color }}>
              <Icon className="w-4 h-4" /> {title}
            </div>
            <p className="text-xs text-[#718397] leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      {/* Voyage-wise & Monthly Comparison Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#183247]">Voyage-Wise Fuel Comparison (Traditional vs JIT)</h3>
            <DataBadge source="ESTIMATE" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={jitHistory.slice(0, 6)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
                <XAxis dataKey="vessel_name" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }} />
                <Bar dataKey="traditional_fuel_tonnes" name="Traditional Fuel (t)" fill="#E5A441" radius={[4, 4, 0, 0]} />
                <Bar dataKey="optimized_fuel_tonnes" name="JIT Fuel (t)" fill="#269B72" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#183247]">Historical CO2 Trend (Estimated)</h3>
            <DataBadge source="HISTORICAL" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
                <XAxis dataKey="date" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }} />
                <Area type="monotone" dataKey="co2_tonnes" name="Est. CO2 (t)" stroke="#269B72" fill="#269B7230" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
