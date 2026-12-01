import type { DetectionBox, PestKey, Severity } from '@/types/domain';

export interface DemoSample {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  pest: PestKey | 'healthy';
  plotId: string;
  stage: string;
  inferenceMs: number;
  boxes: DetectionBox[];
  quickAction: {
    urgency: 'immediate' | 'warning' | 'normal';
    headline: string;
    drug: string;
    dosage: string;
    window: string;
    tip: string;
  };
  defaultComplaint: string;
}

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: 'sample-blast-1',
    name: 'leaf_blast_1.jpg',
    title: '稻瘟病 · 叶瘟典型梭形斑',
    subtitle: '东区 1 号田 · 拔节期 · 病斑中央灰白边缘褐色',
    imageUrl: '/demo-images/leaf_blast_1.jpg',
    pest: 'rice_blast',
    plotId: 'P01',
    stage: '拔节期',
    inferenceMs: 28,
    boxes: [
      { id: 'B1', pest: 'rice_blast', confidence: 0.962, lesionAreaPct: 6.8, severity: '严重', bbox: [0.18, 0.24, 0.34, 0.28] },
      { id: 'B2', pest: 'rice_blast', confidence: 0.918, lesionAreaPct: 4.2, severity: '偏重', bbox: [0.54, 0.44, 0.28, 0.24] },
      { id: 'B3', pest: 'rice_blast', confidence: 0.845, lesionAreaPct: 2.1, severity: '中等', bbox: [0.28, 0.60, 0.22, 0.18] },
    ],
    quickAction: {
      urgency: 'immediate',
      headline: '高传染性叶瘟扩展期 · 建议 24h 内应急封控',
      drug: '75% 三环唑可湿性粉剂 + 40% 稻瘟灵乳油',
      dosage: '三环唑 25g/亩 对水 30kg 均匀细雾喷施',
      window: '今日 16:30–18:30（避开高温与降雨）',
      tip: '发病中心外扩 5 米重点补喷，立即停施氮肥并排水露田',
    },
    defaultComplaint: '东区 1 号田拔节期稻株中下部叶片出现多处典型梭形病斑，中央灰白色、边缘暗褐色并带淡黄色晕圈，近 72 小时连绵阴雨、田间湿度持续高于 92%，请求快速鉴别并制定精准防治长报告。',
  },
  {
    id: 'sample-sheath-1',
    name: 'sheath_blight_1.jpg',
    title: '纹枯病 · 叶鞘云纹状病斑',
    subtitle: '东区 3 号田 · 孕穗期 · 近水面叶鞘云纹扩展',
    imageUrl: '/demo-images/sheath_blight_1.jpg',
    pest: 'sheath_blight',
    plotId: 'P03',
    stage: '孕穗期',
    inferenceMs: 31,
    boxes: [
      { id: 'S1', pest: 'sheath_blight', confidence: 0.946, lesionAreaPct: 8.4, severity: '偏重', bbox: [0.22, 0.26, 0.36, 0.34] },
      { id: 'S2', pest: 'sheath_blight', confidence: 0.891, lesionAreaPct: 5.1, severity: '中等', bbox: [0.52, 0.48, 0.30, 0.28] },
    ],
    quickAction: {
      urgency: 'immediate',
      headline: '纹枯病向上位叶鞘蔓延 · 须压低田间菌核基数',
      drug: '24% 噻呋酰胺悬浮剂（或 30% 苯甲·丙环唑）',
      dosage: '20 mL/亩 对水 45kg，喷头对准稻株中下部叶鞘',
      window: '48 小时内趁露水干后粗雾淋喷',
      tip: '施药时保持 3~5 cm 浅水层助药液传导，切忌田间郁闭积水',
    },
    defaultComplaint: '东区 3 号田孕穗期田间封行密植，稻株基部及叶鞘出现大块暗绿色水渍状云纹斑，边缘褐色，早晨可见白色菌丝缠绕，需评估向剑叶蔓延风险并出具系统植保方案。',
  },
  {
    id: 'sample-brown-1',
    name: 'brown_spot_1.jpg',
    title: '褐斑病 · 芝麻状深褐椭圆斑',
    subtitle: '东区 2 号田 · 拔节期 · 叶片密布深褐色斑点',
    imageUrl: '/demo-images/brown_spot_1.jpg',
    pest: 'brown_spot',
    plotId: 'P02',
    stage: '拔节期',
    inferenceMs: 26,
    boxes: [
      { id: 'BR1', pest: 'brown_spot', confidence: 0.934, lesionAreaPct: 4.9, severity: '中等', bbox: [0.20, 0.22, 0.28, 0.26] },
      { id: 'BR2', pest: 'brown_spot', confidence: 0.876, lesionAreaPct: 3.4, severity: '中等', bbox: [0.50, 0.36, 0.26, 0.24] },
      { id: 'BR3', pest: 'brown_spot', confidence: 0.812, lesionAreaPct: 2.2, severity: '轻微', bbox: [0.34, 0.62, 0.24, 0.20] },
    ],
    quickAction: {
      urgency: 'warning',
      headline: '营养失衡诱发型褐斑病 · 杀菌与补钾同步推进',
      drug: '30% 苯甲·丙环唑乳油 + 98% 磷酸二氢钾',
      dosage: '苯甲·丙环唑 15 mL + 磷酸二氢钾 100g / 亩叶面喷施',
      window: '72 小时内完成首次叶面肥药同喷',
      tip: '重点排查缺钾、低洼冷水田根系活力不足问题，辅以浅湿灌溉',
    },
    defaultComplaint: '东区 2 号田叶片出现大量芝麻粒大小深褐色椭圆形斑点，外围微带黄晕，部分老叶斑点连片枯焦，田块近期脱肥迹象明显，请鉴别与稻瘟病差异并制定药肥协同处方。',
  },
  {
    id: 'sample-streak-1',
    name: 'bacterial_streak_1.jpg',
    title: '细菌性条斑病 · 暗绿水渍条斑',
    subtitle: '西区 3 号田 · 抽穗期 · 沿叶脉半透明条状扩展',
    imageUrl: '/demo-images/bacterial_streak_1.jpg',
    pest: 'bacterial_streak',
    plotId: 'P07',
    stage: '抽穗期',
    inferenceMs: 29,
    boxes: [
      { id: 'ST1', pest: 'bacterial_streak', confidence: 0.951, lesionAreaPct: 7.3, severity: '偏重', bbox: [0.16, 0.28, 0.42, 0.22] },
      { id: 'ST2', pest: 'bacterial_streak', confidence: 0.884, lesionAreaPct: 3.9, severity: '中等', bbox: [0.46, 0.54, 0.36, 0.20] },
    ],
    quickAction: {
      urgency: 'immediate',
      headline: '细菌性病害暴发预警 · 严防风雨串灌扩散',
      drug: '20% 噻菌铜悬浮剂（或 20% 噻唑锌悬浮剂）',
      dosage: '120 mL/亩 对水 35kg，7 天后复防 1 次',
      window: '雨停露干后 24 小时内抢晴施药',
      tip: '发病田块立即独立排灌严禁串水，避免带露水下田人工操作',
    },
    defaultComplaint: '西区 3 号田强对流大风阵雨后，剑叶及上位功能叶沿叶脉出现细长暗绿色水渍状条斑，对光透视呈半透明状，晨间表面可见淡黄色小珠状菌脓，请紧急会诊阻断蔓延。',
  },
  {
    id: 'sample-blast-2',
    name: 'leaf_blast_2.jpg',
    title: '稻瘟病 · 急性型灰绿病斑',
    subtitle: '东区 1 号田 · 加密抓拍 · 流行暴发前兆',
    imageUrl: '/demo-images/leaf_blast_2.jpg',
    pest: 'rice_blast',
    plotId: 'P01',
    stage: '拔节期',
    inferenceMs: 25,
    boxes: [
      { id: 'B21', pest: 'rice_blast', confidence: 0.974, lesionAreaPct: 9.6, severity: '严重', bbox: [0.24, 0.20, 0.40, 0.34] },
      { id: 'B22', pest: 'rice_blast', confidence: 0.902, lesionAreaPct: 4.5, severity: '偏重', bbox: [0.50, 0.56, 0.28, 0.22] },
    ],
    quickAction: {
      urgency: 'immediate',
      headline: '急性型稻瘟病斑检出 · 属于流行暴发高危信号',
      drug: '9% 吡唑醚菌酯微囊悬浮剂 + 75% 三环唑',
      dosage: '吡唑醚菌酯 40 mL + 三环唑 25g / 亩复配速效+持效防治',
      window: '立即组织植保无人机统防统治（<12h）',
      tip: '急性型病斑产孢量极大，需连续监测周边 3 个相邻地块',
    },
    defaultComplaint: '东区 1 号田加密复拍发现叶片出现不规则暗绿色水渍状急性病斑，背面密集灰绿色霉层，疑似稻瘟病快速流行前兆，急需完整应急处置与区域联防报告。',
  },
  {
    id: 'sample-healthy-1',
    name: 'healthy_1.jpg',
    title: '健康水稻叶片 · 基准对照样本',
    subtitle: '西区 4 号田 · 灌浆期 · 叶色青绿无病斑',
    imageUrl: '/demo-images/healthy_1.jpg',
    pest: 'healthy',
    plotId: 'P08',
    stage: '灌浆期',
    inferenceMs: 22,
    boxes: [],
    quickAction: {
      urgency: 'normal',
      headline: '叶片长势健壮 · 未检出显著病虫害目标',
      drug: '无需化学施药（维持生态预防）',
      dosage: '可按需叶面喷施 0.2% 磷酸二氢钾促灌浆增重',
      window: '维持 5 天/次常规边缘视觉巡检',
      tip: '保持干湿交替浅水灌溉，保护稻田蜘蛛与青蛙等天敌群落',
    },
    defaultComplaint: '西区 4 号田灌浆期常规巡检抽样叶片，外观青绿挺拔未见明显病斑，请求进行健康度评估与后期防早衰管理建议。',
  },
];

