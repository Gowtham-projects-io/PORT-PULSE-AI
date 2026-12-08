import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortDataProvider } from './context/PortDataContext';
import { AppShell } from './components/layout/AppShell';
import { LoadingPulse } from './components/common/UIPrimitives';
import { AuthPages } from './pages/AuthPages';
import { ExecutiveDashboard } from './pages/ExecutiveDashboard';

const OceanIntelligence3DPage = lazy(() =>
  import('./pages/OceanIntelligence3DPage').then((m) => ({ default: m.OceanIntelligence3DPage }))
);
const VesselMonitoringPage = lazy(() =>
  import('./pages/VesselMonitoringPage').then((m) => ({ default: m.VesselMonitoringPage }))
);
const BerthManagementPage = lazy(() =>
  import('./pages/BerthManagementPage').then((m) => ({ default: m.BerthManagementPage }))
);
const AIBerthPredictionPage = lazy(() =>
  import('./pages/AIBerthPredictionPage').then((m) => ({ default: m.AIBerthPredictionPage }))
);
const CongestionIntelligencePage = lazy(() =>
  import('./pages/CongestionWeatherPages').then((m) => ({ default: m.CongestionIntelligencePage }))
);
const MarineWeatherPage = lazy(() =>
  import('./pages/CongestionWeatherPages').then((m) => ({ default: m.MarineWeatherPage }))
);
const JITOptimizerPage = lazy(() =>
  import('./pages/JITOptimizerPage').then((m) => ({ default: m.JITOptimizerPage }))
);
const TrafficConflictAwarenessPage = lazy(() =>
  import('./pages/TrafficConflictEnvPages').then((m) => ({ default: m.TrafficConflictAwarenessPage }))
);
const EnvironmentalAnalyticsPage = lazy(() =>
  import('./pages/TrafficConflictEnvPages').then((m) => ({ default: m.EnvironmentalAnalyticsPage }))
);
const DigitalTwinSimulationPage = lazy(() =>
  import('./pages/DigitalTwinRestrictionsPages').then((m) => ({ default: m.DigitalTwinSimulationPage }))
);
const OperationalRestrictionsPage = lazy(() =>
  import('./pages/DigitalTwinRestrictionsPages').then((m) => ({ default: m.OperationalRestrictionsPage }))
);
const ReportsAndAlertsPage = lazy(() =>
  import('./pages/ReportsAlertsSettingsPages').then((m) => ({ default: m.ReportsAndAlertsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/ReportsAlertsSettingsPages').then((m) => ({ default: m.SettingsPage }))
);

const ProtectedApp: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center">
        <LoadingPulse text="Initializing PORT PULSE AI Command..." />
      </div>
    );
  }

  if (!user) {
    return <AuthPages />;
  }

  return (
    <PortDataProvider>
      <AppShell>
        <Suspense fallback={<LoadingPulse text="Loading maritime module..." />}>
          <Routes>
            <Route path="/" element={<ExecutiveDashboard />} />
            <Route path="/ocean-3d" element={<OceanIntelligence3DPage />} />
            <Route path="/vessels" element={<VesselMonitoringPage />} />
            <Route path="/berths" element={<BerthManagementPage />} />
            <Route path="/predictions" element={<AIBerthPredictionPage />} />
            <Route path="/congestion" element={<CongestionIntelligencePage />} />
            <Route path="/weather" element={<MarineWeatherPage />} />
            <Route path="/jit-optimizer" element={<JITOptimizerPage />} />
            <Route path="/traffic-conflicts" element={<TrafficConflictAwarenessPage />} />
            <Route path="/environmental" element={<EnvironmentalAnalyticsPage />} />
            <Route path="/digital-twin" element={<DigitalTwinSimulationPage />} />
            <Route path="/restrictions" element={<OperationalRestrictionsPage />} />
            <Route path="/reports-alerts" element={<ReportsAndAlertsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </PortDataProvider>
  );
};

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <ProtectedApp />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
