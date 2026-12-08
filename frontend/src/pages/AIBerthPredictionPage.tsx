import React, { useState } from 'react';
import { Info, RefreshCw, Sparkles } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';

export const AIBerthPredictionPage: React.FC = () => {
  const { predictions, modelEval, refreshAll } = usePortData();
  const [simWave, setSimWave] = useState(1.3);
  const [simWind, setSimWind] = useState(14);
  const [simDelay, setSimDelay] = useState(0);
  const [running, setRunning] = useState(false);

  const handleRunScenarioPrediction = async () => {
    setRunning(true);
    try {
      await api.runPredictions({
        wave_height_m: simWave,
        wind_speed_knots: simWind,
        extra_delay_hours: simDelay,
      });
      await refreshAll();
    } finally {
      setRunning(false);
    }
  };

  const featureChart = modelEval?.feature_importances
    ? Object.entries(modelEval.feature_importances).map(([k, v]) => ({
        feature: k.replace(/_/g, ' '),
        importance: Number(((v as number) * 100).toFixed(1)),
      }))
    : [];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="AI Berth Availability Prediction (48–72h)"
        subtitle="XGBoost turnaround prediction engine with probabilistic availability windows & explainable factor breakdown"
        source="SIMULATED"
      />

      {/* Synthetic Model Honesty Notice */}
      <div className="p-3.5 rounded-xl bg-[#078F91]/12 border border-[#078F91]/35 text-xs text-[#183247] flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#078F91] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#078F91]">Synthetic Training Disclosure: </strong>
          {modelEval?.disclaimer ||
            'Model trained on synthetic demonstration port turnaround data. Accuracy metrics reflect synthetic validation splits only and do NOT represent verified live port performance.'}
          {modelEval && (
            <span className="ml-2 font-mono text-[#269B72]">
              [Synthetic Validation: MAE {modelEval.mae_hours}h · RMSE {modelEval.rmse_hours}h · R² {modelEval.r2_score}]
            </span>
          )}
        </div>
      </div>

      {/* What-If Predictor Controls */}
      <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs text-[#718397] mb-1">
            Simulated Wave Height: <strong className="text-[#078F91]">{simWave.toFixed(1)} m</strong>
          </label>
          <input
            type="range"
            min={0.5}
            max={4.0}
            step={0.1}
            value={simWave}
            onChange={(e) => setSimWave(Number(e.target.value))}
            className="w-full accent-[#078F91]"
          />
        </div>
        <div>
          <label className="block text-xs text-[#718397] mb-1">
            Simulated Wind Speed: <strong className="text-[#078F91]">{simWind} kn</strong>
          </label>
          <input
            type="range"
            min={5}
            max={38}
            step={1}
            value={simWind}
            onChange={(e) => setSimWind(Number(e.target.value))}
            className="w-full accent-[#078F91]"
          />
        </div>
        <div>
          <label className="block text-xs text-[#718397] mb-1">
            Extra Operational Delay: <strong className="text-[#E5A441]">+{simDelay} hrs</strong>
          </label>
          <input
            type="range"
            min={0}
            max={18}
            step={1}
            value={simDelay}
            onChange={(e) => setSimDelay(Number(e.target.value))}
            className="w-full accent-[#E5A441]"
          />
        </div>
        <button
          onClick={handleRunScenarioPrediction}
          disabled={running}
          className="py-2.5 px-4 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs flex items-center justify-center gap-2 shadow-softCard"
        >
          <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
          Re-Run 48–72h AI Prediction
        </button>
      </div>

      {/* Berth Prediction Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {predictions.map((p) => {
          const release = new Date(p.predicted_release_time);
          const wStart = new Date(p.window_start);
          const wEnd = new Date(p.window_end);
          return (
            <div key={p.berth_code} className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#078F91]" />
                    <h3 className="text-base font-bold text-[#183247]">{p.berth_code}</h3>
                    <DataBadge source="SIMULATED" label="SYNTHETIC ML" />
                  </div>
                  <p className="text-xs text-[#718397]">{p.berth_name}</p>
                </div>
                <StatusPill status={p.operational_status || 'Occupied'} />
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20">
                  <div className="text-[10px] text-[#718397]">Expected Release</div>
                  <div className="text-sm font-bold font-mono text-[#078F91] mt-1">
                    {release.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[10px] text-[#718397]">{release.toLocaleDateString()}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#269B72]/20">
                  <div className="text-[10px] text-[#718397]">Availability Window</div>
                  <div className="text-sm font-bold font-mono text-[#269B72] mt-1">
                    {wStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                    {wEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[10px] text-[#718397]">±{p.uncertainty_hours}h uncertainty band</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20">
                  <div className="text-[10px] text-[#718397]">Confidence Score</div>
                  <div className="text-xl font-extrabold font-mono text-[#183247] mt-0.5">
                    {p.confidence_score}%
                  </div>
                  <div className="text-[10px] text-[#E5A441]">Est. delay: +{p.estimated_delay_hours}h</div>
                </div>
              </div>

              {/* Contributing Factors */}
              <div>
                <div className="text-xs font-semibold text-[#183247] mb-2">
                  Contributing Factors & Freshness ({p.data_freshness})
                </div>
                <div className="space-y-2">
                  {p.contributing_factors.map((f) => (
                    <div key={f.factor} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#183247]">{f.factor}</span>
                        <span className="font-mono text-[#078F91]">
                          +{f.impact_hours}h ({f.weight_pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F4F7FA] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#078F91] to-[#269B72]"
                          style={{ width: `${Math.min(100, f.weight_pct * 2)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[#718397]">{f.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* XGBoost Feature Importance Chart */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#183247]">XGBoost Feature Importance (Synthetic Training Set)</h3>
            <p className="text-xs text-[#718397]">Relative contribution of port turnaround features</p>
          </div>
          <DataBadge source="SIMULATED" label="SYNTHETIC MODEL" />
        </div>
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={featureChart} layout="vertical" margin={{ left: 10, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
              <XAxis type="number" stroke="#718397" fontSize={10} unit="%" />
              <YAxis type="category" dataKey="feature" stroke="#718397" fontSize={10} width={115} />
              <Tooltip
                contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }}
              />
              <Bar dataKey="importance" name="Importance %" fill="#078F91" radius={[0, 5, 5, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
