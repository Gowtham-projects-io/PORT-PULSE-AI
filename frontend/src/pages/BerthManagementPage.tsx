import React, { useState } from 'react';
import { AlertTriangle, Anchor, Clock, Plus, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';

export const BerthManagementPage: React.FC = () => {
  const { berths, vessels, prototypeNotice, refreshAll } = usePortData();
  const { canEditBerths } = useAuth();

  const [selectedBerthId, setSelectedBerthId] = useState<number | null>(null);
  const [assignVesselId, setAssignVesselId] = useState<string>('');
  const [cargoType, setCargoType] = useState('Containerized Cargo');
  const [cargoHours, setCargoHours] = useState(18);
  const [delayHours, setDelayHours] = useState(2);
  const [delayReason, setDelayReason] = useState('Crane hydraulic check');
  const [newBerthCode, setNewBerthCode] = useState('');
  const [newBerthName, setNewBerthName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const targetBerth = berths.find((b) => b.id === selectedBerthId) || berths[0] || null;

  const summary = {
    total: berths.length,
    occupied: berths.filter((b) => b.physical_status === 'Occupied').length,
    available: berths.filter((b) => b.operational_status === 'Available').length,
    maintenance: berths.filter((b) => b.operational_status === 'Maintenance').length,
  };

  const handleStatusChange = async (berthId: number, operational_status: string) => {
    setError('');
    setMessage('');
    try {
      await api.updateBerth(berthId, { operational_status });
      await refreshAll();
      setMessage(`Updated berth status to ${operational_status}. Predictions recalculated.`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetBerth || !assignVesselId) return;
    setError('');
    setMessage('');
    try {
      const now = new Date();
      const arr = new Date(now.getTime() + 60 * 60 * 1000);
      const dep = new Date(arr.getTime() + cargoHours * 3600 * 1000);
      await api.assignBerth(targetBerth.id, {
        vessel_id: Number(assignVesselId),
        arrival_time: arr.toISOString(),
        expected_departure: dep.toISOString(),
        cargo_type: cargoType,
        cargo_handling_hours: cargoHours,
      });
      await refreshAll();
      setMessage(`Assigned vessel to ${targetBerth.berth_code} and updated 72h schedule.`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleLogDelay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetBerth) return;
    setError('');
    setMessage('');
    try {
      await api.logBerthDelay(targetBerth.id, {
        extra_delay_hours: delayHours,
        reason: delayReason,
      });
      await refreshAll();
      setMessage(`Logged +${delayHours}h cargo delay on ${targetBerth.berth_code}. Alert generated.`);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleAddBerth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBerthCode || !newBerthName) return;
    setError('');
    setMessage('');
    try {
      await api.createBerth({
        port_code: 'INCUD',
        port_name: 'Cuddalore Port (Demo)',
        berth_code: newBerthCode.toUpperCase(),
        name: newBerthName,
        is_prototype_assumption: true,
      });
      setNewBerthCode('');
      setNewBerthName('');
      await refreshAll();
      setMessage('Added configurable berth slot.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  // 72-hour Gantt window computation
  const nowMs = Date.now();
  const windowMs = 72 * 3600 * 1000;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Berth Management System"
        subtitle="72-hour horizontal berth timeline, physical vs operational status separation & operator scheduling"
        source="SIMULATED"
      />

      {/* Prototype Assumption Notice */}
      <div className="p-3.5 rounded-xl bg-[#E5A441]/10 border border-[#E5A441]/35 text-xs text-[#183247] flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-[#E5A441] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#E5A441]">Prototype Port Assumption: </strong>
          {prototypeNotice ||
            'Cuddalore Port is configured with 2 demonstration berth slots as an initial prototype assumption, not confirmation of current operational berth availability.'}{' '}
          An empty berth is never automatically treated as operationally available if maintenance or restrictions exist.
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-[#269B72]/15 border border-[#269B72]/40 text-xs text-[#269B72]">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#D95F69]/15 border border-[#D95F69]/40 text-xs text-[#D95F69]">
          {error}
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          ['Total Berths', summary.total, '#078F91'],
          ['Occupied (Physical)', summary.occupied, '#078F91'],
          ['Operationally Available', summary.available, '#269B72'],
          ['Maintenance / Unavail.', summary.maintenance, '#D95F69'],
        ].map(([label, val, color]) => (
          <div key={String(label)} className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-[#718397]">{label}</div>
            <div className="text-2xl font-extrabold font-mono mt-1" style={{ color: String(color) }}>
              {val}
            </div>
          </div>
        ))}
      </div>

      {/* 72-Hour Horizontal Berth Scheduling Timeline */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#183247]">72-Hour Horizontal Berth Scheduling Timeline</h2>
            <p className="text-xs text-[#718397]">From NOW (+0h) to +72h forecast horizon</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#718397]">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#078F91]" /> Active</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#078F91]" /> Scheduled</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#E5A441]" /> Delayed</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="space-y-3 pt-1 min-w-[560px]">
            <div className="grid grid-cols-12 text-[10px] font-mono text-[#718397] pl-28 sm:pl-32">
            <div className="col-span-2">NOW</div>
            <div className="col-span-2">+12h</div>
            <div className="col-span-2">+24h</div>
            <div className="col-span-2">+36h</div>
            <div className="col-span-2">+48h</div>
            <div className="col-span-2 text-right">+72h</div>
          </div>
          {berths.map((b) => (
            <div key={b.id} className="flex items-center gap-3">
              <div className="w-28 shrink-0">
                <div className="text-xs font-bold text-[#183247]">{b.berth_code}</div>
                <div className="text-[10px] text-[#718397] truncate">{b.operational_status}</div>
              </div>
              <div className="flex-1 h-11 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 relative overflow-hidden">
                {b.schedule.map((item) => {
                  const start = new Date(item.arrival_time).getTime();
                  const end = new Date(item.expected_departure).getTime();
                  const leftPct = Math.max(0, Math.min(100, ((start - nowMs) / windowMs) * 100));
                  const rightPct = Math.max(0, Math.min(100, ((end - nowMs) / windowMs) * 100));
                  const widthPct = Math.max(4, rightPct - leftPct);
                  if (rightPct <= 0) return null;

                  const bg =
                    item.status === 'Delayed'
                      ? 'bg-[#E5A441]/80 border-[#E5A441]'
                      : item.status === 'Active'
                      ? 'bg-[#078F91]/80 border-[#078F91]'
                      : 'bg-[#078F91]/35 border-[#078F91]';

                  return (
                    <div
                      key={item.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute top-1.5 bottom-1.5 rounded-lg border px-2 flex items-center text-[10px] font-semibold text-[#183247] truncate ${bg}`}
                      title={`${item.vessel_name} (${item.status})`}
                    >
                      {item.vessel_name}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          </div>
        </div>
      </div>

      {/* Berth Cards & Operator Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-4">
          {berths.map((b) => (
            <div
              key={b.id}
              onClick={() => setSelectedBerthId(b.id)}
              className={`glass-panel rounded-2xl p-4 cursor-pointer transition ${
                targetBerth?.id === b.id ? 'border-[#078F91]' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Anchor className="w-4 h-4 text-[#078F91]" />
                    <h3 className="text-sm font-bold text-[#183247]">
                      {b.berth_code} — {b.name}
                    </h3>
                    <DataBadge source="SIMULATED" />
                  </div>
                  <p className="text-xs text-[#718397] mt-0.5">
                    {b.terminal} · Max LOA {b.max_length_m}m · Draught {b.max_draught_m}m · {b.cranes_count} Cranes
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-[#718397] uppercase">Physical:</span>
                  <StatusPill status={b.physical_status} />
                  <span className="text-[10px] text-[#718397] uppercase">Operational:</span>
                  <StatusPill status={b.operational_status} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/10">
                  <div className="text-[10px] text-[#718397]">Assigned Vessel</div>
                  <div className="font-semibold text-[#183247] mt-0.5">
                    {b.current_assignment?.vessel_name || 'None Currently Berthed'}
                  </div>
                  {b.current_assignment && (
                    <div className="text-[10px] text-[#718397] mt-0.5">
                      Cargo: {b.current_assignment.cargo_handling_hours}h · Delay +{b.current_assignment.delay_hours}h
                    </div>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/10">
                  <div className="text-[10px] text-[#718397]">Predicted Release Time</div>
                  <div className="font-mono text-[#269B72] font-semibold mt-0.5">
                    {b.latest_prediction
                      ? new Date(b.latest_prediction.predicted_release_time).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Immediate'}
                  </div>
                  <div className="text-[10px] text-[#718397]">
                    Confidence: {b.latest_prediction?.confidence_score ?? 85}%
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/10">
                  <div className="text-[10px] text-[#718397]">Operational Restrictions</div>
                  <div className="text-[#183247] mt-0.5">
                    {b.active_restrictions.length > 0
                      ? b.active_restrictions.map((r) => r.title).join(', ')
                      : 'None Active'}
                  </div>
                </div>
              </div>

              {canEditBerths && (
                <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-[#078F91]/10">
                  <span className="text-[11px] text-[#718397] mr-1">Quick Status:</span>
                  {['Available', 'Maintenance', 'Temporarily Unavailable'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStatusChange(b.id, st);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#E8EEF3] hover:bg-[#E8EEF3] border border-[#078F91]/25 text-[11px] text-[#183247]"
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right Operator Action Forms */}
        <div className="xl:col-span-5 space-y-4">
          {!canEditBerths && (
            <div className="glass-panel rounded-2xl p-4 text-xs text-[#E5A441]">
              Sign in as <strong>Administrator</strong> or <strong>Port Operator</strong> to assign vessels, log
              cargo delays, or configure additional berth slots.
            </div>
          )}

          <form onSubmit={handleAssign} className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#078F91]" /> Assign Vessel to {targetBerth?.berth_code}
            </div>
            <div>
              <label className="block text-[11px] text-[#718397] mb-1">Select Vessel</label>
              <select
                required
                disabled={!canEditBerths}
                value={assignVesselId}
                onChange={(e) => setAssignVesselId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
              >
                <option value="">Choose vessel...</option>
                {vessels.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.operational_status})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#718397] mb-1">Cargo Type</label>
                <input
                  disabled={!canEditBerths}
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#718397] mb-1">Handling Duration (h)</label>
                <input
                  type="number"
                  min={4}
                  max={72}
                  disabled={!canEditBerths}
                  value={cargoHours}
                  onChange={(e) => setCargoHours(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canEditBerths}
              className="w-full py-2 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs disabled:opacity-40"
            >
              Confirm Berth Assignment
            </button>
          </form>

          <form onSubmit={handleLogDelay} className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#E5A441]" /> Log Cargo Delay ({targetBerth?.berth_code})
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#718397] mb-1">Extra Hours</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  disabled={!canEditBerths}
                  value={delayHours}
                  onChange={(e) => setDelayHours(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-[#718397] mb-1">Delay Reason</label>
                <input
                  disabled={!canEditBerths}
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canEditBerths}
              className="w-full py-2 rounded-xl bg-[#E5A441]/20 border border-[#E5A441]/50 text-[#E5A441] font-bold text-xs disabled:opacity-40"
            >
              Log Delay & Recalculate AI Prediction
            </button>
          </form>

          <form onSubmit={handleAddBerth} className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#269B72]" /> Configure Additional Berth Slot
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                disabled={!canEditBerths}
                value={newBerthCode}
                onChange={(e) => setNewBerthCode(e.target.value)}
                placeholder="CUD-B3"
                className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
              />
              <input
                disabled={!canEditBerths}
                value={newBerthName}
                onChange={(e) => setNewBerthName(e.target.value)}
                placeholder="Berth B3 — Coastal Bulk"
                className="col-span-2 px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
              />
            </div>
            <button
              type="submit"
              disabled={!canEditBerths}
              className="w-full py-2 rounded-xl bg-[#E8EEF3] border border-[#269B72]/40 text-[#269B72] font-semibold text-xs disabled:opacity-40"
            >
              Add Berth to Port Configuration
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
