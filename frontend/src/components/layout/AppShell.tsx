import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Anchor,
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Compass,
  FileText,
  Gauge,
  Globe,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  Ship,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortData } from '../../context/PortDataContext';
import { DataBadge, PortPulseLogo } from '../common/UIPrimitives';

export const NAV_ITEMS = [
  { to: '/', label: 'Executive Dashboard', icon: LayoutDashboard },
  { to: '/ocean-3d', label: '3D Ocean Intelligence', icon: Globe },
  { to: '/vessels', label: 'Vessel Monitoring', icon: Ship },
  { to: '/berths', label: 'Berth Management', icon: Anchor },
  { to: '/predictions', label: 'AI Berth Prediction', icon: Sparkles },
  { to: '/congestion', label: 'Congestion Intelligence', icon: Activity },
  { to: '/weather', label: 'Marine Weather', icon: CloudRain },
  { to: '/jit-optimizer', label: 'JIT Speed Optimizer', icon: Gauge },
  { to: '/traffic-conflicts', label: 'Traffic Conflict Awareness', icon: Compass },
  { to: '/environmental', label: 'Environmental Analytics', icon: Leaf },
  { to: '/digital-twin', label: 'Digital Twin Simulation', icon: Box },
  { to: '/restrictions', label: 'Operational Restrictions', icon: ShieldAlert },
  { to: '/reports-alerts', label: 'Reports and Alerts', icon: FileText },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

export const MOBILE_BOTTOM_NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/vessels', label: 'Vessels', icon: Ship },
  { to: '/predictions', label: 'AI Engine', icon: Sparkles },
  { to: '/berths', label: 'Berths', icon: Anchor },
  { to: '/environmental', label: 'Analytics', icon: Leaf },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const {
    vessels,
    alerts,
    unackAlertCount,
    aisFeedStatus,
    weather,
    demoMode,
    setDemoMode,
    refreshAll,
    setSelectedVesselId,
  } = usePortData();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults =
    searchQuery.trim().length > 1
      ? vessels.filter(
          (v) =>
            v.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            v.imo.includes(searchQuery) ||
            v.mmsi.includes(searchQuery)
        )
      : [];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F4F7FA] text-[#183247] flex">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#183247]/40 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar (#F8FAFC) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#F8FAFC] border-r border-[#DCE5EC] flex flex-col transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[266px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#DCE5EC] bg-[#FFFFFF]">
          <PortPulseLogo collapsed={collapsed} />
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-2 rounded-lg text-[#718397] hover:text-[#183247] hover:bg-[#E8EEF3] focus:outline-none focus:ring-2 focus:ring-[#078F91]"
            title="Toggle sidebar"
            aria-label={collapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden touch-target flex items-center justify-center rounded-lg text-[#718397] hover:text-[#183247]"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-[#078F91] text-[#FFFFFF] shadow-softCard font-semibold'
                      : 'text-[#718397] hover:text-[#183247] hover:bg-[#E8EEF3]'
                  }`
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3 m-2.5 rounded-xl bg-[#FFFFFF] border border-[#DCE5EC] text-[11px] space-y-1 shadow-softCard">
            <div className="flex items-center justify-between">
              <span className="text-[#718397]">Port Node</span>
              <span className="font-mono text-[#078F91] font-bold">INCUD</span>
            </div>
            <div className="text-[#183247] font-semibold truncate">Cuddalore Port (2-Berth Demo)</div>
            <div className="text-[10px] text-[#718397] pt-0.5">
              Enterprise Maritime Control
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar (#FFFFFF) */}
        <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#DCE5EC] px-3 sm:px-4 md:px-6">
          <div className="h-14 sm:h-16 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden touch-target flex items-center justify-center rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-[#183247]"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="lg:hidden flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#269B72] shrink-0" />
                <span className="font-display font-bold text-sm tracking-wide text-[#183247] truncate">
                  PORT PULSE <span className="text-[#078F91]">AI</span>
                </span>
              </div>

              {/* Desktop/Tablet Search */}
              <div className="relative max-w-md w-full hidden sm:block">
                <Search className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search vessels by Name, IMO, or MMSI"
                  placeholder="Search vessels by Name, IMO, or MMSI..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-xs text-[#183247] placeholder-[#718397] focus:outline-none focus:border-[#078F91] focus:bg-[#FFFFFF]"
                />
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-[#FFFFFF] border border-[#DCE5EC] rounded-xl shadow-softHover overflow-hidden z-50">
                    {searchResults.slice(0, 5).map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          setSelectedVesselId(v.id);
                          setSearchQuery('');
                          navigate('/vessels');
                        }}
                        className="w-full min-h-[44px] px-3 py-2 text-left hover:bg-[#F4F7FA] flex items-center justify-between text-xs border-b border-[#DCE5EC] last:border-none"
                      >
                        <div className="truncate pr-2">
                          <span className="font-semibold text-[#183247]">{v.name}</span>
                          <span className="ml-2 text-[#718397] font-mono">IMO {v.imo}</span>
                        </div>
                        <span className="text-[#078F91] font-mono font-semibold shrink-0">{v.operational_status}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Status Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-[11px]">
                <Radio className="w-3.5 h-3.5 text-[#078F91]" />
                <span className="text-[#718397]">AIS:</span>
                <DataBadge source={aisFeedStatus?.aisstream_configured ? 'LIVE' : 'SIMULATED'} />
                <span className="text-[#718397] ml-1">Weather:</span>
                <DataBadge source={weather?.data_source || 'SIMULATED'} />
              </div>

              <button
                onClick={() => setMobileSearchOpen((s) => !s)}
                className="sm:hidden touch-target flex items-center justify-center rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-[#183247]"
                aria-label="Toggle vessel search"
                aria-expanded={mobileSearchOpen}
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                onClick={() => setDemoMode(!demoMode)}
                className={`hidden md:flex min-h-[40px] px-3 py-1.5 rounded-xl text-[11px] font-semibold tracking-wide border transition items-center gap-1.5 ${
                  demoMode
                    ? 'bg-[#078F91]/10 text-[#078F91] border-[#078F91]/35'
                    : 'bg-[#E8EEF3] text-[#718397] border-[#DCE5EC]'
                }`}
                title="Toggle real-time WebSocket stream"
              >
                <span className={`w-2 h-2 rounded-full ${demoMode ? 'bg-[#269B72] animate-pulse' : 'bg-[#718397]'}`} />
                {demoMode ? 'DEMO STREAM' : 'PAUSED'}
              </button>

              <button
                onClick={() => refreshAll()}
                className="hidden xs:flex touch-target items-center justify-center rounded-xl bg-[#F4F7FA] hover:bg-[#E8EEF3] text-[#718397] hover:text-[#183247] border border-[#DCE5EC] transition focus:outline-none focus:ring-2 focus:ring-[#078F91]"
                title="Refresh telemetry"
                aria-label="Refresh all maritime telemetry"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              {/* Notification Centre */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileOpen(false);
                  }}
                  aria-label={`Notifications (${unackAlertCount} unacknowledged)`}
                  aria-expanded={notifOpen}
                  aria-haspopup="true"
                  className="relative touch-target flex items-center justify-center rounded-xl bg-[#F4F7FA] hover:bg-[#E8EEF3] text-[#183247] border border-[#DCE5EC] focus:outline-none focus:ring-2 focus:ring-[#078F91]"
                >
                  <Bell className="w-4 h-4" />
                  {unackAlertCount > 0 && (
                    <span className="absolute top-1 right-1 px-1.5 rounded-full bg-[#D95F69] text-[10px] font-bold text-white">
                      {unackAlertCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,320px)] glass-panel rounded-xl p-3 z-50 shadow-softHover">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#DCE5EC]">
                      <span className="text-xs font-bold font-display text-[#183247]">Alert Centre</span>
                      <button
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/reports-alerts');
                        }}
                        className="text-[11px] text-[#078F91] font-semibold hover:underline py-1"
                      >
                        View All
                      </button>
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {alerts.slice(0, 5).map((a) => (
                        <div key={a.id} className="p-2 rounded-lg bg-[#F4F7FA] border border-[#DCE5EC] text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#183247] flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-[#E5A441]" /> {a.category}
                            </span>
                            <span className="text-[10px] text-[#718397] font-mono">{a.severity}</span>
                          </div>
                          <p className="text-[11px] text-[#718397] mt-1 line-clamp-2">{a.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile */}
              <div className="relative">
                <button
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  aria-label="User profile menu"
                  aria-expanded={profileOpen}
                  aria-haspopup="true"
                  className="min-h-[44px] flex items-center gap-2 px-2 sm:pr-3 py-1.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] hover:border-[#39B9C6] focus:outline-none focus:ring-2 focus:ring-[#078F91]"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#183247] text-[#FFFFFF] font-bold text-xs flex items-center justify-center shrink-0">
                    {user?.full_name?.slice(0, 2).toUpperCase() || 'PP'}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <div className="text-xs font-semibold text-[#183247]">{user?.full_name}</div>
                    <div className="text-[10px] text-[#078F91] uppercase font-mono font-semibold">
                      {user?.role.replace('_', ' ')}
                    </div>
                  </div>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 glass-panel rounded-xl p-2 z-50 shadow-softHover text-xs">
                    <div className="px-3 py-2 border-b border-[#DCE5EC] mb-1">
                      <div className="font-semibold text-[#183247]">{user?.full_name}</div>
                      <div className="text-[11px] text-[#718397] truncate">{user?.email}</div>
                    </div>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full min-h-[44px] text-left px-3 py-2 rounded-lg hover:bg-[#F4F7FA] flex items-center gap-2 text-[#183247]"
                    >
                      <SettingsIcon className="w-3.5 h-3.5 text-[#078F91]" /> Profile & Settings
                    </button>
                    <button
                      onClick={logout}
                      className="w-full min-h-[44px] text-left px-3 py-2 rounded-lg hover:bg-[#D95F69]/10 flex items-center gap-2 text-[#D95F69] font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Expandable Search Row */}
          {mobileSearchOpen && (
            <div className="sm:hidden pb-3 relative">
              <Search className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search vessels"
                placeholder="Search vessels by Name, IMO, MMSI..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#078F91] text-xs text-[#183247]"
              />
              {searchResults.length > 0 && (
                <div className="mt-1.5 bg-[#FFFFFF] border border-[#DCE5EC] rounded-xl shadow-softHover overflow-hidden">
                  {searchResults.slice(0, 4).map((v) => (
                    <button
                      key={v.id}
                      onClick={() => {
                        setSelectedVesselId(v.id);
                        setSearchQuery('');
                        setMobileSearchOpen(false);
                        navigate('/vessels');
                      }}
                      className="w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between text-xs border-b border-[#DCE5EC] last:border-none"
                    >
                      <span className="font-semibold text-[#183247] truncate">{v.name}</span>
                      <span className="text-[#078F91] font-mono font-semibold shrink-0">{v.operational_status}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Main Workspace Body (#F4F7FA) */}
        <main
          aria-label="Main maritime workspace"
          className="flex-1 p-3 sm:p-4 md:p-6 pb-24 lg:pb-6 max-w-[1600px] w-full mx-auto min-w-0"
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFFFF]/96 backdrop-blur-md border-t border-[#DCE5EC] px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] grid grid-cols-5 shadow-softHover"
      >
        {MOBILE_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition ${
                  isActive ? 'text-[#078F91] bg-[#078F91]/10 font-semibold' : 'text-[#718397]'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
