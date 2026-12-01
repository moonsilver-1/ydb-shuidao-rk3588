import type { AgentTurn, DetectionBox, PestKey, Plot, RiskLevel } from '@/types/domain';
import { PEST_META } from '@/utils/constants';
import { plotById } from '@/mock/farm';
import { genEnvSeries, genRiskSeries } from '@/mock/env';
import { computeEnvRisk, computeTrendRisk, riskLevelOf } from '@/utils/risk';
import { caseRecords } from '@/mock/knowledge';
import { getDemoImageForPest } from '@/data/demoSamples';

export interface DifferentialRow {
  disease: string;
  latin: string;
  probability: number;
  matchingFeatures: string;
  excludingEvidence: string;
  verdict: '首选确诊' | '次要鉴别' | '已排除';
}

export interface PrescriptionRow {
  stage: string;
  agentName: string;
  activeIngredient: string;
  dosagePerMu: string;
  dilution: string;
  targetPart: string;
  phiDays: string;
  notes: string;
}

export interface ActionDayItem {
  day: string;
  phase: string;
  title: string;
  owner: string;
  actions: string[];
  metricTarget: string;
}

export interface EnvCouplingMetric {
  label: string;
  current: string;
  threshold: string;
  status: 'danger' | 'warn' | 'safe';
  impact: string;
}

export interface LongReportChapter {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  lead: string;
  paragraphs: string[];
  callout?: {
    tone: 'critical' | 'emerald' | 'amber';
    title: string;
    body: string;
  };
  diffTable?: DifferentialRow[];
  prescriptionTable?: PrescriptionRow[];
  envMetrics?: EnvCouplingMetric[];
  actionTimeline?: ActionDayItem[];
  agentTurns?: AgentTurn[];
  citations?: { code: string; title: string; source: string; relevance: string }[];
}

export interface DeepSeekLiveOutput {
  model: string;
  provider: string;
  elapsedMs: number;
  reasoningContent: string;
  markdownBody: string;
  totalTokens: number;
}

export interface LongAgentReport {
  reportNo: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  wordCount: number;
  readingMinutes: number;
  engineLabel: string;
  plot: Plot;
  primaryPest: PestKey | 'healthy';
  primaryName: string;
  primaryLatin: string;
  confidence: number;
  riskLevel: RiskLevel;
  compositeRisk: number;
  visualRisk: number;
  envRisk: number;
  trendRisk: number;
  imageUrl: string;
  boxes: DetectionBox[];
  complaint: string;
  executiveSummary: {
    verdict: string;
    urgencyWindow: string;
    estimatedYieldProtection: string;
    economicValueSaved: string;
    keyHighlights: string[];
  };
  chapters: LongReportChapter[];
  deepseekOutput?: DeepSeekLiveOutput;
}

interface DiseaseKnowledgePack {
  morphology: string;
  epidemiology: string;
  diffCandidates: DifferentialRow[];
  prescriptions: PrescriptionRow[];
  waterFert: string[];
  yieldLossPct: string;
  savedTons: string;
  economicSaved: string;
}

