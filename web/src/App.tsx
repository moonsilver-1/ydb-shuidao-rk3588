import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from '@/layouts/MainLayout';
const MobileLivePage = lazy(() => import('@/pages/MobileLivePage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const LiveMonitorPage = lazy(() => import('@/pages/LiveMonitorPage'));
const PestIdentifyPage = lazy(() => import('@/pages/PestIdentifyPage'));
const EnvMonitorPage = lazy(() => import('@/pages/EnvMonitorPage'));
const RiskWarningPage = lazy(() => import('@/pages/RiskWarningPage'));
const ConsultPage = lazy(() => import('@/pages/ConsultPage'));
const FieldMapPage = lazy(() => import('@/pages/FieldMapPage'));
const KnowledgePage = lazy(() => import('@/pages/KnowledgePage'));
const DevicePage = lazy(() => import('@/pages/DevicePage'));
const HistoryPage = lazy(() => import('@/pages/HistoryPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const Rk3588CockpitPage = lazy(() => import('@/pages/Rk3588CockpitPage'));

export default function App() {
  return (
    <Suspense fallback={<div className="field-loading" role="status">正在打开工作区…</div>}>
    <Routes>
      <Route path="/mobile/live" element={<MobileLivePage />} />
      <Route element={<MainLayout />}>
        <Route path="/" element={<Navigate to="/rk3588" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/rk3588" element={<Rk3588CockpitPage />} />
        <Route path="/live" element={<LiveMonitorPage />} />
        <Route path="/identify" element={<PestIdentifyPage />} />
        <Route path="/environment" element={<EnvMonitorPage />} />
        <Route path="/warnings" element={<RiskWarningPage />} />
        <Route path="/consult" element={<ConsultPage />} />
        <Route path="/map" element={<FieldMapPage />} />
        <Route path="/knowledge" element={<KnowledgePage />} />
        <Route path="/devices" element={<DevicePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/rk3588" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
