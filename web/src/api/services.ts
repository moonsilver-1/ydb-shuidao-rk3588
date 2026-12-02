/**
 * API 服务层：统一的数据入口。
 *
 * 当前为纯前端 Mock 模式（USE_MOCK = true）。
 * 接入后端时将 USE_MOCK 置为 false，并在 ENDPOINTS 中核对路径 ——
 * 页面与组件只依赖本文件导出的函数，不感知数据来源。
 */
import dayjs from 'dayjs';
import type {
  AgentTurn,
  CaseRecord,
  DashboardStats,
  DetectionRecord,
  Device,
  EnvSnapshot,
  KnowledgeDoc,
  Plot,
  RiskPoint,
  TimeRange,
  WarningRecord,
  ConsultRequest,
  ConsultSession,
} from '@/types/domain';
import { plots, devices } from '@/mock/farm';
import { detectionRecords, latestDetections } from '@/mock/detections';
import { warningRecords } from '@/mock/warnings';
import { knowledgeDocs, caseRecords } from '@/mock/knowledge';
import { genEnvSeries, genLesionAreaSeries, genRiskSeries, MOCK_NOW } from '@/mock/env';
import { computeEnvRisk } from '@/utils/risk';
import { mapConsultTurn, mapRunResponseToSession } from './consultAdapter';

export const USE_MOCK = true;

/**
 * 后端接口映射（预留）。后端就绪后按此路径实现 fetch 封装：
 * - GET  /api/v1/plots                      → listPlots
 * - GET  /api/v1/devices                    → listDevices
 * - GET  /api/v1/detections?plotId=&days=   → listDetections
 * - GET  /api/v1/detections/:id             → getDetection
 * - GET  /api/v1/env/series?range=&plotId=  → getEnvSeries
 * - GET  /api/v1/risk/series?range=&plotId= → getRiskSeries
 * - GET  /api/v1/risk/lesion-area           → getLesionAreaSeries
 * - GET  /api/v1/warnings?status=&level=    → listWarnings
 * - GET  /api/v1/knowledge/docs?q=          → searchKnowledge
 * - GET  /api/v1/cases                      → listCases
 * - POST /api/v1/diagnosis/run_stream       → runConsult（多 Agent 会诊）
 * - GET  /api/v1/dashboard/stats            → getDashboardStats
 * - WS   /api/v1/stream/detection           → 实时检测帧推送（WebSocket）
 */
export const ENDPOINTS = {
  plots: '/api/v1/plots',
  devices: '/api/v1/environment/devices',
  detections: '/api/v1/detections',
  envSeries: '/api/v1/environment/series',
  envCurrent: '/api/v1/environment/current',
  envSimStatus: '/api/v1/environment/simulator/status',
  envSimAnomaly: '/api/v1/environment/simulator/anomaly',
  riskSeries: '/api/v1/risk/series',
  lesionArea: '/api/v1/risk/lesion-area',
  warnings: '/api/v1/warnings',
  riskCompute: '/api/v1/warnings/risk/compute',
  knowledge: '/api/v1/knowledge/docs',
  cases: '/api/v1/cases',
  diagnosisRun: '/api/v1/diagnosis/run_stream',
  dashboardStats: '/api/v1/dashboard/stats',
  detectionStream: '/api/v1/stream/detection',
} as const;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 以最新预警与最新检测校准地块风险，保证地图/卡片/预警列表口径一致 */
function calibratedPlots(): Plot[] {
  const latestWarn = new Map<string, WarningRecord>();
  for (const w of warningRecords) {
    const prev = latestWarn.get(w.plotId);
    if (!prev || w.time > prev.time) latestWarn.set(w.plotId, w);
  }
  const latestDet = new Map<string, DetectionRecord>();
  for (const d of detectionRecords) {
    const prev = latestDet.get(d.plotId);
    if (!prev || d.time > prev.time) latestDet.set(d.plotId, d);
  }
  return plots.map((p) => {
    const w = latestWarn.get(p.id);
    const d = latestDet.get(p.id);
    const visual = d ? d.visualRisk : p.visualRisk;
    if (!w) {
      const composite = Math.round(visual * 0.45 + p.envRisk * 0.35 + p.trendRisk * 0.2);
      return {
        ...p,
        visualRisk: visual,
        compositeRisk: composite,
        riskLevel: composite >= 75 ? 'critical' : composite >= 55 ? 'high' : composite >= 35 ? 'medium' : 'low',
      };
    }
    return {
      ...p,
      visualRisk: visual,
      envRisk: w.envRisk,
      trendRisk: w.trendRisk,
      compositeRisk: w.compositeRisk,
      riskLevel: w.level,
    };
  });
}

export async function listPlots(): Promise<Plot[]> {
  await delay(60);
  return calibratedPlots();
}