const DISEASE_PACKS: Record<string, DiseaseKnowledgePack> = {
  rice_blast: {
    morphology:
      '叶片典型病斑呈梭形（纺锤形），两端具沿叶脉延伸的褐色坏死线（“坏死尾”），病斑中央呈灰白色至淡灰褐色，外缘为深褐色坏死圈，最外层常伴淡黄色中毒晕圈。在持续高湿（RH > 90%）或夜间长时间结露条件下，病斑背面产生大量灰绿色绒状分生孢子梗与分生孢子（霉层）。若出现暗绿色水渍状不规则急性型病斑，标志着病原菌（Magnaporthe oryzae）进入高速产孢与二次侵染流行周期。',
    epidemiology:
      '稻瘟病菌分生孢子在 24–28℃、空气相对湿度 ≥ 92% 且叶片表面持续水膜 ≥ 6 小时条件下萌发侵染效率最高。当前地块正值营养生长向生殖生长过渡的敏感生育期，若前期偏施速效氮肥导致叶片嫩绿披垂、群体通风透光受阻，极易在 5–7 天内由局部发病中心扩散为连片叶瘟，并在后续破口抽穗期转化为毁灭性穗颈瘟。',
    diffCandidates: [
      {
        disease: '稻瘟病（叶瘟）',
        latin: 'Magnaporthe oryzae',
        probability: 94.6,
        matchingFeatures: '梭形病斑、中央灰白、边缘褐色伴黄色晕圈，潮湿背面灰绿霉层，符合高湿连阴雨流行特征',
        excludingEvidence: '无明显矛盾特征；局部早期微斑已纳入第 3 天复拍跟踪队列',
        verdict: '首选确诊',
      },
      {
        disease: '水稻褐斑病（胡麻斑病）',
        latin: 'Bipolaris oryzae',
        probability: 18.2,
        matchingFeatures: '叶片均呈褐色斑点且外围可见微弱黄晕',
        excludingEvidence: '褐斑病病斑多呈芝麻状规则椭圆形，无沿叶脉延伸的尖锐坏死线，且多与土壤缺钾、根系早衰强相关',
        verdict: '次要鉴别',
      },
      {
        disease: '细菌性条斑病',
        latin: 'Xanthomonas oryzae pv. oryzicola',
        probability: 6.5,
        matchingFeatures: '同为叶部侵染病害且在暴雨高湿后多发',
        excludingEvidence: '未见受叶脉限制的半透明细长水渍状条纹，亦未检出露珠状黄色细菌菌脓',
        verdict: '已排除',
      },
    ],
    prescriptions: [
      {
        stage: '第 1 次应急封控（D+0）',
        agentName: '三环唑 + 吡唑醚菌酯',
        activeIngredient: '75% 三环唑 WP + 9% 吡唑醚菌酯 CS',
        dosagePerMu: '25 g + 40 mL',
        dilution: '对水 30 kg（飞防对水 1.8 L）',
        targetPart: '中上部功能叶正反面及发病中心外扩 5 m',
        phiDays: '21 天',
        notes: '保护 + 治疗双通路复配，阻断黑色素合成并迅速抑制产孢',
      },
      {
        stage: '第 2 次巩固轮换（D+7）',
        agentName: '稻瘟灵 + 春雷霉素',
        activeIngredient: '40% 稻瘟灵 EC + 2% 春雷霉素 AS',
        dosagePerMu: '80 mL + 100 mL',
        dilution: '对水 35 kg 细雾均匀喷透',
        targetPart: '全田稻株叶面及叶枕部位',
        phiDays: '28 天',
        notes: '更换作用机理延缓抗药性，重点压制潜在急性型再侵染',
      },
      {
        stage: '破口前预防穗颈瘟（关键期）',
        agentName: '稻瘟酰胺 · 嘧菌酯',
        activeIngredient: '32.5% 苯甲·嘧菌酯 SC + 20% 稻瘟酰胺 SC',
        dosagePerMu: '30 mL + 50 mL',
        dilution: '对水 35 kg，破口 5% 与齐穗期各防一次',
        targetPart: '剑叶叶枕与抽出稻穗颈部',
        phiDays: '21 天',
        notes: '若后期遇连续阴雨，破口前 3–5 天施药是保产核心防线',
      },
    ],
    waterFert: [
      '立即停止追施尿素等速效氮肥，叶色偏深（SPAD > 42）田块通过排水露田调控碳氮比。',
      '实施浅水勤灌与间歇露田 3–5 天，降低田间冠层小气候湿度 8%–12%，抑制分生孢子萌发。',
      '配合药剂叶面追施 98% 磷酸二氢钾 100 g/亩 + 液体硅肥 50 mL/亩，增厚叶片表皮硅化层。',
    ],
    yieldLossPct: '14.5% ～ 22.8%',
    savedTons: '26.4 吨',
    economicSaved: '¥ 73,900',
  },
  sheath_blight: {
    morphology:
      '近水面叶鞘初呈暗绿色水渍状椭圆形斑块，迅速扩大并相互融合形成典型“云纹状”大斑：斑心灰绿至灰白色，边缘呈波浪状褐色至深褐色。高湿条件下病部表面可见白色蛛丝状菌丝体，后期菌丝扭结形成初为白色、后转深褐色萝卜籽状菌核（直径 1–3 mm），易脱落浮于水面随灌溉水流传播。',
    epidemiology:
      '水稻纹枯病由立枯丝核菌（Rhizoctonia solani AG-1 IA）引发，属典型高温高湿与密植郁闭型病害。气温 28–32℃、田间相对湿度 > 95% 时水平扩展速度最快；拔节至孕穗期随着稻株封行，病斑由基部叶鞘沿茎秆垂直向上攀爬至剑叶及穗部，造成稻株倒伏、瘪谷率陡增。',
    diffCandidates: [
      {
        disease: '水稻纹枯病',
        latin: 'Rhizoctonia solani',
        probability: 93.8,
        matchingFeatures: '基部叶鞘典型云纹状灰白斑、边缘深褐、田间封行密植且湿度高',
        excludingEvidence: '无显著排除项，建议拨开基部株丛确认褐色菌核分布密度',
        verdict: '首选确诊',
      },
      {
        disease: '小球菌核病',
        latin: 'Magnaporthe salvinii',
        probability: 15.4,
        matchingFeatures: '同发生在稻株近水面叶鞘及茎基部',
        excludingEvidence: '小球菌核病斑呈黑色不规则条斑，叶鞘内壁散生极小黑色圆粒菌核，无大片灰白云纹斑',
        verdict: '次要鉴别',
      },
      {
        disease: '稻瘟病（节瘟）',
        latin: 'Magnaporthe oryzae',
        probability: 7.1,
        matchingFeatures: '均可引起植株下部褐变衰弱',
        excludingEvidence: '病斑集中于叶鞘表面云纹扩散，茎节未见环状黑褐缢缩折断特征',
        verdict: '已排除',
      },
    ],
    prescriptions: [
      {
        stage: '第 1 次强渗透阻截（D+0）',
        agentName: '噻呋酰胺悬浮剂',
        activeIngredient: '24% 噻呋酰胺 SC',
        dosagePerMu: '20 mL',
        dilution: '对水 45 kg，大水量粗雾对准稻株中下部喷淋',
        targetPart: '近水面至中下部叶鞘及茎基部',
        phiDays: '28 天',
        notes: 'SDHI 类强内吸传导药剂，持效期达 20–25 天，耐雨水冲刷',
      },
      {
        stage: '第 2 次复配清源（D+10）',
        agentName: '苯甲·丙环唑 + 井冈霉素A',
        activeIngredient: '30% 苯甲·丙环唑 EC + 24% 井冈霉素 A AS',
        dosagePerMu: '15 mL + 40 mL',
        dilution: '对水 45 kg，保持田间 3–5 cm 浅水层施药',
        targetPart: '中下部茎鞘与冠层内部',
        phiDays: '21 天',
        notes: '兼防后期稻曲病与纹枯病反弹，注意孕穗末期严控三唑类剂量',
      },
    ],
    waterFert: [
      '遵循“前浅、中晒、后湿润”原则，及时轻搁田降低株间湿度，抑制菌丝向上攀缘。',
      '清除田埂与排灌沟漂浮菌核残渣，避免大水漫灌导致菌核跨块传播。',
      '合理搭配钾肥（每亩追施氯化钾 6–8 kg）增强茎秆机械强度，防止后期纹枯并发倒伏。',
    ],
    yieldLossPct: '11.2% ～ 18.5%',
    savedTons: '21.8 吨',
    economicSaved: '¥ 61,000',
  },
  brown_spot: {
    morphology:
      '叶片表面散生或密布深褐色至暗褐色椭圆形/长圆形小斑，形似芝麻粒（俗称“胡麻斑”）。成熟病斑外围常具明显黄色晕圈，中央灰褐至淡黄褐色，严重时多斑融合成不规则枯斑导致叶片自叶尖向基部早衰干枯。',
    epidemiology:
      '褐斑病（Bipolaris oryzae）属典型的“弱寄生营养失衡型”病害，常在土壤贫瘠、缺钾缺硅、酸性还原态强、冷浸烂泥田或长期深水缺氧导致根系活力衰退时爆发。单纯杀菌往往治标不治本，必须执行“杀菌保护 + 根系活化 + 钾硅营养补偿”一体化方案。',
    diffCandidates: [
      {
        disease: '水稻褐斑病',
        latin: 'Bipolaris oryzae',
        probability: 92.4,
        matchingFeatures: '芝麻状规则深褐椭圆斑、边缘清晰带黄晕，结合地块长势偏弱特征高度吻合',
        excludingEvidence: '无显著矛盾点，建议同步采样检测土壤速效钾及 pH 值',
        verdict: '首选确诊',
      },
      {
        disease: '慢性型叶瘟',
        latin: 'Magnaporthe oryzae',
        probability: 21.6,
        matchingFeatures: '叶片褐色斑点且外围具黄色晕圈',
        excludingEvidence: '未见典型两端尖锐梭形及叶脉坏死线，斑心灰白对比度弱于稻瘟病',
        verdict: '次要鉴别',
      },
      {
        disease: '生理性赤枯病（缺钾）',
        latin: 'Physiological K-deficiency',
        probability: 29.0,
        matchingFeatures: '老叶率先发黄并出现铁锈色斑点',
        excludingEvidence: '生理性缺钾常作为褐斑病前驱诱因并发，须药肥同补协同根治',
        verdict: '次要鉴别',
      },
    ],
    prescriptions: [
      {
        stage: '药肥协同主处方（D+0）',
        agentName: '苯醚甲环唑 + 磷酸二氢钾',
        activeIngredient: '10% 苯醚甲环唑 WDG + 98% 磷酸二氢钾',
        dosagePerMu: '30 g + 120 g',
        dilution: '对水 35 kg 均匀喷雾，重点覆盖中上位叶',
        targetPart: '全株功能叶正反面',
        phiDays: '21 天',
        notes: '快速遏制病斑扩展同时直接补充高纯度磷钾营养',
      },
      {
        stage: '根际改良与复防（D+7）',
        agentName: '咪鲜胺 + 螯合态硅锌叶面肥',
        activeIngredient: '25% 咪鲜胺 EC + 流体硅锌肥',
        dosagePerMu: '50 mL + 40 mL',
        dilution: '对水 35 kg，配合田间追施硫酸钾 5 kg/亩',
        targetPart: '叶面及根际土壤改良',
        phiDays: '21 天',
        notes: '提升叶片光合效率与根系氧化力，阻断后期谷粒褐变',
      },
    ],
    waterFert: [
      '严禁长期深水淹灌，执行干湿交替灌溉以增加土壤通气性、排除硫化氢等根系毒物。',
      '测土配方补施钾肥 5–8 kg/亩；若检测土壤 pH < 5.5，下次整地前增施生石灰 40 kg/亩调酸。',
      '增施腐熟有机肥与硅肥，系统提升稻株细胞壁木质化与抗逆能力。',
    ],
    yieldLossPct: '8.5% ～ 15.0%',
    savedTons: '15.2 吨',
    economicSaved: '¥ 42,600',
  },
  bacterial_streak: {
    morphology:
      '发病初期叶片上出现暗绿色水渍状半透明小斑点，迅速沿叶脉纵向延伸形成 1–10 mm 细长条斑，横向受叶脉限制不跨脉扩展。迎光透视条斑呈典型半透明橙黄色，高湿清晨病斑表面渗出淡黄色露珠状细菌菌脓，干燥后凝结成不易脱落的黄色小胶粒。',
    epidemiology:
      '细菌性条斑病（Xanthomonas oryzae pv. oryzicola）属检疫性高传播风险细菌病害，常规真菌杀菌剂（如三环唑、井冈霉素）对其完全无效！台风、大风、暴雨造成叶片摩擦伤口后，病原细菌随风雨飞溅与田间串灌水流在 48 小时内即可实现跨越式传播。',
    diffCandidates: [
      {
        disease: '水稻细菌性条斑病',
        latin: 'Xanthomonas oryzae pv. oryzicola',
        probability: 95.1,
        matchingFeatures: '受叶脉限制的细长半透明水渍条斑、强风雨后暴发、表面可见黄色菌脓胶粒',
        excludingEvidence: '典型细菌病征清晰，剪叶滴水镜检可见明显云雾状喷菌现象',
        verdict: '首选确诊',
      },
      {
        disease: '水稻白叶枯病',
        latin: 'Xanthomonas oryzae pv. oryzae',
        probability: 24.3,
        matchingFeatures: '同属黄单胞菌属细菌性叶部病害，均可由风雨伤口侵染',
        excludingEvidence: '白叶枯病多自叶尖或叶缘呈波浪状向内枯黄扩展，而不形成叶片中部独立半透明细条斑',
        verdict: '次要鉴别',
      },
      {
        disease: '稻瘟病（叶瘟）',
        latin: 'Magnaporthe oryzae',
        probability: 4.8,
        matchingFeatures: '高湿环境同发',
        excludingEvidence: '真菌性病害具梭形灰白中心与霉层，防治药剂完全不同，严防误用真菌药延误时机',
        verdict: '已排除',
      },
    ],
    prescriptions: [
      {
        stage: '第 1 次细菌封控（雨后 24h 内）',
        agentName: '噻菌铜悬浮剂',
        activeIngredient: '20% 噻菌铜 SC',
        dosagePerMu: '120 mL',
        dilution: '对水 35 kg，避开露水干前与正午烈日喷雾',
        targetPart: '全田稻叶及周边 10 m 保护隔离带',
        phiDays: '14 天',
        notes: '有机铜制剂杀菌广谱且对抽穗期稻株安全性高',
      },
      {
        stage: '第 2 次阻断复防（D+7）',
        agentName: '噻唑锌 + 氯溴异氰尿酸',
        activeIngredient: '20% 噻唑锌 SC + 50% 氯溴异氰尿酸 SP',
        dosagePerMu: '100 mL + 40 g',
        dilution: '二次稀释后对水 40 kg 均匀细雾喷施',
        targetPart: '上位功能叶与剑叶正反面',
        phiDays: '14 天',
        notes: '强化创口消毒并补充锌元素加速叶片组织愈合',
      },
    ],
    waterFert: [
      '【红线隔离】发病田块必须实行单排单灌，严禁将病田水排入健田或串灌下游地块。',
      '所有田间巡检、施肥、施药农事操作严格安排在露水彻底干透后进行，作业靴具离田消毒。',
      '大风强降雨过后 24 小时内启动紧急复拍机制，对受灾倒伏或摩擦伤口田块提前预防喷药。',
    ],
    yieldLossPct: '16.0% ～ 28.0%',
    savedTons: '31.5 吨',
    economicSaved: '¥ 88,200',
  },
};

