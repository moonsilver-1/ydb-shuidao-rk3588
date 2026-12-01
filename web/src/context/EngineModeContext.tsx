import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as AntApp } from 'antd';
import type { DetectionBox, PestKey } from '@/types/domain';
import { DEMO_SAMPLES } from '@/data/demoSamples';
import { generateLongAgentReport, type LongAgentReport } from '@/services/longReportGenerator';
import { plotById } from '@/mock/farm';
import { genEnvSeries } from '@/mock/env';
import { PEST_META } from '@/utils/constants';

export type EngineMode = 'online_yolo' | 'offline_agent';
export type InferenceRouteMode = 'online_agent' | 'offline_yolo' | 'offline_fusion';
export type AgentTaskStatus = 'queued' | 'running' | 'completed';
export type DeepSeekPreset = 'deepseek_v3' | 'deepseek_r1' | 'rk3588_ollama';

export interface DeepSeekConfig {
  enabled: boolean;
  preset: DeepSeekPreset;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const DS_STORAGE_KEY = 'riceguard_deepseek_cfg_v1';

export const DEEPSEEK_PRESETS: Record<
  DeepSeekPreset,
  { label: string; desc: string; baseUrl: string; model: string; requiresKey: boolean }
> = {
  deepseek_v3: {
    label: 'DeepSeek-V3 云端 (deepseek-chat)',
    desc: '通过 DeepSeek API 生成诊断报告',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    requiresKey: true,
  },
  deepseek_r1: {
    label: 'DeepSeek-R1 云端 (deepseek-reasoner)',
    desc: '通过 DeepSeek API 生成诊断报告',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-reasoner',
    requiresKey: true,
  },
  rk3588_ollama: {
    label: 'RK3588 本地 Ollama (deepseek-r1:1.5b)',
    desc: '通过本地 Ollama 服务运行 DeepSeek-R1',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'deepseek-r1:1.5b',
    requiresKey: false,
  },
};

function loadDeepSeekConfig(): DeepSeekConfig {
  try {
    const raw = localStorage.getItem(DS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeepSeekConfig>;
      return {
        enabled: parsed.enabled ?? true,
        preset: parsed.preset ?? 'deepseek_v3',
        baseUrl: parsed.baseUrl ?? DEEPSEEK_PRESETS.deepseek_v3.baseUrl,
        model: parsed.model ?? DEEPSEEK_PRESETS.deepseek_v3.model,
        apiKey: parsed.apiKey ?? '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    enabled: true,
    preset: 'deepseek_v3',
    baseUrl: DEEPSEEK_PRESETS.deepseek_v3.baseUrl,
    model: DEEPSEEK_PRESETS.deepseek_v3.model,
    apiKey: '',
  };
}

export interface AgentTaskStage {
  key: string;
  agent: string;
  label: string;
  detail: string;
}

export const AGENT_PIPELINE_STAGES: AgentTaskStage[] = [
  { key: 'ingest', agent: '影像识别', label: '检查叶片', detail: '查看病斑边缘、颜色和范围。' },
  { key: 'evidence', agent: '田间记录', label: '核对环境', detail: '查看近期温湿度、土壤墒情和风险变化。' },
  { key: 'differential', agent: '病害鉴别', label: '比对症状', detail: '比对褐斑病、纹枯病和细菌性条斑病的症状。' },
  { key: 'protection', agent: '植保建议', label: '安排防治', detail: '整理用量、施用时间和复查计划。' },
  { key: 'compose', agent: '会诊报告', label: '整理结论', detail: '汇总诊断依据和防治建议。' },
];

export interface AgentBackgroundTask {
  id: string;
  title: string;
  plotId: string;
  pest: PestKey | 'healthy';
  imageUrl?: string;
  createdAt: string;
  status: AgentTaskStatus;
  progress: number;
  stageIndex: number;
  stageText: string;
  report: LongAgentReport | null;
}

export interface EnqueueAgentInput {
  plotId: string;
  pest: PestKey | 'healthy';
  boxes: DetectionBox[];
  complaint: string;
  imageUrl?: string;
  title?: string;
}

interface EngineModeContextValue {
  engineMode: EngineMode;
  setEngineMode: (mode: EngineMode) => void;
  toggleEngineMode: () => void;
  inferenceRoute: InferenceRouteMode;
  setInferenceRoute: (route: InferenceRouteMode) => void;
  browserOnline: boolean;
  deepseekConfig: DeepSeekConfig;
  setDeepSeekConfig: (cfg: DeepSeekConfig) => void;
  tasks: AgentBackgroundTask[];
  runningCount: number;
  completedCount: number;
  enqueueAgentTask: (input: EnqueueAgentInput) => AgentBackgroundTask;
  activeReport: LongAgentReport | null;
  openReportByTaskId: (taskId: string) => void;
  openReportDirect: (report: LongAgentReport) => void;
  closeReport: () => void;
  dockExpanded: boolean;
  setDockExpanded: (v: boolean) => void;
}

const EngineModeContext = createContext<EngineModeContextValue | null>(null);

function createInitialShowcaseTask(): AgentBackgroundTask {
  const sample = DEMO_SAMPLES[0];
  const report = generateLongAgentReport({
    plotId: sample.plotId,
    pest: sample.pest,
    boxes: sample.boxes,
    complaint: sample.defaultComplaint,
    imageUrl: sample.imageUrl,
  });
  return {
    id: 'AGT-DEMO-01',
    title: `${report.plot.name} ${report.primaryName}会诊报告`,
    plotId: sample.plotId,
    pest: sample.pest,
    imageUrl: sample.imageUrl,
    createdAt: '今日 17:38',
    status: 'completed',
    progress: 100,
    stageIndex: AGENT_PIPELINE_STAGES.length - 1,
    stageText: `报告已完成（约 ${report.wordCount} 字 6 章节）`,
    report,
  };
}

export function EngineModeProvider({ children }: { children: React.ReactNode }) {
  const { notification } = AntApp.useApp();
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [engineMode, setEngineModeState] = useState<EngineMode>('online_yolo');
  const [inferenceRoute, setInferenceRouteState] = useState<InferenceRouteMode>('offline_yolo');
  const [deepseekConfig, setDeepSeekConfigState] = useState<DeepSeekConfig>(() => loadDeepSeekConfig());
  const [tasks, setTasks] = useState<AgentBackgroundTask[]>(() => [createInitialShowcaseTask()]);
  const [activeReport, setActiveReport] = useState<LongAgentReport | null>(null);
  const [dockExpanded, setDockExpanded] = useState(false);
  const timersRef = useRef<number[]>([]);

  const setDeepSeekConfig = useCallback((cfg: DeepSeekConfig) => {
    setDeepSeekConfigState(cfg);
    try {
      localStorage.setItem(DS_STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    // The local board can still run vision when the browser has no Internet connection.
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, [notification]);

  const setEngineMode = useCallback((mode: EngineMode) => {
    setEngineModeState(mode);
    setInferenceRouteState((prev) => {
      if (mode === 'offline_agent') return 'online_agent';
      return prev === 'offline_fusion' ? 'offline_fusion' : 'offline_yolo';
    });
  }, []);

  const setInferenceRoute = useCallback((route: InferenceRouteMode) => {
    setInferenceRouteState(route);
    setEngineModeState(route === 'online_agent' ? 'offline_agent' : 'online_yolo');
  }, []);

  const toggleEngineMode = useCallback(() => {
    setEngineModeState((prev) => {
      const next = prev === 'online_yolo' ? 'offline_agent' : 'online_yolo';
      setInferenceRouteState(next === 'offline_agent' ? 'online_agent' : 'offline_yolo');
      return next;
    });
  }, []);

  const enqueueAgentTask = useCallback(
    (input: EnqueueAgentInput): AgentBackgroundTask => {
      const id = `AGT-${Date.now().toString().slice(-6)}`;
      const nowTime = new Date().toLocaleTimeString('zh-CN', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      });
      const draftTask: AgentBackgroundTask = {
        id,
        title: input.title ?? `${input.plotId} 水稻病害会诊`,
        plotId: input.plotId,
        pest: input.pest,
        imageUrl: input.imageUrl,
        createdAt: `今日 ${nowTime}`,
        status: 'running',
        progress: 8,
        stageIndex: 0,
        stageText: AGENT_PIPELINE_STAGES[0].detail,
        report: null,
      };

      setTasks((prev) => [draftTask, ...prev].slice(0, 10));
      setDockExpanded(true);

      // 异步尝试调用后端真实 DeepSeek（云端 V3/R1 或 RK3588 本地 Ollama DeepSeek-R1）
      const tryDeepSeek = async () => {
        if (!deepseekConfig.enabled) return null;
        const plot = plotById(input.plotId);
        const env = genEnvSeries('24h', plot.id).at(-1);
        const pestName = input.pest === 'healthy' ? '健康水稻' : PEST_META[input.pest].name;
        const pestLatin = input.pest === 'healthy' ? 'Oryza sativa' : PEST_META[input.pest].latin;
        const conf = input.boxes.length ? Math.max(...input.boxes.map((b) => b.confidence)) : 0.98;
        try {
          const res = await fetch('/api/v1/deepseek/long_report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              plot_name: plot.name,
              variety: plot.variety,
              stage: plot.stage,
              area_mu: plot.areaMu,
              pest_name: pestName,
              pest_latin: pestLatin,
              confidence: conf,
              temperature: env?.temperature ?? 27.4,
              humidity: env?.humidity ?? 91.2,
              soil_moisture: env?.soilMoisture ?? 74.8,
              complaint: input.complaint,
              base_url: deepseekConfig.baseUrl,
              api_key: deepseekConfig.apiKey,
              model: deepseekConfig.model,
            }),
          });
          if (!res.ok) return null;
          const data = await res.json();
          if (!data?.report_markdown) return null;
          return {
            model: data.model as string,
            provider: data.provider as string,
            elapsedMs: Number(data.elapsed_ms ?? 0),
            reasoningContent: String(data.reasoning_content ?? ''),
            markdownBody: String(data.report_markdown),
            totalTokens: Number(data.usage?.total_tokens ?? 0),
          };
        } catch {
          return null;
        }
      };

      const dsPromise = tryDeepSeek();

      // 后台阶段进度推进（若真实 DeepSeek 还在生成，会在 88% 等待其返回后落盘）
      const stageTimings = [900, 2000, 3200, 4500];
      stageTimings.forEach((ms, idx) => {
        const t = window.setTimeout(() => {
          const nextStage = idx + 1;
          setTasks((prev) =>
            prev.map((item) =>
              item.id === id && item.status === 'running'
                ? {
                    ...item,
                    stageIndex: nextStage,
                    progress: Math.min(88, (nextStage + 1) * 18),
                    stageText:
                      nextStage === 4 && deepseekConfig.enabled
                        ? `正在等待 DeepSeek (${deepseekConfig.model}) 生成报告…`
                        : AGENT_PIPELINE_STAGES[nextStage].detail,
                  }
                : item,
            ),
          );
        }, ms);
        timersRef.current.push(t);
      });

      // 保证最少 5.6 秒流畅展示进度，同时等待 DeepSeek（若有配置）真实返回
      const minDelay = new Promise<void>((resolve) => {
        const t = window.setTimeout(resolve, 5600);
        timersRef.current.push(t);
      });

      Promise.all([minDelay, dsPromise]).then(([, dsResult]) => {
        const baseReport = generateLongAgentReport({
          plotId: input.plotId,
          pest: input.pest,
          boxes: input.boxes,
          complaint: input.complaint,
          imageUrl: input.imageUrl,
          engineLabel: dsResult
            ? `${dsResult.provider} (${dsResult.model}) 在线会诊`
            : '离线会诊',
        });

        const finalReport: LongAgentReport = dsResult
          ? {
              ...baseReport,
              wordCount: dsResult.markdownBody.length,
              readingMinutes: Math.max(4, Math.round(dsResult.markdownBody.length / 420)),
              deepseekOutput: dsResult,
            }
          : baseReport;

        setTasks((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  title: `${finalReport.plot.name} ${finalReport.primaryName}${dsResult ? ' (DeepSeek)' : '会诊报告'}`,
                  status: 'completed',
                  progress: 100,
                  stageIndex: AGENT_PIPELINE_STAGES.length - 1,
                  stageText: dsResult
                    ? `DeepSeek (${dsResult.model}) 已生成报告，共 ${finalReport.wordCount} 字`
                    : `报告已完成（约 ${finalReport.wordCount} 字 6 章节）`,
                  report: finalReport,
                }
              : item,
          ),
        );

        notification.success({
          message: dsResult
            ? `DeepSeek (${dsResult.model}) 报告已完成`
            : '诊断报告已生成',
          description: `《${finalReport.title}》（约 ${finalReport.wordCount} 字）已完成，可在会诊记录中查看。`,
          placement: 'bottomRight',
          duration: 5,
        });
      });

      return draftTask;
    },
    [deepseekConfig, notification],
  );

  const openReportByTaskId = useCallback(
    (taskId: string) => {
      const found = tasks.find((t) => t.id === taskId);
      if (found?.report) {
        setActiveReport(found.report);
      }
    },
    [tasks],
  );

  const openReportDirect = useCallback((report: LongAgentReport) => {
    setActiveReport(report);
  }, []);

  const closeReport = useCallback(() => {
    setActiveReport(null);
  }, []);

  const value = useMemo<EngineModeContextValue>(
    () => ({
      engineMode,
      setEngineMode,
      toggleEngineMode,
      inferenceRoute,
      setInferenceRoute,
      browserOnline,
      deepseekConfig,
      setDeepSeekConfig,
      tasks,
      runningCount: tasks.filter((t) => t.status === 'running' || t.status === 'queued').length,
      completedCount: tasks.filter((t) => t.status === 'completed').length,
      enqueueAgentTask,
      activeReport,
      openReportByTaskId,
      openReportDirect,
      closeReport,
      dockExpanded,
      setDockExpanded,
    }),
    [
      engineMode,
      setEngineMode,
      toggleEngineMode,
      inferenceRoute,
      setInferenceRoute,
      browserOnline,
      deepseekConfig,
      setDeepSeekConfig,
      tasks,
      enqueueAgentTask,
      activeReport,
      openReportByTaskId,
      openReportDirect,
      closeReport,
      dockExpanded,
    ],
  );

  return <EngineModeContext.Provider value={value}>{children}</EngineModeContext.Provider>;
}

export function useEngineMode() {
  const ctx = useContext(EngineModeContext);
  if (!ctx) throw new Error('useEngineMode must be used inside EngineModeProvider');
  return ctx;
}