export async function listDevices(): Promise<Device[]> {
  await delay(60);
  return devices;
}

export async function listDetections(plotId?: string, days = 7): Promise<DetectionRecord[]> {
  await delay(80);
  const from = MOCK_NOW.subtract(days, 'day');
  return detectionRecords.filter(
    (d) => (!plotId || d.plotId === plotId) && dayjsMin(d.time, from),
  );
}

function dayjsMin(a: string, bDayjs: import('dayjs').Dayjs): boolean {
  return new Date(a) >= bDayjs.toDate();
}

export async function getDetection(id: string): Promise<DetectionRecord | undefined> {
  await delay(40);
  return detectionRecords.find((d) => d.id === id);
}

export async function getLatestDetections(): Promise<DetectionRecord[]> {
  await delay(50);
  return latestDetections;
}

export async function getEnvSeries(range: TimeRange, plotId?: string): Promise<EnvSnapshot[]> {
  if (!USE_MOCK) {
    try {
      const limitMap: Record<TimeRange, number> = { '24h': 288, '7d': 200, '30d': 288 };
      const res = await fetch(`${ENDPOINTS.envSeries}?limit=${limitMap[range] ?? 60}&plot_id=${plotId ?? 'plot-1'}`);
      const data = await res.json();
      if (data?.data && Array.isArray(data.data)) {
        return data.data.map((d: any) => ({
          time: new Date(d.timestamp * 1000).toISOString(),
          temperature: d.temperature,
          humidity: d.humidity,
          light: Math.round(d.light / 1000 * 10) / 10,
          soilMoisture: d.soil_moisture,
          plotId: d.plot_id,
        }));
      }
    } catch {
      // fallthrough to mock
    }
  }
  await delay(60);
  return genEnvSeries(range, plotId);
}

export async function getRiskSeries(range: TimeRange, plotId: string): Promise<RiskPoint[]> {
  await delay(60);
  return genRiskSeries(range, plotId);
}

export async function getLesionAreaSeries(
  range: TimeRange,
  plotId: string,
): Promise<{ time: string; areaMu: number }[]> {
  await delay(60);
  return genLesionAreaSeries(range, plotId);
}

export async function listWarnings(): Promise<WarningRecord[]> {
  if (!USE_MOCK) {
    try {
      const res = await fetch(ENDPOINTS.warnings);
      const data = await res.json();
      if (data?.items && Array.isArray(data.items)) {
        return data.items.map((w: any) => ({
          id: w.id,
          plotId: w.plot_id,
          level: w.level as any,
          visualRisk: Math.round(w.visual_risk * 100),
          envRisk: Math.round(w.environment_risk * 100),
          trendRisk: Math.round(w.trend_risk * 100),
          compositeRisk: Math.round(w.composite_risk * 100),
          reason: w.reason,
          recommendation: w.recommendation,
          status: w.status as any,
          time: new Date(w.created_at * 1000).toISOString(),
          pest: 'multi',
          trigger: w.reason || '综合风险触发',
          detectionId: '',
          advice: w.recommendation ? w.recommendation.split('；') : [],
          acknowledgedAt: w.acknowledged_at ? new Date(w.acknowledged_at * 1000).toISOString() : undefined,
          closedAt: w.closed_at ? new Date(w.closed_at * 1000).toISOString() : undefined,
        }));
      }
    } catch {
      // fallthrough to mock
    }
  }
  await delay(70);
  return warningRecords;
}

export async function ackWarning(id: string): Promise<boolean> {
  if (!USE_MOCK) {
    try {
      const res = await fetch(`${ENDPOINTS.warnings}/${id}/ack`, { method: 'POST' });
      return res.ok;
    } catch {
      return false;
    }
  }
  await delay(40);
  return true;
}

export async function closeWarning(id: string): Promise<boolean> {
  if (!USE_MOCK) {
    try {
      const res = await fetch(`${ENDPOINTS.warnings}/${id}/close`, { method: 'POST' });
      return res.ok;
    } catch {
      return false;
    }
  }
  await delay(40);
  return true;
}

export async function setEnvAnomaly(anomaly: string | null): Promise<boolean> {
  if (!USE_MOCK) {
    try {
      const param = anomaly ? `?anomaly=${anomaly}` : '?anomaly=normal';
      const res = await fetch(ENDPOINTS.envSimAnomaly + param, { method: 'POST' });
      return res.ok;
    } catch {
      return false;
    }
  }
  await delay(40);
  return true;
}

