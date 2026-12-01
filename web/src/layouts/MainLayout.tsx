import FarmWeather from '@/components/FarmWeather';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bot, Camera, Cpu, Layers, Layers3, Leaf, Microscope, Monitor, Sprout, Zap } from 'lucide-react';
import { useEngineMode } from '@/context/EngineModeContext';
import { AgentBackgroundDock } from '@/components/AgentBackgroundDock';
import { LongReportReader } from '@/components/LongReportReader';

const areas = [
  {
    title: '现场监测',
    icon: Camera,
    pages: [
      { path: '/rk3588', name: '边缘采集' },
      { path: '/live', name: '视觉巡检' },
    ],
  },
  {
    title: '病害诊断',
    icon: Microscope,
    pages: [
      { path: '/identify', name: '影像与症状识别' },
      { path: '/consult', name: '专家会诊' },
      { path: '/history', name: '诊断档案' },
      { path: '/knowledge', name: '植保知识' },
    ],
  },
  {
    title: '田间管理',
    icon: Sprout,
    pages: [
      { path: '/dashboard', name: '农场概览' },
      { path: '/map', name: '地块地图' },
      { path: '/environment', name: '环境监测' },
      { path: '/warnings', name: '风险预警' },
    ],
  },
  {
    title: '设备设置',
    icon: Cpu,
    pages: [
      { path: '/devices', name: '设备管理' },
      { path: '/settings', name: '系统配置' },
    ],
  },
];

export default function MainLayout() {
  const { pathname, search } = useLocation();
  const active = areas.find((area) => area.pages.some((page) => page.path === pathname)) ?? areas[0];
  const { runningCount, dockExpanded, inferenceRoute, setInferenceRoute } = useEngineMode();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // RK3588 板端轻量实时监测屏（?display=1）
  if (pathname === '/rk3588' && new URLSearchParams(search).get('display') === '1') {
    return (
      <main className="edge-screen">
        <Outlet />
        {(runningCount > 0 || dockExpanded) && <AgentBackgroundDock />}
        <LongReportReader />
      </main>
    );
  }

  return (
    <div className="field-app">
      <header className="field-header">
        <div className="field-bar">
          <Link to="/rk3588" className="field-brand" aria-label="稻影知微首页">
            <span className="field-brand-icon">
              <Leaf size={21} />
            </span>
            <span className="field-brand-copy">
              <strong>稻影知微</strong>
              <span lang="en">RICEGUARD · DUAL ENGINE</span>
            </span>
          </Link>

          <nav className="field-areas" aria-label="工作区">
            {areas.map((area) => (
              <Link
                key={area.title}
                to={area.pages[0].path}
                className={area === active ? 'selected' : ''}
                aria-current={area === active ? 'true' : undefined}
              >
                <area.icon size={16} />
                <span>{area.title}</span>
              </Link>
            ))}
          </nav>

          {/* 顶部快捷双模三路切换胶囊 + 板端监测屏直达 */}
          <div className="field-header-tools">
            <div className="header-route-switcher" role="group" aria-label="推理模式快速切换">
              <button
                type="button"
                className={inferenceRoute === 'online_agent' ? 'active-agent' : ''}
                onClick={() => setInferenceRoute('online_agent')}
                title="在线推理：多 Agent 深度解析与长文档"
              >
                <Bot size={12} />
                <span>在线·Agent</span>
              </button>
              <button
                type="button"
                className={inferenceRoute === 'offline_yolo' ? 'active-yolo' : ''}
                onClick={() => setInferenceRoute('offline_yolo')}
                title="离线推理（不需要网络）：YOLO 模型直接推理"
              >
                <Zap size={12} />
                <span>离线·YOLO</span>
              </button>
              <button
                type="button"
                className={inferenceRoute === 'offline_fusion' ? 'active-online' : ''}
                onClick={() => setInferenceRoute('offline_fusion')}
                title="离线推理（不需要网络）：本地视觉融合 + DeepSeek 离线协同"
              >
                <Layers size={12} />
                <span>离线·融合协同</span>
              </button>
            </div>
            <a
              className="header-board-link"
              href="/rk3588?display=1"
              target="_blank"
              rel="noreferrer"
              title="打开 RK3588 板端轻量实时监测屏"
            >
              <Monitor size={14} />
              <span>板端屏</span>
            </a>
          </div>
        </div>
      </header>

      <main className="field-main">
        <div className="field-subbar">
          <nav className="field-tabs" aria-label={active.title + '页面'}>
            <Layers3 size={15} aria-hidden="true" />
            {active.pages.map((page) => (
              <NavLink key={page.path} to={page.path}>
                {page.name}
              </NavLink>
            ))}
          </nav>
          <FarmWeather />
        </div>
        <Outlet />
      </main>

      {(runningCount > 0 || dockExpanded) && <AgentBackgroundDock />}
      <LongReportReader />
    </div>
  );
}
