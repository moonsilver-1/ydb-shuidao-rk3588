import site from '../../../app/services/farm_site.json';
import type { Device, Plot } from '@/types/domain';
import { makeRng, DEMO_SEED } from '@/mock/random';

const rng = makeRng(DEMO_SEED + 1);

/** 8 个地块，按 4×2 栅格布局在田间地图上 */
const PLOT_DEFS: {
  id: string;
  name: string;
  variety: string;
  stage: Plot['stage'];
  row: number;
  col: number;
  risk: [number, number, number];
}[] = [
  { id: 'P01', name: '东区 1 号田', variety: '南粳 9108', stage: '拔节期', row: 0, col: 0, risk: [78, 70, 62] },
  { id: 'P02', name: '东区 2 号田', variety: '南粳 9108', stage: '拔节期', row: 0, col: 1, risk: [52, 58, 44] },
  { id: 'P03', name: '东区 3 号田', variety: '淮稻 5 号', stage: '孕穗期', row: 0, col: 2, risk: [64, 66, 55] },
  { id: 'P04', name: '东区 4 号田', variety: '淮稻 5 号', stage: '孕穗期', row: 0, col: 3, risk: [30, 42, 25] },
  { id: 'P05', name: '西区 1 号田', variety: '甬优 1540', stage: '分蘖期', row: 1, col: 0, risk: [26, 38, 20] },
  { id: 'P06', name: '西区 2 号田', variety: '甬优 1540', stage: '分蘖期', row: 1, col: 1, risk: [44, 50, 38] },
  { id: 'P07', name: '西区 3 号田', variety: '扬粳 805', stage: '抽穗期', row: 1, col: 2, risk: [58, 62, 60] },
  { id: 'P08', name: '西区 4 号田', variety: '扬粳 805', stage: '灌浆期', row: 1, col: 3, risk: [22, 30, 18] },
];

const MANAGERS = ['周建明', '吴春华', '陈国平', '刘春梅'];

export const plots: Plot[] = PLOT_DEFS.map((d) => {
  const composite = Math.round(d.risk[0] * 0.45 + d.risk[1] * 0.35 + d.risk[2] * 0.2);
  return {
    id: d.id,
    name: d.name,
    variety: d.variety,
    stage: d.stage,
    areaMu: rng.int(160, 320),
    grid: { row: d.row, col: d.col },
    manager: rng.pick(MANAGERS),
    riskLevel:
      composite >= 75 ? 'critical' : composite >= 55 ? 'high' : composite >= 35 ? 'medium' : 'low',
    compositeRisk: composite,
    visualRisk: d.risk[0],
    envRisk: d.risk[1],
    trendRisk: d.risk[2],
  };
});

export const devices = site.devices as Device[];
export const cameras = devices.filter(device => device.kind === 'camera');
export const sensorPlots = devices.filter(device => device.kind === 'env_sensor').map(device => device.plotId);

export const plotById = (id: string): Plot => plots.find((p) => p.id === id) ?? plots[0];
export const deviceById = (id: string): Device | undefined => devices.find((d) => d.id === id);