export async function searchKnowledge(q: string): Promise<KnowledgeDoc[]> {
  await delay(120);
  if (!q.trim()) return knowledgeDocs;
  const needle = q.trim().toLowerCase();
  return knowledgeDocs
    .map((d) => {
      let score = 0;
      if (d.title.toLowerCase().includes(needle)) score += 0.6;
      for (const t of d.tags) if (t.toLowerCase().includes(needle)) score += 0.25;
      for (const s of d.sections) {
        if (s.heading.toLowerCase().includes(needle)) score += 0.15;
        if (s.body.toLowerCase().includes(needle)) score += 0.2;
      }
      return { ...d, score: Math.min(0.98, score || 0) };
    })
    .filter((d) => (d.score ?? 0) > 0)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export async function listCases(): Promise<CaseRecord[]> {
  await delay(60);
  return caseRecords;
}

export interface ConsultProgress {
  message?: string;
  step?: number;
  turn?: AgentTurn;
}

type ConsultStreamRecord = {
  type: string;
  round?: number;
  turn?: unknown;
  detail?: string | { message?: string };
  result?: Parameters<typeof mapRunResponseToSession>[0];
};

const CONSULT_STAGE_MESSAGES: Partial<Record<string, string>> = {
  run_started: '会诊任务已受理',
  image_processing_started: '正在整理影像与田间描述',
  caption_ready: '病例摘要已返回',
  kb_ready: '会诊资料已准备',
  final_started: '正在汇总专家意见',
  safety_started: '正在复核处置建议',
  reports_started: '正在生成报告',
  reports_ready: '报告已生成并归档',
};

export async function runConsult(
  req: ConsultRequest,
  onProgress: (event: ConsultProgress) => void,
  signal?: AbortSignal,
): Promise<ConsultSession> {
  if (!req.image) throw new Error('请选择会诊照片');
  const plot = plots.find((item) => item.id === req.plotId);
  const context = [
    plot ? '关联地块：' + plot.id + ' ' + plot.name : '',
    '田间主诉：' + req.complaint,
  ].filter(Boolean).join('\n');
  const form = new FormData();
  form.append('problem_name', '水稻病虫害会诊报告');
  form.append('case_text', context);
  form.append('n_rounds', '2');
  form.append('use_knowledge_base', String(req.useKnowledgeBase));
  form.append('use_case_library', String(req.useCaseLibrary));
  form.append('image', req.image, req.image.name || 'upload.jpg');

  const response = await fetch(ENDPOINTS.diagnosisRun, { method: 'POST', body: form, signal }).catch((error) => {
    if (signal?.aborted) throw error;
    throw new Error('无法连接会诊服务，请稍后重试');
  });
  if (!response.ok || !response.body) throw new Error('会诊服务暂不可用，请稍后重试');

  const turns: AgentTurn[] = [];
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const readLine = (line: string): ConsultSession | null => {
    if (!line.trim()) return null;
    const event = JSON.parse(line) as ConsultStreamRecord;
    if (event.type === 'error') {
      const detail = typeof event.detail === 'string' ? event.detail : event.detail?.message;
      throw new Error(detail || '会诊未能完成');
    }
    if (event.type === 'complete') {
      if (!event.result?.final) throw new Error('会诊服务未返回结论');
      const result = mapRunResponseToSession(event.result, req, turns);
      if (!result.reportMarkdown) throw new Error('会诊服务未返回完整报告');
      return result;
    }
    if (event.type === 'expert_turn' && typeof event.round === 'number') {
      const turn = mapConsultTurn(event.turn, event.round);
      if (turn) {
        turns.push(turn);
        onProgress({ turn });
      }
    } else if (event.type === 'round_started' && typeof event.round === 'number') {
      onProgress({ step: Math.min(1, event.round - 1), message: '正在进行第 ' + event.round + ' 轮会诊' });
    } else if (event.type === 'round_summary_started' && typeof event.round === 'number') {
      onProgress({ message: '正在汇总第 ' + event.round + ' 轮意见' });
    } else {
      const message = CONSULT_STAGE_MESSAGES[event.type];
      if (message) {
        const finalizing = ['final_started', 'safety_started', 'reports_started', 'reports_ready'].includes(event.type);
        onProgress({ message, step: finalizing ? 2 : undefined });
      }
    }
    return null;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = done ? '' : lines.pop() ?? '';
      for (const line of lines) {
        const result = readLine(line);
        if (result) return result;
      }
      if (done) throw new Error('会诊连接已中断，未收到最终报告');
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // The request may already be canceled or disconnected.
    }
    reader.releaseLock();
  }
}

