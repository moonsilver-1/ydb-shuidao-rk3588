import { ArrowUpRight, Bot, Cpu, FileText, Layers, Loader2, Sparkles, Wifi, WifiOff, Zap } from 'lucide-react';
import { useEngineMode, type InferenceRouteMode } from '@/context/EngineModeContext';

interface InferenceModeMatrixProps {
  variant: 'pc' | 'board';
  activeModel?: string;
  activeDevice?: string;
  lastLatencyMs?: number | null;
  onSelectMode?: (mode: InferenceRouteMode) => void;
  onTriggerAgent?: () => void;
  onOpenConsult?: () => void;
  onRunYolo?: () => void;
  onOpenFusion?: () => void;
}

/**
 * 在线 / 离线双模三路推理架构展示矩阵：
 * - 方式一 · 在线推理（联网协同）：
 *     在线 · Agent 深度解析（四专家多轮推理 + 在线大模型协同 -> 6 章节完整诊断长文档）
 * - 方式二 · 离线推理（不需要网络 · 边缘自治双路径）：
 *     1) 离线 · YOLO 模型直接推理（RK3588 本地轻量模型毫秒级直接推理）
 *     2) 离线 · 本地视觉融合 + DeepSeek 离线协同（断网无需公网：YOLOv8n+YOLO26n 本地融合 + 本地离线 DeepSeek 协同）
 */