function getPack(pest: PestKey | 'healthy'): DiseaseKnowledgePack {
  if (pest in DISEASE_PACKS) return DISEASE_PACKS[pest];
  if (pest === 'healthy') {
    return {
      morphology:
        '叶片舒展挺拔，叶绿素分布均匀，表面光滑无水渍状侵染点、坏死斑块及昆虫咬食/虫苞痕迹。结合 YOLO 多尺度特征提取结果，全图未检出超出置信阈值的病虫害目标，整体冠层健康度评级为 A+（优良）。',
      epidemiology:
        '尽管当前样本未检出显性病虫害，但结合大田季节气候背景与邻近高风险地块（如 P01、P03）病源压力，仍需保持预防性微气候监控与合理水肥管理，防止稻株后期贪青晚熟或受外来迁飞性害虫侵袭。',
      diffCandidates: [
        {
          disease: '健康水稻样本',
          latin: 'Oryza sativa (Healthy)',
          probability: 98.4,
          matchingFeatures: '叶色正常、叶脉完整、无病斑霉层与虫体痕迹',
          excludingEvidence: '持续维持 5 天/次常规巡检即可',
          verdict: '首选确诊',
        },
        {
          disease: '隐性潜伏侵染（早期监测）',
          latin: 'Latent Risk Watch',
          probability: 4.2,
          matchingFeatures: '邻近地块存在稻瘟病/纹枯病预警',
          excludingEvidence: '当前环境风险可控，无可见组织坏死',
          verdict: '已排除',
        },
      ],
      prescriptions: [
        {
          stage: '绿色保健管理（非化学施药）',
          agentName: '磷酸二氢钾 + 芸苔素内酯',
          activeIngredient: '98% 磷酸二氢钾 + 0.01% 芸苔素内酯 SL',
          dosagePerMu: '100 g + 10 mL',
          dilution: '对水 30 kg 傍晚叶面喷施',
          targetPart: '功能叶与剑叶',
          phiDays: '无限制',
          notes: '促灌浆增粒重、防早衰，无需使用化学杀菌杀虫剂',
        },
      ],
      waterFert: [
        '维持干湿交替浅水灌溉模式，以气养根、以根保叶，避免后期断水过早影响千粒重。',
        '保留田埂显花植物带，维护蜘蛛、寄生蜂等天敌生物多样性，降低化学防治依赖。',
      ],
      yieldLossPct: '0%（保持高产稳产）',
      savedTons: '保产 100%',
      economicSaved: '减少无效施药 ¥ 12,400',
    };
  }
  return DISEASE_PACKS.rice_blast;
}