export async function getDashboardStats(): Promise<DashboardStats> {
  await delay(50);
  const today = MOCK_NOW.format('YYYY-MM-DD');
  const isToday = (iso: string) => dayjs(iso).format('YYYY-MM-DD') === today;
  const todayWarnings = warningRecords.filter((w) => isToday(w.time));
  const yesterday = MOCK_NOW.subtract(1, 'day').format('YYYY-MM-DD');
  const yesterdayWarnings = warningRecords.filter(
    (w) => dayjs(w.time).format('YYYY-MM-DD') === yesterday,
  );
  const env = genEnvSeries('24h');
  const calibrated = calibratedPlots();
  return {
    todayWarnings: todayWarnings.length,
    todayWarningsDelta: todayWarnings.length - yesterdayWarnings.length,
    highRiskPlots: calibrated.filter(
      (p) => p.riskLevel === 'high' || p.riskLevel === 'critical',
    ).length,
    totalPlots: calibrated.length,
    todayDetections: detectionRecords.filter((d) => isToday(d.time)).length,
    totalDevices: devices.length,
    avgHumidity: Math.round((env.reduce((a, b) => a + b.humidity, 0) / env.length) * 10) / 10,
    avgTemperature: Math.round((env.reduce((a, b) => a + b.temperature, 0) / env.length) * 10) / 10,
  };
}

export async function getEnvRiskNow(plotId: string): Promise<number> {
  await delay(30);
  const env = genEnvSeries('24h', plotId).at(-1)!;
  const pests = Array.from(
    new Set(
      detectionRecords
        .filter((d) => d.plotId === plotId)
        .slice(0, 5)
        .flatMap((d) => d.boxes.map((b) => b.pest)),
    ),
  );
  return computeEnvRisk(env, pests);
}

/** 检测框画布按 agent 顺序播放轮次（会诊页动画用） */
export function orderTurns(turns: AgentTurn[]): AgentTurn[] {
  return [...turns].sort((a, b) => a.round - b.round);
}

export interface ClassifyResult {
  shareId?: string;
  top1Class: string;
  top1Confidence: number;
  top5: { cls: string; cls_cn: string; confidence: number }[];
  inferenceMs: number;
  filename: string;
}

export async function sharePhotoResult(id: string, channel: 'phone' | 'wechat', token = ''): Promise<void> {
  const response = await fetch('/api/v1/vision/share', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ share_id: id, channel, token: channel === 'wechat' ? token.trim() : undefined }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '发送失败');
}

export async function classifyImage(file: File, modelId?: string, signal?: AbortSignal, shareable = false): Promise<ClassifyResult> {
  const form = new FormData();
  form.append('file', file);
  const params = new URLSearchParams();
  if (modelId) params.set('model_id', modelId);
  if (shareable) params.set('shareable', 'true');
  const query = params.size ? '?' + params : '';
  let res: Response;
  try {
    res = await fetch(`/api/v1/vision/image${query}`, { method: 'POST', body: form, signal });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new Error('无法连接影像分类服务，请检查服务连接后重新分类。');
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    if (typeof detail === 'string' && detail) throw new Error(detail);
    if (res.status >= 500) throw new Error('影像分类服务暂时不可用，请检查后端运行状态后重试。');
    throw new Error(`分类请求失败，HTTP ${res.status}`);
  }
  const data = await res.json();
  return {
    shareId: data.share_id,
    top1Class: data.top1_class ?? 'unknown',
    top1Confidence: data.top1_confidence ?? 0,
    top5: data.top5 ?? [],
    inferenceMs: data.inference_ms ?? 0,
    filename: data.filename ?? file.name,
  };
}

/** 文字症状诊断结果 */
export interface TextDiagnosisMatch {
  diseaseKey: string;
  diseaseName: string;
  diseaseNameEn: string;
  matchScore: number;
  matchedKeywords: string[];
  symptoms: string[];
  severityWeight: number;
  treatment: string[];
  prevention: string[];
  favorable: string;
}

export interface TextDiagnosisResult {
  matches: TextDiagnosisMatch[];
  topMatch: TextDiagnosisMatch | null;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number;
  summary: string;
  recommendations: string[];
}

export async function diagnoseByText(text: string): Promise<TextDiagnosisResult> {
  const response = await fetch('/api/v1/multimodal/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) throw new Error('文字诊断暂不可用，请稍后重试');

  const data = await response.json();
  const readMatch = (match: {
    disease_key: string;
    disease_name: string;
    disease_name_en: string;
    match_score: number;
    matched_keywords?: string[];
    symptoms?: string[];
    severity_weight: number;
    treatment?: string[];
    prevention?: string[];
    favorable?: string;
  }): TextDiagnosisMatch => ({
    diseaseKey: match.disease_key,
    diseaseName: match.disease_name,
    diseaseNameEn: match.disease_name_en,
    matchScore: match.match_score,
    matchedKeywords: match.matched_keywords ?? [],
    symptoms: match.symptoms ?? [],
    severityWeight: match.severity_weight,
    treatment: match.treatment ?? [],
    prevention: match.prevention ?? [],
    favorable: match.favorable ?? '',
  });

  return {
    matches: (data.matches ?? []).map(readMatch),
    topMatch: data.top_match ? readMatch(data.top_match) : null,
    riskLevel: data.risk_level,
    riskScore: data.risk_score,
    summary: data.summary,
    recommendations: data.recommendations ?? [],
  };
}