export default function InferenceModeMatrix({
  variant,
  activeModel,
  activeDevice,
  lastLatencyMs,
  onSelectMode,
  onTriggerAgent,
  onOpenConsult,
  onRunYolo,
  onOpenFusion,
}: InferenceModeMatrixProps) {
  const {
    inferenceRoute,
    setInferenceRoute,
    browserOnline,
    tasks,
    runningCount,
    completedCount,
    openReportByTaskId,
  } = useEngineMode();

  const latestCompleted = tasks.find((t) => t.status === 'completed' && t.report);
  const runningTask = tasks.find((t) => t.status === 'running');

  const handleSelect = (mode: InferenceRouteMode) => {
    setInferenceRoute(mode);
    onSelectMode?.(mode);
  };

  const isOnlineAgent = inferenceRoute === 'online_agent';
  const isOfflineYolo = inferenceRoute === 'offline_yolo';
  const isOfflineFusion = inferenceRoute === 'offline_fusion';

  // ==================== RK3588 板端轻量实时监测屏版本 ====================
  if (variant === 'board') {
    return (
      <section className="edge-mode-strip" aria-label="板端推理模式切换">
        {/* 左侧：在线推理 -> Agent 深度解析 */}
        <div className={`edge-mode-group ${isOnlineAgent ? 'is-active' : ''}`}>
          <div className="edge-group-label">
            <Wifi size={13} />
            <span>在线推理 · 联网协同</span>
            <em className={browserOnline ? 'ok' : 'warn'}>{browserOnline ? '网络在线' : '弱网/离线'}</em>
          </div>
          <div className={`edge-route-pill edge-agent-pill ${isOnlineAgent ? 'active-agent' : ''}`}>
            <button
              type="button"
              className="edge-agent-main"
              onClick={() => handleSelect('online_agent')}
            >
              <span className="pill-head">
                {runningCount > 0 ? <Loader2 size={14} className="rg-spin" /> : <Bot size={14} />}
                <strong>在线 · Agent 深度解析</strong>
                {isOnlineAgent && <i className="pill-badge gold">当前</i>}
              </span>
              <span className="pill-sub">
                {runningTask
                  ? `后台解析 ${runningTask.progress}% · 四专家深度推理中`
                  : `四专家在线长文档 · ${completedCount} 份已就绪`}
              </span>
            </button>
            <div className="edge-agent-actions">
              {onTriggerAgent && (
                <button type="button" className="edge-mini-btn" onClick={onTriggerAgent}>
                  解析当前帧
                </button>
              )}
              {latestCompleted && (
                <button
                  type="button"
                  className="edge-mini-btn ghost"
                  onClick={() => openReportByTaskId(latestCompleted.id)}
                >
                  <FileText size={12} />
                  看报告
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 右侧：离线推理（不需要网络 · YOLO 直接推理 + 本地视觉融合与 DeepSeek 离线协同） */}
        <div className={`edge-mode-group edge-mode-offline ${!isOnlineAgent ? 'is-active' : ''}`}>
          <div className="edge-group-label">
            <WifiOff size={13} />
            <span>离线推理 · 无需网络（边缘双路并行）</span>
            <em className="edge-chip">断网可用</em>
          </div>
          <div className="edge-offline-pair">
            <button
              type="button"
              className={`edge-route-pill ${isOfflineYolo ? 'active-yolo' : ''}`}
              onClick={() => {
                handleSelect('offline_yolo');
                onRunYolo?.();
              }}
            >
              <span className="pill-head">
                <Zap size={14} />
                <strong>离线 · YOLO 直接推理</strong>
                {isOfflineYolo && <i className="pill-badge">当前</i>}
              </span>
              <span className="pill-sub num">
                {activeModel && activeModel !== 'none' ? activeModel : 'YOLOv8 / RKNN INT8'}
                {lastLatencyMs != null ? ` · ${lastLatencyMs} ms` : ' · 无需网络毫秒直出'}
              </span>
            </button>

            <button
              type="button"
              className={`edge-route-pill ${isOfflineFusion ? 'active-online' : ''}`}
              onClick={() => {
                handleSelect('offline_fusion');
                onOpenFusion?.();
              }}
            >
              <span className="pill-head">
                <Layers size={14} />
                <strong>离线 · 视觉融合 + DeepSeek 本地协同</strong>
                {isOfflineFusion && <i className="pill-badge">当前</i>}
              </span>
              <span className="pill-sub">
                无需网络 · 本地 YOLOv8n+YOLO26n 融合 + 板端离线 DeepSeek
              </span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // ==================== PC 全面主页版本 ====================
  return (
    <section className="mode-matrix-pc" aria-label="推理方式总览">
      <div className="mode-matrix-head">
        <div>
          <span className="mode-eyebrow">
            <Sparkles size={13} />
            DUAL-MODE INFERENCE ARCHITECTURE
          </span>
          <h2>在线 / 离线双模推理中枢</h2>
        </div>
        <div className="mode-status-summary">
          <span className={`mode-net-pill ${browserOnline ? 'online' : 'offline'}`}>
            <i />
            {browserOnline ? '网络连接正常' : '当前处于离线状态'}
          </span>
          <span className="mode-active-readout">
            当前激活：
            <strong>
              {isOnlineAgent
                ? '在线推理 · Agent 深度解析'
                : isOfflineYolo
                  ? '离线推理 · YOLO 模型直出（无网）'
                  : '离线推理 · 本地视觉融合 + DeepSeek 协同（无网）'}
            </strong>
          </span>
        </div>
      </div>

      <div className="mode-matrix-grid">
        {/* 左侧主域：在线推理 -> Agent 深度解析 */}
        <article
          className={`mode-domain mode-domain-online ${isOnlineAgent ? 'selected' : ''}`}
          onClick={() => handleSelect('online_agent')}
        >
          <div className="domain-top">
            <span className="domain-tag online">
              <Wifi size={13} />
              方式一 · 在线推理（联网协同）
            </span>
            {isOnlineAgent && <span className="domain-active-chip online">已启用</span>}
          </div>

          <div className="domain-body">
            <div className="domain-icon agent-online">
              {runningCount > 0 ? <Loader2 size={21} className="rg-spin" /> : <Bot size={21} />}
            </div>
            <div>
              <h3>在线 · Agent 深度解析</h3>
              <p>
                联网环境下调度病虫害证据官 → 鉴别诊断官 → 植保专家 → 田间管理官四专家异步会诊，结合在线实时气象输出 6 章节完整农艺诊断与 14 天防治长文档。
              </p>
            </div>
          </div>

          <div className="domain-meta">
            <span>四专家多轮对抗推理</span>
            <span>6 章节长文档输出</span>
            <span>{runningTask ? `后台解析 ${runningTask.progress}%` : `${completedCount} 份长文就绪`}</span>
          </div>

          <div className="domain-footer">
            {onTriggerAgent && (
              <button
                type="button"
                className="domain-action-btn agent"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect('online_agent');
                  onTriggerAgent();
                }}
              >
                启动 Agent 后台解析
              </button>
            )}
            {latestCompleted && (
              <button
                type="button"
                className="domain-action-btn ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  openReportByTaskId(latestCompleted.id);
                }}
              >
                <FileText size={14} />
                阅读长文
              </button>
            )}
            {onOpenConsult && (
              <button
                type="button"
                className="domain-action-btn online"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect('online_agent');
                  onOpenConsult();
                }}
              >
                专家会诊
                <ArrowUpRight size={14} />
              </button>
            )}
          </div>
        </article>

        {/* 右侧主域：离线推理（不需要网络 · YOLO 直接推理 + 本地视觉融合与 DeepSeek 离线协同） */}
        <article className={`mode-domain mode-domain-offline ${!isOnlineAgent ? 'selected' : ''}`}>
          <div className="domain-top">
            <span className="domain-tag offline">
              <WifiOff size={13} />
              方式二 · 离线推理（不需要网络 · 双路径）
            </span>
            {!isOnlineAgent && <span className="domain-active-chip offline">离线无网生效中</span>}
          </div>

          <div className="offline-subcards">
            {/* 离线路径 1：YOLO 模型直接推理 */}
            <div
              role="button"
              tabIndex={0}
              className={`offline-subcard yolo ${isOfflineYolo ? 'active' : ''}`}
              onClick={() => handleSelect('offline_yolo')}
              onKeyDown={(e) => e.key === 'Enter' && handleSelect('offline_yolo')}
            >
              <div className="subcard-head">
                <span className="subcard-icon yolo">
                  <Zap size={16} />
                </span>
                <div className="subcard-title-wrap">
                  <h4>离线 · YOLO 模型直接推理</h4>
                  <small className="num">
                    <Cpu size={11} />
                    {activeDevice || 'RK3588 NPU / ONNX'} ·{' '}
                    {activeModel && activeModel !== 'none' ? activeModel : 'best_cls.onnx'}
                  </small>
                </div>
                {isOfflineYolo && <span className="subcard-active-dot yolo">运行中</span>}
              </div>
              <p>
                不需要网络，直接调用板端轻量 YOLO 权重完成叶片病害毫秒级分类与置信度输出，适用于大田实时巡检与摄像头直采。
              </p>
              <div className="subcard-foot">
                <span className="num metric-pill">
                  {lastLatencyMs != null ? `实测 ${lastLatencyMs} ms` : '无网毫秒直出'}
                </span>
                {onRunYolo && (
                  <button
                    type="button"
                    className="subcard-link yolo"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect('offline_yolo');
                      onRunYolo();
                    }}
                  >
                    启动 YOLO 识别
                    <ArrowUpRight size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* 离线路径 2：本地视觉融合 + DeepSeek 离线协同（不需要网络） */}
            <div
              role="button"
              tabIndex={0}
              className={`offline-subcard fusion ${isOfflineFusion ? 'active' : ''}`}
              onClick={() => handleSelect('offline_fusion')}
              onKeyDown={(e) => e.key === 'Enter' && handleSelect('offline_fusion')}
            >
              <div className="subcard-head">
                <span className="subcard-icon fusion">
                  <Layers size={16} />
                </span>
                <div className="subcard-title-wrap">
                  <h4>离线 · 视觉融合 + DeepSeek 离线协同</h4>
                  <small>无需网络 · YOLOv8n+YOLO26n + 本地 DeepSeek</small>
                </div>
                {isOfflineFusion && <span className="subcard-active-dot fusion">已选定</span>}
              </div>
              <p>
                完全不需要网络：在本地同步运行双模型视觉融合识别与板端离线 DeepSeek（Ollama / RKLLM），断网大田下依旧输出高精度融合研判与防治建议。
              </p>
              <div className="subcard-foot">
                <span className="metric-pill fusion">零公网依赖 · 双模融合</span>
                {onOpenFusion && (
                  <button
                    type="button"
                    className="subcard-link fusion"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect('offline_fusion');
                      onOpenFusion();
                    }}
                  >
                    打开融合识别
                    <ArrowUpRight size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
