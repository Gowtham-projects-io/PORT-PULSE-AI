import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Bell, CheckCircle2, Download, FileText, Radio, Save, Settings as SettingsIcon, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { usePortData } from '../context/PortDataContext';
import { api } from '../services/api';
import { DataBadge, SectionHeader, StatusPill } from '../components/common/UIPrimitives';

export const ReportsAndAlertsPage: React.FC = () => {
  const { alerts, overview, refreshAll } = usePortData();
  const [sevFilter, setSevFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [vesselFilter, setVesselFilter] = useState('');
  const [berthFilter, setBerthFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [daysFilter, setDaysFilter] = useState(14);
  const [portFilter, setPortFilter] = useState('ALL');
  const [historical, setHistorical] = useState<any>(null);

  useEffect(() => {
    api.getHistorical(daysFilter, portFilter).then(setHistorical).catch(() => {});
  }, [daysFilter, portFilter]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (sevFilter !== 'All' && a.severity !== sevFilter) return false;
      if (catFilter !== 'All' && a.category !== catFilter) return false;
      if (vesselFilter && !(a.affected_vessel || '').toLowerCase().includes(vesselFilter.toLowerCase())) {
        return false;
      }
      if (berthFilter && !(a.affected_berth || '').toLowerCase().includes(berthFilter.toLowerCase())) {
        return false;
      }
      if (dateFilter && !a.created_at.startsWith(dateFilter)) return false;
      return true;
    });
  }, [alerts, sevFilter, catFilter, vesselFilter, berthFilter, dateFilter]);

  const handleAck = async (id: number) => {
    await api.ackAlert(id);
    await refreshAll();
  };

  const handleDownloadCSV = async () => {
    try {
      const blob = await api.downloadCsvReport(portFilter);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'port_pulse_report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export error:', err);
    }
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('PORT PULSE — Maritime Operations & ESG Report', 14, 20);
    doc.setFontSize(10);
    doc.text('Tagline: Right Speed. Right Time. Right Berth.', 14, 27);
    doc.text(`Generated: ${new Date().toLocaleString()} | Scope: ${portFilter} (${daysFilter} days)`, 14, 33);
    doc.text('Note: Demonstration historical & estimated metrics.', 14, 39);

    const s = historical?.summary || {};
    doc.setFontSize(12);
    doc.text('Operational Summary', 14, 52);
    doc.setFontSize(10);
    doc.text(`Avg Anchorage Waiting Time: ${s.avg_waiting_hours ?? 0} hours`, 16, 60);
    doc.text(`Avg Berth Turnaround Time: ${s.avg_turnaround_hours ?? 0} hours`, 16, 67);
    doc.text(`Estimated Fuel Used (Historical): ${s.total_fuel_tonnes ?? 0} tonnes`, 16, 74);
    doc.text(`Estimated CO2 (Historical): ${s.total_co2_tonnes ?? 0} tonnes`, 16, 81);
    doc.text(
      `JIT Predicted Fuel Savings: ${overview?.kpis.predicted_fuel_savings_tonnes ?? 0} t | CO2 Avoided: ${
        overview?.kpis.estimated_co2_reduction_tonnes ?? 0
      } t`,
      16,
      88
    );

    doc.setFontSize(12);
    doc.text('Recent Operational Alerts', 14, 102);
    doc.setFontSize(9);
    filteredAlerts.slice(0, 10).forEach((a, idx) => {
      doc.text(
        `${idx + 1}. [${a.severity}] ${a.category} - ${a.reason.slice(0, 82)}`,
        16,
        110 + idx * 7
      );
    });
    doc.save('port_pulse_maritime_report.pdf');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Intelligent Alert Centre & Historical Reports"
        subtitle="Filterable maritime alerts across all 7 operational conditions plus downloadable CSV & PDF reports"
        source="HISTORICAL"
        actions={
          <>
            <button
              onClick={handleDownloadCSV}
              className="px-3.5 py-2 rounded-xl bg-[#E8EEF3] border border-[#078F91]/35 text-xs font-semibold text-[#078F91] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={handleDownloadPDF}
              className="px-3.5 py-2 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> Download PDF Report
            </button>
          </>
        }
      />

      {/* Alert Filters */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#E5A441]" /> Intelligent Alert Centre ({filteredAlerts.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={sevFilter}
            onChange={(e) => setSevFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
          >
            <option value="All">Severity: All</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MODERATE">MODERATE</option>
            <option value="LOW">LOW</option>
          </select>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
          >
            <option value="All">Category: All</option>
            <option value="VesselETA">VesselETA</option>
            <option value="BerthDelay">BerthDelay</option>
            <option value="Congestion">Congestion</option>
            <option value="Weather">Weather</option>
            <option value="AISFeed">AISFeed</option>
            <option value="OperationalRestriction">OperationalRestriction</option>
            <option value="TrafficConflict">TrafficConflict</option>
          </select>
          <input
            value={vesselFilter}
            onChange={(e) => setVesselFilter(e.target.value)}
            placeholder="Filter by Vessel..."
            className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
          />
          <input
            value={berthFilter}
            onChange={(e) => setBerthFilter(e.target.value)}
            placeholder="Filter by Berth..."
            className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
          />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
          />
        </div>

        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {filteredAlerts.map((a) => (
            <div
              key={a.id}
              className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[#078F91] font-bold">{a.alert_code}</span>
                  <StatusPill status={a.severity} />
                  <span className="px-2 py-0.5 rounded bg-[#E8EEF3] text-[#183247] text-[10px]">
                    {a.category}
                  </span>
                  <DataBadge source={a.data_source} />
                  <span className="text-[11px] text-[#718397]">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="text-[#183247] font-medium">{a.reason}</div>
                <div className="text-[11px] text-[#718397]">
                  Affected: <strong className="text-[#183247]">{a.affected_vessel || a.affected_berth || 'Port-Wide'}</strong> · Source: {a.source}
                </div>
                <div className="text-[11px] text-[#269B72]">Recommended Review: {a.recommended_review}</div>
              </div>

              <div className="shrink-0">
                {a.is_acknowledged ? (
                  <span className="inline-flex items-center gap-1 text-[#269B72] text-[11px]">
                    <CheckCircle2 className="w-4 h-4" /> Acknowledged
                  </span>
                ) : (
                  <button
                    onClick={() => handleAck(a.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#078F91]/15 border border-[#078F91]/40 text-[#078F91] text-xs font-semibold hover:bg-[#078F91]/25"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Historical Analytics Section */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#183247]">Historical Analytics & Predicted vs Actual Availability</h2>
            <p className="text-xs text-[#718397]">Turnaround, waiting trends & demonstration berth utilization</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            >
              <option value={7}>Last 7 Days</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
            <select
              value={portFilter}
              onChange={(e) => setPortFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            >
              <option value="ALL">All Ports</option>
              <option value="INCUD">Cuddalore (INCUD)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overview?.daily_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
                <XAxis dataKey="date" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }} />
                <Line type="monotone" dataKey="turnaround_h" name="Turnaround (h)" stroke="#078F91" strokeWidth={2} />
                <Line type="monotone" dataKey="anchorage_wait_h" name="Anchorage Wait (h)" stroke="#E5A441" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.daily_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EC" />
                <XAxis dataKey="date" stroke="#718397" fontSize={10} />
                <YAxis stroke="#718397" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #078F9144', borderRadius: 10 }} />
                <Bar dataKey="predicted_vs_actual_err_h" name="Pred vs Actual Variance (h)" fill="#078F91" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, canManageUsers, refreshUser } = useAuth();
  const { aisFeedStatus, weather, demoMode, setDemoMode } = usePortData();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [usersList, setUsersList] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (canManageUsers) {
      api.listUsers().then(setUsersList).catch(() => {});
    }
  }, [canManageUsers]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateMe({ full_name: fullName, organization });
    await refreshUser();
    setSavedMsg('Profile updated.');
  };

  const handleRoleChange = async (uid: number, role: string) => {
    await api.adminUpdateUser(uid, { role });
    const updated = await api.listUsers();
    setUsersList(updated);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Platform Settings, Integrations & User Management"
        subtitle="Manage operator profile, AISStream.io / INCOIS connectors, simulation stream & RBAC users"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Profile Editor */}
        <form onSubmit={handleSaveProfile} className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-[#078F91]" /> Operator Profile ({user?.role})
          </div>
          {savedMsg && <div className="text-xs text-[#269B72]">{savedMsg}</div>}
          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#718397] mb-1">Organization</label>
            <input
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91]/20 text-xs text-[#183247]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-bold text-xs flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save Profile
          </button>
        </form>

        {/* Data Feeds & Integrations */}
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#269B72]" /> External Telemetry Connectors
          </div>
          <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#183247]">AISStream.io WebSocket Feed</div>
              <div className="text-[11px] text-[#718397]">{aisFeedStatus?.note}</div>
            </div>
            <DataBadge source={aisFeedStatus?.aisstream_configured ? 'LIVE' : 'SIMULATED'} />
          </div>
          <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#183247]">Open-Meteo Marine & INCOIS</div>
              <div className="text-[11px] text-[#718397]">{weather?.incois_status?.note}</div>
            </div>
            <DataBadge source={weather?.data_source || 'SIMULATED'} />
          </div>
          <div className="p-3 rounded-xl bg-[#F4F7FA] border border-[#078F91]/15 flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#183247]">Real-Time Demo AIS Stream</div>
              <div className="text-[11px] text-[#718397]">Streams simulated AIS updates over /ws/ais every 5s</div>
            </div>
            <button
              onClick={() => setDemoMode(!demoMode)}
              className={`px-3 py-1 rounded-lg font-bold border ${
                demoMode
                  ? 'bg-[#269B72]/20 text-[#269B72] border-[#269B72]/40'
                  : 'bg-[#E8EEF3] text-[#718397] border-[#718397]/30'
              }`}
            >
              {demoMode ? 'Active' : 'Paused'}
            </button>
          </div>
        </div>
      </div>

      {/* Admin User Management */}
      {canManageUsers && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="text-sm font-bold text-[#183247] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#078F91]" /> Role-Based User Management (Administrator)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase text-[#718397] border-b border-[#078F91]/15">
                <tr>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Email</th>
                  <th className="py-2 px-3">Organization</th>
                  <th className="py-2 px-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#078F91]/10">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#183247]">{u.full_name}</td>
                    <td className="py-2.5 px-3 text-[#718397] font-mono">{u.email}</td>
                    <td className="py-2.5 px-3 text-[#718397]">{u.organization}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-[#F4F7FA] border border-[#078F91]/25 text-xs text-[#183247]"
                      >
                        <option value="administrator">Administrator</option>
                        <option value="port_operator">Port Operator</option>
                        <option value="shipping_operator">Shipping Operator</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