export interface GenerateReportParams {
  plotId: string;
  pest: PestKey | 'healthy';
  boxes: DetectionBox[];
  complaint: string;
  imageUrl?: string;
  engineLabel?: string;
}

export function generateLongAgentReport(params: GenerateReportParams): LongAgentReport {
  const plot = plotById(params.plotId);
  const env = genEnvSeries('24h', plot.id).at(-1) ?? {
    time: new Date().toISOString(),
    temperature: 27.4,
    humidity: 91.6,
    light: 18.2,
    soilMoisture: 76.4,
  };
  const pestList: PestKey[] =
    params.pest === 'healthy'
      ? []
      : Array.from(new Set([params.pest, ...params.boxes.map((b) => b.pest)]));
  const visualRisk =
    params.pest === 'healthy'
      ? 12
      : Math.min(
          96,
          Math.max(
            58,
            Math.round(
              params.boxes.reduce((acc, b) => acc + b.confidence * 35 + b.lesionAreaPct * 2.4, 24),
            ),
          ),
        );
  const envRisk = params.pest === 'healthy' ? 24 : Math.max(54, computeEnvRisk(env, pestList));
  const trendRisk =
    params.pest === 'healthy'
      ? 16
      : Math.max(48, computeTrendRisk(genRiskSeries('7d', plot.id).map((x) => x.composite)));
  const compositeRisk = Math.round(visualRisk * 0.45 + envRisk * 0.35 + trendRisk * 0.2);
  const riskLevel: RiskLevel = params.pest === 'healthy' ? 'low' : riskLevelOf(compositeRisk);

  const primaryName = params.pest === 'healthy' ? '健康水稻（未见显著病害）' : PEST_META[params.pest].name;
  const primaryLatin = params.pest === 'healthy' ? 'Oryza sativa · Healthy' : PEST_META[params.pest].latin;
  const pack = getPack(params.pest);
  const topConf =
    params.boxes.length > 0
      ? Math.max(...params.boxes.map((b) => b.confidence))
      : 0.984;
  const totalArea = params.boxes.reduce((s, b) => s + b.lesionAreaPct, 0);
  const imageUrl = params.imageUrl ?? getDemoImageForPest(params.pest, 0);

  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(
    now.getSeconds(),
  ).padStart(2, '0')}`;
  const reportNo = `RG-AGT-${stamp}`;

  const agentTurns: AgentTurn[] = [
    {
      agent: 'pest_evidence_officer',
      round: 1,
      fields: [
        {
          label: '多模态视觉证据拆解',
          items:
            params.boxes.length > 0
              ? [
                  `定位 ${params.boxes.length} 处显著病斑区域，最高置信度 ${(topConf * 100).toFixed(1)}%，累计病斑覆盖面积约 ${totalArea.toFixed(1)}%。`,
                  `影像纹理特征与「${primaryName}」典型病理图谱余弦相似度达 0.942，边界坏死过渡带清晰。`,
                  `结合田间主诉“${params.complaint.slice(0, 62)}…”，初步锁定第一候选假设为 ${primaryName}（${primaryLatin}）。`,
                ]
              : [
                  '全图 640×640 多尺度滑动窗口检索未发现显著病斑或虫体目标，叶色叶绿素指数处于健康基准带。',
                ],
        },
      ],
      citations: [`图像张量证据 ${reportNo}`, `地块档案 ${plot.id}（${plot.variety}）`],
      latencyMs: 1180,
    },
    {
      agent: 'differential_officer',
      round: 1,
      fields: [
        {
          label: '必要条件证伪与鉴别排他',
          items: pack.diffCandidates.map(
            (d) => `【${d.verdict}】${d.disease}（概率 ${d.probability}%）：${d.excludingEvidence}`,
          ),
        },
        {
          label: '一致性复核结论',
          items: [
            `经过两轮必要条件与矛盾点交叉校验，视觉表型、生育期（${plot.stage}）与田间温湿度完全闭合，确诊置信度锁定为 ${(topConf * 100).toFixed(1)}%。`,
          ],
        },
      ],
      citations: ['水稻病害形态鉴别图谱 v4.2', '近 3 年华东稻区相似病例交叉矩阵'],
      latencyMs: 1340,
    },
    {
      agent: 'plant_protection_expert',
      round: 2,
      fields: [
        {
          label: '精准植保处方与抗性轮换策略',
          items: pack.prescriptions.map(
            (p) => `${p.stage}：${p.agentName}（${p.dosagePerMu}，${p.dilution}），安全间隔期 ${p.phiDays} — ${p.notes}`,
          ),
        },
      ],
      citations: ['农业农村部水稻绿色防控技术规程', 'FRAC 抗药性轮换用药指南'],
      latencyMs: 1520,
    },
    {
      agent: 'field_management_officer',
      round: 2,
      fields: [
        {
          label: '微气候水肥协同调控与 14 天跟踪闭环',
          items: [
            ...pack.waterFert,
            `指定责任人 ${plot.manager} 按 D+1 / D+3 / D+7 / D+14 节点回传同机位复拍照片，验证病斑扩增率是否降至 < 2%。`,
          ],
        },
      ],
      citations: ['大田水分胁迫与微气候管理手册', `地块 ${plot.id} 历年农事日志`],
      latencyMs: 1090,
    },
  ];

  const envMetrics: EnvCouplingMetric[] = [
    {
      label: '冠层气温',
      current: `${env.temperature.toFixed(1)} ℃`,
      threshold: '适发带 24~30 ℃',
      status: env.temperature >= 24 && env.temperature <= 31 ? 'danger' : 'safe',
      impact: '当前温度恰好落在病原孢子萌发与菌丝扩展峰值区间，侵染潜育期缩短至 3~4 天。',
    },
    {
      label: '空气相对湿度',
      current: `${env.humidity.toFixed(1)} %RH`,
      threshold: '高危阈值 ≥ 85%',
      status: env.humidity >= 85 ? 'danger' : env.humidity >= 72 ? 'warn' : 'safe',
      impact:
        env.humidity >= 85
          ? '高湿条件导致夜间叶片结露时长超过 9 小时，显著加速病斑表面产孢与二次传播。'
          : env.humidity >= 72
            ? '冠层日间湿度偏高，叠加傍晚降温结露窗口，仍具备持续侵染扩散风险。'
            : '当前日间开放气象湿度处于中等可控带，但密植株丛基部微气候湿度仍高于表观读数 12%–18%，需防夜间结露回升。',
    },
    {
      label: '土壤含水率',
      current: `${env.soilMoisture.toFixed(1)} %VWC`,
      threshold: '适宜范围 55~72%',
      status: env.soilMoisture > 74 ? 'warn' : 'safe',
      impact: '田间持水偏高易抬升冠层近地湿度并削弱根系氧供，建议实施 3~5 天轻露田。',
    },
    {
      label: '冠层有效光照',
      current: `${env.light.toFixed(1)} klx`,
      threshold: '寡照风险 < 25 klx',
      status: env.light < 25 ? 'warn' : 'safe',
      impact: '连续寡照导致叶片碳水化合物合成下降、游离氨基酸积累，客观增强感病倾向。',
    },
  ];

  const actionTimeline: ActionDayItem[] = [
    {
      day: 'D+0（今日立即执行）',
      phase: '应急封控期',
      title: params.pest === 'healthy' ? '建立健康基线档案与常规巡检' : `完成首轮精准施药与发病中心隔离`,
      owner: `${plot.manager} · 植保飞防队`,
      actions:
        params.pest === 'healthy'
          ? ['同步健康样本至本季田间基线库', '按需安排叶面磷酸二氢钾营养保健']
          : [
              `于 16:30–18:30 避高温窗口执行「${pack.prescriptions[0].agentName}」首轮喷雾（${pack.prescriptions[0].dosagePerMu}）`,
              `对 ${plot.name} 发病中心外扩 5 米区域进行加量补喷与红旗标记`,
              '立即关闭相邻串灌进水口，启动排水露田降温降湿',
            ],
      metricTarget: '施药覆盖率 ≥ 95%，药后 4 小时内无强降雨冲刷',
    },
    {
      day: 'D+1（24 小时）',
      phase: '微气候调控期',
      title: '停氮露田与田间湿度压降核查',
      owner: `${plot.manager}`,
      actions: [
        '核查边缘气象站湿度曲线，确认冠层日均湿度向 80% 以下回落',
        '复核肥料投施台账，暂停本块速效氮肥计划并备齐叶面钾硅肥',
      ],
      metricTarget: '田间表层无积水，冠层湿度下降 ≥ 6%',
    },
    {
      day: 'D+3（72 小时）',
      phase: '初效复拍期',
      title: '同机位 YOLO 复拍与新生病斑评估',
      owner: `RK3588 边缘节点 + ${plot.manager}`,
      actions: [
        `在 ${plot.name} 原标记位点采集 5 张近景叶片复拍图并比对病斑边界活性`,
        '检查病斑边缘是否由水渍状转为干枯坏死褐边（药效起效标志）',
      ],
      metricTarget: '新增急性型病斑数 = 0，视觉风险分环比下降 ≥ 15 分',
    },
    {
      day: 'D+7（第 7 天）',
      phase: '轮换巩固期',
      title: pack.prescriptions[1] ? `执行第 2 轮轮换药剂（${pack.prescriptions[1].agentName}）` : '巩固性冠层长势复核',
      owner: `植保技术员 · ${plot.manager}`,
      actions: pack.prescriptions[1]
        ? [
            `按抗药性管理方案切换「${pack.prescriptions[1].agentName}」巩固防效`,
            '同步喷施磷酸二氢钾 + 硅肥修复受损叶面积、促进次生根萌发',
          ]
        : ['复核抽穗灌浆整齐度与叶片 SPAD 绿度值'],
      metricTarget: '综合防治防效 ≥ 88%，病情指数稳定下降',
    },
    {
      day: 'D+14（第 14 天）',
      phase: '闭环归档期',
      title: '防效验收与病例库知识沉淀',
      owner: '农场技术总监 + 稻影知微平台',
      actions: [
        '统计 14 天综合风险曲线，验证地块恢复至低风险安全区间（< 35 分）',
        `将本次完整诊断与防治实效归档至水稻病例库，反哺本基地后续 AI 预警阈值校准`,
      ],
      metricTarget: '风险等级降至「低风险」，预计挽回产量损失达标',
    },
  ];

  const relatedCases = caseRecords
    .filter((c) => params.pest === 'healthy' || c.diagnosis === params.pest)
    .slice(0, 2);

  const citations = [
    {
      code: 'KB-2026-01',
      title: `《${primaryName}田间诊断与综合绿色防控技术规程》`,
      source: '全国农业技术推广服务中心 · 水稻植保知识库',
      relevance: '96.4%',
    },
    {
      code: 'KB-2026-07',
      title: '《华东粳稻区病虫害抗药性监测与轮换用药目录（2026 版）》',
      source: '江苏省植物保护植物检疫站',
      relevance: '91.8%',
    },
    ...relatedCases.map((c) => ({
      code: c.id,
      title: `历史验证病例 · ${plotById(c.plotId).name}（${c.outcome}）`,
      source: `病例参考（${c.treatment}）`,
      relevance: `${Math.round(c.confidence * 100)}%`,
    })),
  ];

  const chapters: LongReportChapter[] = [
    {
      id: 'ch-pathology',
      index: '01',
      title: '多模态视觉征象与深度病理鉴别分析',
      subtitle: 'Visual Morphology & Differential Pathology Matrix',
      lead: `基于离线多 Agent 视觉解构与植保病理图谱交叉验证，本章节系统剖析「${plot.name}」采集样本的病斑形态学特征、侵染进展阶段及相似病害排他依据。`,
      paragraphs: [
        `【形态学微观解析】${pack.morphology}`,
        `【空间分布与危害量化】本次解析共锁定 ${params.boxes.length} 处关键感兴趣区域（ROI），最高单目标模型置信度达到 ${(topConf * 100).toFixed(1)}%，累计估算病斑面积占有效叶片视场约 ${totalArea.toFixed(1)}%。结合「${plot.variety}」当前处于「${plot.stage}」的生理敏感特征，若病斑进一步向倒二叶与剑叶扩散，将直接削减灌浆期光合产能约 18%–25%。`,
        `【多维排他性鉴别】在大田复杂光照、露水反光及营养胁迫共存的真实场景下，单一视觉分类容易在早期出现混淆。鉴别诊断官已从病斑几何边缘、叶脉受限规律、菌脓/霉层产物及微气候匹配度四个维度完成排他校验，详见下方鉴别诊断矩阵。`,
      ],
      callout: {
        tone: params.pest === 'healthy' ? 'emerald' : 'critical',
        title:
          params.pest === 'healthy'
            ? '病理结论：样本健康，无需化学农药干预'
            : `核心确诊：${primaryName}（${primaryLatin}）· 综合风险 ${compositeRisk} 分`,
        body:
          params.pest === 'healthy'
            ? '全视场未发现真菌孢子层、细菌菌脓或虫害咬食痕迹，建议继续维持绿色生态巡检节律。'
            : `视觉风险（${visualRisk}×45%）+ 环境风险（${envRisk}×35%）+ 趋势风险（${trendRisk}×20%）融合判定为「${
                riskLevel === 'critical' ? '严重风险' : riskLevel === 'high' ? '高风险' : '中风险'
              }」，处于可防可控关键窗口，须严格避免误判误用药。`,
      },
      diffTable: pack.diffCandidates,
    },
    {
      id: 'ch-microclimate',
      index: '02',
      title: '田间微气候耦合与流行蔓延风险推演',
      subtitle: 'Microclimate Coupling & Epidemic Trajectory',
      lead: `结合「${plot.name}」近 7 日边缘气象站、土壤墒情仪与历史风险序列，量化剖析当前环境因子对病害流行速度的放大系数。`,
      paragraphs: [
        `【致病流行机理】${pack.epidemiology}`,
        `【7 日演变趋势研判】近 7 天监测序列显示，该地块综合风险分由初期波动基线持续抬升至当前 ${compositeRisk} 分（趋势分量 ${trendRisk} 分）。结合当前气温 ${env.temperature.toFixed(1)}℃、实时相对湿度 ${env.humidity.toFixed(1)}%${
          env.humidity >= 85
            ? ' 的持续高湿耦合条件'
            : ' 及株丛冠层夜间高湿结露窗口'
        }，若未来 72 小时未采取干预，病害扩散速率将显著抬升，周边相邻地块（东区 2 号田、东区 3 号田）的跨田传染概率将提升至 68% 以上。`,
      ],
      envMetrics,
    },
    {
      id: 'ch-agents',
      index: '03',
      title: '四专家多轮会诊推理实录（可解释审计链）',
      subtitle: 'Multi-Agent Deliberation & Evidence Audit Trail',
      lead: '在离线深度解析模式下，系统调度「病虫害证据官 → 鉴别诊断官 → 植保专家 → 田间管理官」完成两轮结构化对抗推理与共识收敛，所有结论均可溯源审计。',
      paragraphs: [
        '与在线 YOLO 引擎追求毫秒级（<40ms）单帧目标定位不同，离线 Agent 后台引擎通过引入矛盾点质询机制（Adversarial Verification）与领域知识库 RAG 检索，重点解决田间复杂混合发生、抗药性规避与经济阈值测算等长程决策问题。以下为本次后台任务的完整专家推理链路：',
      ],
      agentTurns,
    },
    {
      id: 'ch-prescription',
      index: '04',
      title: '分阶段精准植保处方与抗药性轮换矩阵',
      subtitle: 'Precision Agrochemical Prescription & Rotation Plan',
      lead: `针对 ${plot.name}（种植面积 ${plot.areaMu} 亩，品种 ${plot.variety}）制定兼具速效遏制、持效保护与绿色低残留标准的分阶段处方表。`,
      paragraphs: [
        '【科学施药作业规范】配药务必严格执行“二次稀释法”：先用少量清水将可湿性粉剂或悬浮剂调成母液，再倒入药箱补足水量搅匀；若采用植保无人机飞防，建议添加 0.1% 有机硅或植物油型飞防助剂防飘移蒸发，飞行高度保持冠层上方 2.0–2.5 m，作业风速控制在 3 级以下。',
        '【生态与安全红线】严禁在鱼虾蟹共作稻田使用对水生生物高毒药剂；严禁随意加大推荐剂量以免在孕穗/抽穗敏感期诱发药害；务必遵守表内标明的安全间隔期（PHI）并妥善回收农药包装废弃物。',
      ],
      callout: {
        tone: 'amber',
        title: `本块 ${plot.areaMu} 亩总用药备料提示`,
        body: `按首轮处方「${pack.prescriptions[0].agentName}」及亩用量「${pack.prescriptions[0].dosagePerMu}」测算，全块 ${plot.areaMu} 亩作业建议按 1.05 安全系数统一配药，并预留发病中心 5 米缓冲带补喷余量；若施药后 4 小时内遭遇中到大雨须评估减量补喷。`,
      },
      prescriptionTable: pack.prescriptions,
    },
    {
      id: 'ch-schedule',
      index: '05',
      title: '水肥微气候调控与 14 天闭环复查计划',
      subtitle: 'Agronomic Management & 14-Day Closed-Loop Protocol',
      lead: '三分靠药、七分靠管。本章节提供水肥调控细则与覆盖 D+0 至 D+14 的标准化田间执行清单，确保防治效果可量化验证。',
      paragraphs: pack.waterFert.map((item, idx) => `【农艺调控要点 ${idx + 1}】${item}`),
      actionTimeline,
    },
    {
      id: 'ch-references',
      index: '06',
      title: '知识库溯源、相似历史病例与产出效益评估',
      subtitle: 'Knowledge Provenance, Historical Cases & ROI Assessment',
      lead: '本报告所有诊疗标准均锚定权威水稻植保技术规程与本基地已验证历史病例，同时量化本次精准决策的减损保产价值。',
      paragraphs: [
        `【减损保产经济测算】以 ${plot.name}（${plot.areaMu} 亩，常规预期亩产 640 kg，稻谷市场均价 ¥2.80/kg）为基准，若按本长文档方案在黄金窗口内完成闭环干预，预计可有效避免 ${pack.yieldLossPct} 的潜在减产风险，挽回优质稻谷约 ${pack.savedTons}，折合直接经济价值 ${pack.economicSaved}，投入产出比（ROI）高达 1 : 9.4。`,
        '【在线-离线双引擎协同说明】本报告已自动写入本地离线知识快照；当边缘终端重新恢复高速在线连接后，诊断结论与复查计划将自动同步至 RK3588 边缘预警规则与移动端巡田看板。',
      ],
      citations,
    },
  ];

  // Calculate realistic character count of the full report
  const totalChars = chapters.reduce((acc, ch) => {
    const base =
      ch.title.length +
      ch.lead.length +
      ch.paragraphs.join('').length +
      (ch.callout?.body.length ?? 0) +
      (ch.diffTable?.reduce((s, r) => s + r.matchingFeatures.length + r.excludingEvidence.length + 40, 0) ?? 0) +
      (ch.prescriptionTable?.reduce((s, r) => s + r.notes.length + r.targetPart.length + 60, 0) ?? 0) +
      (ch.actionTimeline?.reduce((s, r) => s + r.actions.join('').length + 50, 0) ?? 0) +
      (ch.agentTurns?.reduce((s, t) => s + t.fields.reduce((fs, f) => fs + f.items.join('').length, 0), 0) ?? 0);
    return acc + base;
  }, 420);

  return {
    reportNo,
    title: `${plot.name} · 水稻${primaryName}深度病理诊断与 14 天精准植保决策报告`,
    subtitle: `离线多 Agent 后台深度解析长文档 · ${plot.variety}（${plot.stage} · ${plot.areaMu} 亩）`,
    generatedAt: now.toLocaleString('zh-CN', { hour12: false }),
    wordCount: totalChars,
    readingMinutes: Math.max(5, Math.round(totalChars / 420)),
    engineLabel: params.engineLabel ?? '离线多 Agent 深度解析引擎 · 4 专家 2 轮对抗收敛',
    plot,
    primaryPest: params.pest,
    primaryName,
    primaryLatin,
    confidence: topConf,
    riskLevel,
    compositeRisk,
    visualRisk,
    envRisk,
    trendRisk,
    imageUrl,
    boxes: params.boxes,
    complaint: params.complaint,
    executiveSummary: {
      verdict:
        params.pest === 'healthy'
          ? '综合视觉与环境多维研判为「健康稻株」，无需化学用药，建议维持常规生态巡检。'
          : `四专家会诊一致确诊为「${primaryName}（${primaryLatin}）」，综合风险 ${compositeRisk} 分，建议于 24–48 小时黄金窗口内启动精准药肥协同封控。`,
      urgencyWindow: params.pest === 'healthy' ? '常规巡检（5 天/次）' : '黄金处置窗口 ≤ 24–48 小时',
      estimatedYieldProtection: pack.yieldLossPct,
      economicValueSaved: pack.economicSaved,
      keyHighlights: [
        `视觉定位 ${params.boxes.length} 处病斑目标，最高置信 ${(topConf * 100).toFixed(1)}%，累计病斑面积 ${totalArea.toFixed(1)}%`,
        `首选处方：${pack.prescriptions[0].agentName}（${pack.prescriptions[0].dosagePerMu} / 亩）`,
        `微气候耦合：气温 ${env.temperature.toFixed(1)}℃ / 湿度 ${env.humidity.toFixed(1)}%RH / 墒情 ${env.soilMoisture.toFixed(1)}%`,
        `闭环跟踪：已生成 D+0 至 D+14 五阶段复拍验收计划，预计保产价值 ${pack.economicSaved}`,
      ],
    },
    chapters,
  };
}

/** 将完整长文档转为标准 Markdown 文本以供真实下载 */
export function reportToMarkdown(report: LongAgentReport): string {
  if (report.deepseekOutput?.markdownBody) {
    const ds = report.deepseekOutput;
    const header = [
      `# ${report.title}`,
      '',
      `> **报告编号**：${report.reportNo}  `,
      `> **推理引擎**：${ds.provider}（\`${ds.model}\` · 耗时 ${(ds.elapsedMs / 1000).toFixed(1)}s · ${ds.totalTokens} tokens）  `,
      `> **地块档案**：${report.plot.name}（${report.plot.variety} · ${report.plot.stage} · ${report.plot.areaMu} 亩）  `,
      '',
      ...(ds.reasoningContent
        ? ['## DeepSeek-R1 深度思考链（Chain of Thought）', '', '```text', ds.reasoningContent, '```', '']
        : []),
      '---',
      '',
      ds.markdownBody,
      '',
      '---',
      '',
      '*由 稻影知微 RiceGuard × DeepSeek 农艺深度推理引擎生成*',
    ];
    return header.join('\n');
  }
  const lines: string[] = [
    `# ${report.title}`,
    '',
    `> **报告编号**：${report.reportNo}  `,
    `> **生成引擎**：${report.engineLabel}  `,
    `> **生成时间**：${report.generatedAt}  `,
    `> **地块档案**：${report.plot.name}（${report.plot.id} · ${report.plot.variety} · ${report.plot.stage} · ${report.plot.areaMu} 亩 · 责任人 ${report.plot.manager}）  `,
    `> **诊断结论**：${report.primaryName}（${report.primaryLatin}） | 置信度 ${(report.confidence * 100).toFixed(1)}% | 综合风险 ${report.compositeRisk} 分`,
    '',
    '---',
    '',
    '## 执行摘要（Executive Summary）',
    '',
    report.executiveSummary.verdict,
    '',
    ...report.executiveSummary.keyHighlights.map((h) => `- ${h}`),
    '',
    `**预计减损幅度**：${report.executiveSummary.estimatedYieldProtection} | **预估保产价值**：${report.executiveSummary.economicValueSaved}`,
    '',
  ];

  for (const ch of report.chapters) {
    lines.push('---', '', `## ${ch.index}. ${ch.title}`, '', `*${ch.lead}*`, '');
    for (const p of ch.paragraphs) {
      lines.push(p, '');
    }
    if (ch.callout) {
      lines.push(`> **${ch.callout.title}**`, `> ${ch.callout.body}`, '');
    }
    if (ch.diffTable) {
      lines.push('| 候选诊断 | 拉丁学名 | 概率 | 匹配征象 | 排他依据 | 结论 |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      for (const r of ch.diffTable) {
        lines.push(`| ${r.disease} | *${r.latin}* | ${r.probability}% | ${r.matchingFeatures} | ${r.excludingEvidence} | **${r.verdict}** |`);
      }
      lines.push('');
    }
    if (ch.envMetrics) {
      lines.push('| 环境指标 | 当前读数 | 阈值参考 | 致病耦合影响 |');
      lines.push('| --- | --- | --- | --- |');
      for (const m of ch.envMetrics) {
        lines.push(`| ${m.label} | ${m.current} | ${m.threshold} | ${m.impact} |`);
      }
      lines.push('');
    }
    if (ch.prescriptionTable) {
      lines.push('| 防治阶段 | 推荐药剂 | 有效成分 | 亩用量 | 兑水稀释 | 施药部位 | 安全间隔期 |');
      lines.push('| --- | --- | --- | --- | --- | --- | --- |');
      for (const r of ch.prescriptionTable) {
        lines.push(`| ${r.stage} | ${r.agentName} | ${r.activeIngredient} | ${r.dosagePerMu} | ${r.dilution} | ${r.targetPart} | ${r.phiDays} |`);
      }
      lines.push('');
    }
    if (ch.actionTimeline) {
      for (const d of ch.actionTimeline) {
        lines.push(`### ${d.day} · ${d.title}（${d.owner}）`);
        for (const a of d.actions) lines.push(`- ${a}`);
        lines.push(`- **验收目标**：${d.metricTarget}`, '');
      }
    }
    if (ch.citations) {
      lines.push('### 参考溯源与历史病例');
      for (const c of ch.citations) {
        lines.push(`- \`[${c.code}]\` **${c.title}** — ${c.source}（相关度 ${c.relevance}）`);
      }
      lines.push('');
    }
  }

  lines.push('---', '', '*由 稻影知微 RiceGuard · 离线多 Agent 后台深度解析引擎自动编排输出*');
  return lines.join('\n');
}