const PEST_IMAGE_MAP: Record<string, string[]> = {
  rice_blast: ['/demo-images/leaf_blast_1.jpg', '/demo-images/leaf_blast_2.jpg'],
  sheath_blight: ['/demo-images/sheath_blight_1.jpg', '/demo-images/sheath_blight_2.jpg'],
  brown_spot: ['/demo-images/brown_spot_1.jpg', '/demo-images/brown_spot_2.jpg'],
  bacterial_streak: ['/demo-images/bacterial_streak_1.jpg', '/demo-images/bacterial_streak_2.jpg'],
  bacterial_blight: ['/demo-images/bacterial_streak_2.jpg', '/demo-images/bacterial_streak_1.jpg'],
  rice_planthopper: ['/demo-images/sheath_blight_2.jpg', '/demo-images/brown_spot_2.jpg'],
  rice_leaf_roller: ['/demo-images/leaf_blast_2.jpg', '/demo-images/brown_spot_1.jpg'],
  striped_stem_borer: ['/demo-images/sheath_blight_1.jpg', '/demo-images/brown_spot_2.jpg'],
  healthy: ['/demo-images/healthy_1.jpg', '/demo-images/healthy_2.jpg'],
};

export function getDemoImageForPest(pest?: PestKey | 'healthy', seed = 0): string {
  const key = pest ?? 'healthy';
  const pool = PEST_IMAGE_MAP[key] ?? PEST_IMAGE_MAP.healthy;
  return pool[Math.abs(seed) % pool.length];
}

export function getQuickActionForPest(pest: PestKey | 'healthy'): DemoSample['quickAction'] {
  const match = DEMO_SAMPLES.find((s) => s.pest === pest);
  if (match) return match.quickAction;
  return {
    urgency: 'warning',
    headline: '检出潜在田间病虫害 · 建议结合微气候及时干预',
    drug: '对症高效低毒复配制剂（参见植保知识库）',
    dosage: '按标准推荐剂量对水 30~45 kg 均匀喷雾',
    window: '未来 48 小时内避开正午高温窗口施药',
    tip: '建议切换或一键升级至 Agent 后台解析获取 14 天完整长文档处方',
  };
}

export function severityFromConfidence(conf: number): Severity {
  if (conf > 0.92) return '严重';
  if (conf > 0.84) return '偏重';
  if (conf > 0.74) return '中等';
  return '轻微';
}
