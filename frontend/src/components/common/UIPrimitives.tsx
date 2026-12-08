import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export const PortPulseLogo: React.FC<{ collapsed?: boolean }> = ({ collapsed = false }) => (
  <div className="flex items-center gap-3 select-none">
    <div className="relative w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] flex items-center justify-center shadow-softCard shrink-0">
      <svg viewBox="0 0 36 36" className="w-6 h-6" fill="none">
        <circle cx="18" cy="18" r="14" stroke="#39B9C6" strokeWidth="1.5" strokeDasharray="3 2.5" opacity="0.7" />
        <path
          d="M6 21 L12 21 L15 13 L19 24 L22 17 L25 21 L30 21"
          stroke="#078F91"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="15" cy="13" r="2" fill="#183247" />
      </svg>
      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#269B72] border-2 border-white" />
    </div>
    {!collapsed && (
      <div className="leading-tight">
        <div className="text-[15px] font-bold font-display tracking-wider text-[#183247] flex items-center gap-1.5">
          PORT PULSE <span className="text-[#078F91]">AI</span>
        </div>
        <div className="text-[10px] tracking-wide text-[#718397] font-medium">
          See the Port. Predict the Arrival. Optimize the Voyage.
        </div>
      </div>
    )}
  </div>
);

export const AnimatedCounter: React.FC<{
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}> = ({ value, decimals = 0, suffix = '', prefix = '' }) => {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }
    const duration = 550;
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + diff * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className="font-mono tabular-nums text-[#183247]">
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
};

export const DataBadge: React.FC<{ source?: string; label?: string }> = ({ source = 'SIMULATED', label }) => {
  const upper = (source || 'SIMULATED').toUpperCase();
  const styles: Record<string, string> = {
    LIVE: 'bg-[#269B72]/10 text-[#269B72] border-[#269B72]/35',
    HISTORICAL: 'bg-[#E8EEF3] text-[#183247] border-[#DCE5EC]',
    MANUAL: 'bg-[#E5A441]/15 text-[#9C650D] border-[#E5A441]/45',
    SIMULATED: 'bg-[#078F91]/10 text-[#078F91] border-[#078F91]/35',
    ESTIMATE: 'bg-[#F4F7FA] text-[#718397] border-[#DCE5EC]',
  };
  const cls = styles[upper] || styles.SIMULATED;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase border font-mono ${cls}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          upper === 'LIVE' ? 'bg-[#269B72] animate-pulse' : 'bg-current'
        }`}
      />
      {label || upper}
    </span>
  );
};

export const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();
  let cls = 'bg-[#E8EEF3] text-[#183247] border-[#DCE5EC]';

  if (['maintenance'].some((k) => s.includes(k))) {
    cls = 'bg-[#E8EEF3] text-[#718397] border-[#DCE5EC]';
  } else if (['available', 'low', 'low concern', 'berthed', 'active', 'clear', 'empty'].some((k) => s.includes(k))) {
    cls = 'bg-[#269B72]/12 text-[#269B72] border-[#269B72]/35';
  } else if (['reserved', 'moderate', 'approaching', 'waiting', 'anchored', 'delayed', 'sailing'].some((k) => s.includes(k))) {
    cls = 'bg-[#E5A441]/15 text-[#9C650D] border-[#E5A441]/45';
  } else if (['occupied', 'high', 'critical', 'unavailable'].some((k) => s.includes(k))) {
    cls = 'bg-[#D95F69]/12 text-[#D95F69] border-[#D95F69]/35';
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {status}
    </span>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle: string;
  source?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, source, actions }) => (
  <motion.div
    initial={{ opacity: 0, y: -4 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5"
  >
    <div>
      <div className="flex items-center gap-2.5 flex-wrap">
        <h1 className="text-xl md:text-2xl font-bold font-display text-[#183247] tracking-tight">{title}</h1>
        {source && <DataBadge source={source} />}
      </div>
      <p className="text-sm text-[#718397] mt-0.5">{subtitle}</p>
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
  </motion.div>
);

export const LoadingPulse: React.FC<{ text?: string }> = ({ text = 'Synchronizing PORT PULSE AI telemetry...' }) => (
  <div className="flex flex-col items-center justify-center py-16 gap-3">
    <div className="w-10 h-10 rounded-full border-2 border-[#DCE5EC] border-t-[#078F91] animate-spin" />
    <p className="text-sm text-[#718397] tracking-wide">{text}</p>
  </div>
);