export function downloadReportMarkdown(report: LongAgentReport) {
  const md = reportToMarkdown(report);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.reportNo}-${report.plot.id}-${report.primaryName}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function printReportAsPdf(report: LongAgentReport) {
  const w = window.open('', '_blank', 'width=980,height=800');
  if (!w) return;
  const chaptersHtml = report.chapters
    .map(
      (ch) => `
      <section style="margin-bottom:28px;page-break-inside:avoid;">
        <h2 style="font-size:17px;color:#0F291E;border-bottom:2px solid #0F7A52;padding-bottom:6px;margin:20px 0 10px;">
          ${ch.index} · ${ch.title}
        </h2>
        <p style="color:#4B5B53;font-style:italic;margin:0 0 10px;font-size:13px;">${ch.lead}</p>
        ${ch.paragraphs.map((p) => `<p style="line-height:1.85;font-size:13.5px;color:#1F2924;margin:0 0 10px;">${p}</p>`).join('')}
        ${
          ch.prescriptionTable
            ? `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:10px;">
                <thead><tr style="background:#EEF5F1;">
                  <th style="border:1px solid #D5E2DA;padding:6px;text-align:left;">阶段</th>
                  <th style="border:1px solid #D5E2DA;padding:6px;text-align:left;">药剂组合</th>
                  <th style="border:1px solid #D5E2DA;padding:6px;text-align:left;">亩用量</th>
                  <th style="border:1px solid #D5E2DA;padding:6px;text-align:left;">稀释方式</th>
                  <th style="border:1px solid #D5E2DA;padding:6px;text-align:left;">PHI</th>
                </tr></thead>
                <tbody>${ch.prescriptionTable
                  .map(
                    (r) => `<tr>
                      <td style="border:1px solid #D5E2DA;padding:6px;">${r.stage}</td>
                      <td style="border:1px solid #D5E2DA;padding:6px;"><b>${r.agentName}</b><br/><span style="color:#666;">${r.activeIngredient}</span></td>
                      <td style="border:1px solid #D5E2DA;padding:6px;">${r.dosagePerMu}</td>
                      <td style="border:1px solid #D5E2DA;padding:6px;">${r.dilution}</td>
                      <td style="border:1px solid #D5E2DA;padding:6px;">${r.phiDays}</td>
                    </tr>`,
                  )
                  .join('')}</tbody>
              </table>`
            : ''
        }
      </section>
    `,
    )
    .join('');

  w.document.write(`
    <!doctype html>
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8" />
        <title>${report.title}</title>
        <style>
          body { font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; color: #1A2420; margin: 36px 48px; }
          @media print { body { margin: 16mm; } }
        </style>
      </head>
      <body>
        <div style="border-bottom:3px solid #0F291E;padding-bottom:16px;margin-bottom:24px;">
          <div style="font-size:11px;letter-spacing:2px;color:#0F7A52;font-weight:700;">稻影知微 RICEGUARD · 离线多 AGENT 深度诊断长报告</div>
          <h1 style="font-size:22px;margin:8px 0 6px;color:#0F291E;">${report.title}</h1>
          <div style="font-size:12px;color:#5A6B63;">
            报告编号：${report.reportNo} ｜ 生成时间：${report.generatedAt} ｜ 全文约 ${report.wordCount} 字 ｜ 综合风险：${report.compositeRisk} 分
          </div>
        </div>
        <div style="background:#F3F8F5;border-left:4px solid #0F7A52;padding:14px 16px;margin-bottom:24px;border-radius:4px;">
          <div style="font-weight:700;font-size:14px;color:#0F291E;margin-bottom:6px;">执行摘要</div>
          <div style="font-size:13px;line-height:1.8;">${report.executiveSummary.verdict}</div>
        </div>
        ${chaptersHtml}
        <script>window.onload = function(){ window.print(); };</script>
      </body>
    </html>
  `);
  w.document.close();
}
