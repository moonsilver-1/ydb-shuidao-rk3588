import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, Camera, ChartNoAxesCombined, ChevronDown, Cpu, History, Leaf, Map, Microscope, Monitor, ScanLine, Settings, ShieldAlert, Wheat, Thermometer, Video } from 'lucide-react';
import { useEngineMode, type InferenceRouteMode } from '@/context/EngineModeContext';
import { AgentBackgroundDock } from '@/components/AgentBackgroundDock';
import { LongReportReader } from '@/components/LongReportReader';
import FarmWeather from '@/components/FarmWeather';

const navigation = [
  { title: '现场监测', links: [
    { path: '/rk3588', name: '现场采集', icon: Camera },
    { path: '/live', name: '视觉巡检', icon: Video },
  ] },
  { title: '病害诊断', links: [
    { path: '/identify', name: '影像识别', icon: ScanLine },
    { path: '/consult', name: '专家会诊', icon: Microscope },
    { path: '/history', name: '诊断档案', icon: History },
    { path: '/knowledge', name: '植保知识', icon: BookOpen },
  ] },
  { title: '田间管理', links: [
    { path: '/dashboard', name: '农场概览', icon: ChartNoAxesCombined },
    { path: '/map', name: '地块地图', icon: Map },
    { path: '/environment', name: '环境监测', icon: Thermometer },
    { path: '/warnings', name: '风险预警', icon: ShieldAlert },
  ] },
  { title: '设备设置', links: [
    { path: '/devices', name: '设备管理', icon: Cpu },
    { path: '/settings', name: '系统设置', icon: Settings },
  ] },
];

export default function MainLayout() {
  const { pathname, search } = useLocation();
  const { runningCount, dockExpanded, inferenceRoute, setInferenceRoute } = useEngineMode();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const overlays = <>{(runningCount > 0 || dockExpanded) && <AgentBackgroundDock />}<LongReportReader /></>;

  if (pathname === '/rk3588' && new URLSearchParams(search).get('display') === '1') {
    return <main className="edge-screen"><Outlet />{overlays}</main>;
  }

  const selectedArea = navigation.find(group => group.links.some(link => link.path === pathname));
  return (
    <div className="field-app">
      <aside className="workspace-sidebar">
        <Link to="/rk3588" className="workspace-brand"><span className="brand-emblem"><Wheat aria-hidden="true" /></span>稻影知微</Link>
        <nav className="workspace-nav" aria-label="工作区">
          {navigation.map(group => (
            <section key={group.title} aria-label={group.title}>
              <h2>{group.title}</h2>
              {group.links.map(({ path, name, icon: Icon }) => (
                <NavLink key={path} to={path}><Icon size={17} aria-hidden="true" />{name}</NavLink>
              ))}
            </section>
          ))}
        </nav>
        <a className="workspace-board" href="/rk3588?display=1" target="_blank" rel="noreferrer">
          <Monitor size={17} />打开板端屏
        </a>
      </aside>
      <main className="field-main">
        <header className="workspace-bar">
          <div className="workspace-location"><Leaf size={16} />{selectedArea?.title}</div>
          <div className="workspace-tools">
            <FarmWeather />
            {pathname !== '/rk3588' && pathname !== '/dashboard' &&
              <label className="route-select">
                <select aria-label="推理模式" value={inferenceRoute} onChange={e => setInferenceRoute(e.target.value as InferenceRouteMode)}>
                  <option value="online_agent">在线会诊</option>
                  <option value="offline_yolo">离线 YOLO</option>
                  <option value="offline_fusion">离线融合</option>
                </select><ChevronDown size={14} />
              </label>}
          </div>
        </header>
        <Outlet />
      </main>
      {overlays}
    </div>
  );
}
