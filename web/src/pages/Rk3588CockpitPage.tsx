import FarmWeather from '@/components/FarmWeather';
import InferenceOutput, { type OutputLine, type OutputResult, type OutputSource } from '@/components/InferenceOutput';
import BoardSampleMonitor from '@/components/BoardSampleMonitor';
import InferenceModeMatrix from '@/components/InferenceModeMatrix';
import { useEngineMode } from '@/context/EngineModeContext';
import { useNavigate } from 'react-router-dom';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as AntApp, Button, Card, Col, Empty, Progress, Row, Space } from 'antd';
import {
  Activity,
  Camera,
  ArrowUpRight,
  ScanLine,
  CheckCircle2,
  Copy,
  Cpu,
  Gauge,
  HardDrive,
  Maximize2,
  Minimize2,
  Radio,
  ShieldAlert,
  Thermometer,
  Zap,
} from 'lucide-react';
import { DEMO_SAMPLES } from '@/data/demoSamples';
import type { PestKey } from '@/types/domain';

const ReactECharts = lazy(() => import('echarts-for-react'));

interface TelemetryData {
  is_real_hardware: boolean;
  npu_sysfs_live: boolean;
  board_model: string;
  arch: string;
  os: string;
  lan_ip: string;
  port: number;
  npu: {
    cores_pct: number[];
    avg_pct: number | null;
    freq_mhz: number | null;
    tops: number | null;
    temp_c: number | null;
  };
  cpu: {
    usage_pct: number | null;
    cores: number;
    topology: string;
    temp_c: number | null;
  };
  memory: {
    used_gb: number | null;
    total_gb: number | null;
    usage_pct: number | null;
  };
  uptime_hours: number | null;
  inference_engine: {
    backend: string;
    device: string;
    model_file: string;
    has_rknn_model: boolean;
    has_onnx_model: boolean;
    has_pt_model: boolean;
    npu_accelerated: boolean;
  };
}

interface BenchmarkResult {
  runs: number;
  avg_ms: number;
  min_ms: number;
  max_ms: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  fps: number;
  latencies: number[];
  engine: {
    backend: string;
    device: string;
    model_file: string;
  };
}

interface LiveCameraPrediction {
  status: 'detected';
  pest: PestKey | 'healthy';
  label: string;
  confidence: number;
  inferenceMs: number;
  backend: string;
  frame: Blob;
}

type LiveCameraResult = LiveCameraPrediction | { status: 'no_target' | 'unavailable' };

const CAMERA_PESTS: Partial<Record<string, PestKey | 'healthy'>> = {
  leaf_blast: 'rice_blast',
  brown_spot: 'brown_spot',
  bacterial_leaf_streak: 'bacterial_streak',
  healthy: 'healthy',
};

type DisplayFrame = {
  image: string;
  result: { detected: boolean; top1_class_cn: string | null; top1_confidence: number | null; device?: string; inference_ms?: number };
};

function releaseDisplay(session: string) {
  void fetch('/api/v1/rk3588/display_session', { method: 'DELETE', headers: { 'X-Display-Session': session }, keepalive: true }).catch(() => undefined);
}

export default function Rk3588CockpitPage() {
  const navigate = useNavigate();
  const { message } = AntApp.useApp();
  const { enqueueAgentTask, setInferenceRoute } = useEngineMode();
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [waveHistory, setWaveHistory] = useState<
    { t: string; npu: number | null; cpu: number | null; temp: number | null }[]
  >([]);
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchmark, setBenchmark] = useState<BenchmarkResult | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 摄像头与样本轮播状态
  const isBoardDisplay = new URLSearchParams(window.location.search).get('display') === '1';
  const sampleView = isBoardDisplay && new URLSearchParams(window.location.search).get('input') === 'samples';
  const [outputLines, setOutputLines] = useState<OutputLine[]>([]);
  const recordOutput = useCallback((source: OutputSource, result: OutputResult | null) => {
    const line = { time: Date.now(), source, result };
    setOutputLines(previous => [line, ...previous.filter(item => item.source === source).slice(0, 2)]);
  }, []);
  const publishToBoard = !isBoardDisplay && (telemetry?.is_real_hardware || new URLSearchParams(window.location.search).get('source') === 'pc');
  const cameraButtonLabel = publishToBoard ? '开启电脑摄像头并投屏' : '开启电脑摄像头';
  const displaySession = useRef<string | null>(null);
  const [displayFrame, setDisplayFrame] = useState<DisplayFrame | null>(null);
  const [displayOffline, setDisplayOffline] = useState(false);
  const [cameraMode, setCameraMode] = useState<'off' | 'live' | 'samples'>(sampleView ? 'samples' : 'off');
  const [cameraResult, setCameraResult] = useState<LiveCameraResult | null>(null);
  const camPred = cameraResult?.status === 'detected' ? cameraResult : null;
  const cameraStatus = cameraResult?.status === 'no_target'
    ? '未检测到水稻叶片'
    : cameraResult?.status === 'unavailable' ? '识别暂不可用' : '等待摄像头画面';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraGuideRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 1400);
      try {
        const res = await fetch('/api/v1/rk3588/telemetry', { signal: controller.signal });
        if (!res.ok) throw new Error('Telemetry unavailable');
        const data = (await res.json()) as TelemetryData;
        if (!alive) return;
        setTelemetry(data);
        setWaveHistory((prev) => [
          ...prev.slice(-17),
          {
            t: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
            npu: data.npu.avg_pct,
            cpu: data.cpu.usage_pct,
            temp: data.npu.temp_c,
          },
        ]);
      } catch {
        if (alive) {
          setTelemetry(null);
          setWaveHistory([]);
        }
      } finally {
        window.clearTimeout(timer);
      }
    };
    void poll();
    const timer = window.setInterval(poll, 2000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isBoardDisplay || sampleView) { setDisplayFrame(null); return; }
    let lastImage: string | undefined;
    let active = true;
    let timer = 0;
    let controller: AbortController;
    async function poll() {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 2000);
      try {
        const response = await fetch('/api/v1/rk3588/display_frame', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error();
        const frame: DisplayFrame | null = await response.json();
        if (active) {
          setDisplayFrame(frame);
          setDisplayOffline(false);
          if (frame) {
            setCameraMode('off');
            if (frame.image !== lastImage) recordOutput('电脑摄像头', frame.result);
          }
          lastImage = frame?.image;
        }
      } catch {
        if (active) { setDisplayFrame(null); setDisplayOffline(true); }
      } finally {
        window.clearTimeout(timeout);
        if (active) timer = window.setTimeout(poll, 650);
      }
    }
    void poll();
    return () => { active = false; controller?.abort(); window.clearTimeout(timer); };
  }, [isBoardDisplay, sampleView, recordOutput]);

  const requestId = useRef(0);
  const [connecting, setConnecting] = useState(false);
  const stopCamera = useCallback(() => {
    requestId.current++;
    if (displaySession.current) releaseDisplay(displaySession.current);
    displaySession.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setConnecting(false);
    setCameraMode('off');
    setCameraResult(null);
  }, []);

  useEffect(() => {
    if (isBoardDisplay) return;
    window.addEventListener('pagehide', stopCamera);
    return () => { window.removeEventListener('pagehide', stopCamera); stopCamera(); };
  }, [stopCamera, isBoardDisplay]);

  const startLiveCamera = async () => {
    const id = ++requestId.current;
    let stream: MediaStream | undefined;
    let session: string | null = null;
    setConnecting(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (id === requestId.current && publishToBoard) {
        const response = await fetch('/api/v1/rk3588/display_session', { method: 'POST' });
        if (!response.ok) throw new Error('投屏连接失败');
        session = (await response.json()).session;
      }
      if (id !== requestId.current) {
        stream.getTracks().forEach(track => track.stop());
        if (session) releaseDisplay(session);
        return;
      }
      displaySession.current = session;
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', stopCamera, { once: true });
      setOutputLines([]);
      setCameraMode('live');
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (id === requestId.current) {
        const cause = error instanceof DOMException ? error.name : '';
        const detail = cause === 'NotAllowedError' ? '请在电脑浏览器中允许使用摄像头'
          : cause === 'NotReadableError' ? '电脑摄像头正被占用，请关闭其他采集程序后重试'
          : cause === 'NotFoundError' ? '电脑未找到可用摄像头'
          : window.isSecureContext ? '采集未启动，请检查板端连接后重试' : '请从电脑的 localhost 或 HTTPS 入口开启摄像头';
        message.error(detail);
      }
    } finally {
      if (id === requestId.current) setConnecting(false);
    }
  };

  useEffect(() => {
    if (cameraMode === 'live' && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [cameraMode]);

  // 摄像头抽帧推理循环
  useEffect(() => {
    if (cameraMode !== 'live') return;

    const controller = new AbortController();
    const { signal } = controller;
    let inFlight = false;
    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const guide = cameraGuideRef.current;
      if (!video || !canvas || !guide || video.readyState < 2 || inFlight) return;
      const preview = video.getBoundingClientRect();
      const target = guide.getBoundingClientRect();
      if (!target.width || !video.videoWidth || !video.videoHeight) return;
      // Map the on-screen square back to the source video, including the object-fit: cover crop.
      const scale = Math.max(preview.width / video.videoWidth, preview.height / video.videoHeight);
      const left = (preview.width - video.videoWidth * scale) / 2;
      const top = (preview.height - video.videoHeight * scale) / 2;
      const sourceX = (target.left - preview.left - left) / scale;
      const sourceY = (target.top - preview.top - top) / scale;
      const sourceSize = target.width / scale;
      const captureSize = Math.min(640, Math.max(1, Math.round(sourceSize)));
      canvas.width = captureSize;
      canvas.height = captureSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      inFlight = true;
      try {
        ctx.drawImage(video, sourceX, sourceY, sourceSize, sourceSize, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
        if (!blob || signal.aborted) return;
        const form = new FormData();
        form.append('file', blob, 'live_cam.jpg');
        const headers = displaySession.current ? { 'X-Display-Session': displaySession.current } : undefined;
        const res = await fetch('/api/v1/rk3588/infer_frame', { method: 'POST', headers, body: form, signal });
        if (res.status === 409 && !signal.aborted) {
          stopCamera();
          message.info('投屏已切换到其他采集端');
          return;
        }
        if (!res.ok) throw new Error('Camera inference unavailable');
        const data = await res.json();
        if (signal.aborted) return;
        if (data.detected === false) {
          recordOutput('电脑摄像头', data);
          setCameraResult({ status: 'no_target' });
          return;
        }
        const pest = CAMERA_PESTS[data.top1_class];
        if (data.detected !== true || !pest) throw new Error('Invalid camera inference result');
        recordOutput('电脑摄像头', data);
        setCameraResult({
          status: 'detected',
          pest,
          label: data.top1_class_cn,
          confidence: data.top1_confidence,
          inferenceMs: data.inference_ms,
          backend: data.backend,
          frame: blob,
        });
      } catch {
        if (!signal.aborted) { recordOutput('电脑摄像头', null); setCameraResult({ status: 'unavailable' }); }
      } finally {
        inFlight = false;
      }
    }, 850);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [cameraMode]);

  const runLiveBenchmark = async () => {
    setBenchRunning(true);
    try {
      const res = await fetch('/api/v1/rk3588/benchmark?runs=20', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '基准测试未完成');
      setBenchmark(data as BenchmarkResult);
      message.success('基准测试完成');
    } catch (error) {
      message.error(error instanceof Error ? error.message : '基准测试未完成');
    } finally {
      setBenchRunning(false);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => undefined);
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => undefined);
    }
  };

  // ECharts 1：NPU & 温度实时波形
  const telemetryChartOption = useMemo(
    () => ({
      backgroundColor: 'transparent',
      grid: { top: 28, left: 38, right: 38, bottom: 24 },
      tooltip: { trigger: 'axis' },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: '#A7C7B8', fontSize: 11 },
        itemWidth: 12,
        itemHeight: 6,
      },
      xAxis: {
        type: 'category',
        data: waveHistory.map((d) => d.t),
        axisLine: { lineStyle: { color: 'rgba(167, 243, 208, 0.2)' } },
        axisLabel: { color: '#86AE9B', fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          min: 0,
          max: 100,
          axisLabel: { color: '#86AE9B', fontSize: 10, formatter: '{value}%' },
          splitLine: { lineStyle: { color: 'rgba(167, 243, 208, 0.08)', type: 'dashed' } },
        },
        {
          type: 'value',
          min: 30,
          max: 85,
          axisLabel: { color: '#F59E0B', fontSize: 10, formatter: '{value}℃' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'NPU 负载',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: waveHistory.map((d) => d.npu),
          lineStyle: { width: 2.5, color: '#34D399' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(52, 211, 153, 0.32)' },
                { offset: 1, color: 'rgba(52, 211, 153, 0.01)' },
              ],
            },
          },
        },
        {
          name: 'CPU 负载',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: waveHistory.map((d) => d.cpu),
          lineStyle: { width: 1.6, color: '#60A5FA', type: 'dashed' },
        },
        {
          name: 'NPU 温度',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.35,
          showSymbol: false,
          data: waveHistory.map((d) => d.temp),
          lineStyle: { width: 2, color: '#FBBF24' },
        },
      ],
    }),
    [waveHistory],
  );

  // ECharts 2：20 轮压测耗时柱状分布
  const benchChartOption = useMemo(
    () => benchmark && ({
      grid: { top: 24, left: 42, right: 14, bottom: 24 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${v} ms` },
      xAxis: {
        type: 'category',
        data: benchmark.latencies.map((_, i) => `#${i + 1}`),
        axisLabel: { color: '#6E8278', fontSize: 10 },
        axisLine: { lineStyle: { color: '#DCE7E1' } },
      },
      yAxis: {
        type: 'value',
        name: 'ms',
        nameTextStyle: { color: '#7C9086', fontSize: 10 },
        axisLabel: { color: '#6E8278', fontSize: 10 },
        splitLine: { lineStyle: { color: '#EEF3F0', type: 'dashed' } },
      },
      series: [
        {
          name: '单帧推理耗时',
          type: 'bar',
          barWidth: '58%',
          data: benchmark.latencies.map((v) => ({
            value: v,
            itemStyle: {
              color: v > benchmark.p95_ms ? '#F59E0B' : '#10B981',
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    }),
    [benchmark],
  );

  const hasTelemetry = waveHistory.some(({ npu, cpu, temp }) => npu != null || cpu != null || temp != null);
  const metric = (value: number | null | undefined, unit: string) => value == null ? '—' : value + unit;
  const entrySamples = ['sample-blast-1', 'sample-brown-1', 'sample-healthy-1'];
  const latestLatency = outputLines[0]?.result?.inference_ms ?? benchmark?.avg_ms ?? null;

  const triggerOnlineAgentFromCurrent = useCallback(() => {
    setInferenceRoute('online_agent');
    const latestLine = outputLines[0]?.result;
    const matchedSample =
      DEMO_SAMPLES.find(
        (s) =>
          (camPred && s.pest === camPred.pest) ||
          (latestLine?.top1_class_cn && s.title.includes(latestLine.top1_class_cn.slice(0, 2))),
      ) ?? DEMO_SAMPLES[0];
    const labelText = camPred?.label ?? latestLine?.top1_class_cn ?? matchedSample.title;
    enqueueAgentTask({
      plotId: matchedSample.plotId,
      pest: camPred?.pest ?? matchedSample.pest,
      boxes: matchedSample.boxes,
      complaint: `来自${isBoardDisplay ? 'RK3588 边缘监测屏' : '电脑监测工作台'}在线 Agent 深度解析请求：初筛识别为「${labelText}」，请结合实时微气候与植保知识库输出完整 6 章节诊断与防治长文档。`,
      imageUrl: matchedSample.imageUrl,
      title: `${isBoardDisplay ? '板端在线' : '工作台在线'} · ${labelText}Agent 深度长文档`,
    });
    message.info('已投递至在线 Agent 深度解析队列，正在生成 6 章节完整诊断长文档…');
  }, [camPred, enqueueAgentTask, isBoardDisplay, message, outputLines, setInferenceRoute]);

  return (
    <div>
      <section className="capture-title">
        <div>
          <span className="capture-eyebrow">
            {isBoardDisplay ? 'RK3588 EDGE REAL-TIME DISPLAY' : 'RICEGUARD · PC 全面监测控制台'}
          </span>
          <h1>{sampleView ? '稻影知微 · 样本推理' : isBoardDisplay ? '稻影知微 · 边缘监测屏' : '水稻现场监测工作台'}</h1>
          <p>{isBoardDisplay ? '浙江杭州 · RK3588 轻量实时推理屏' : '浙江杭州 · 摄像头实时采集、在线/离线双模推理与板端遥测'}</p>
        </div>
        <div className="capture-actions">
          {isBoardDisplay && <FarmWeather />}
          <span className="device-status"><i className={telemetry ? 'connected' : ''} />
            {telemetry?.is_real_hardware ? 'RK3588 已连接' : telemetry ? '推理服务已连接' : '正在连接推理服务'}
          </span>
          {!isBoardDisplay && !document.querySelector('meta[name="riceguard-access"][content="remote"]') &&
            <a className="output-link" href="/rk3588?display=1" target="_blank" rel="noreferrer">打开板端实时屏 ↗</a>}
          {!isBoardDisplay && <Button aria-label="复制监测页地址" title="复制监测页地址" icon={<Copy size={15} />}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(new URL('/rk3588', window.location.href).href);
                message.success('已复制监测页地址');
              } catch { message.error('请从浏览器地址栏复制页面地址'); }
            }} />}
          <Button aria-label={isFullscreen ? '退出全屏' : '进入全屏'} onClick={toggleFullscreen}
            icon={isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />} />
        </div>
      </section>

      {/* 在线推理（Agent 深度解析）vs 离线推理（不需要网络：YOLO 直接推理 + 视觉融合与 DeepSeek 离线协同） */}
      <InferenceModeMatrix
        variant={isBoardDisplay ? 'board' : 'pc'}
        activeModel={telemetry?.inference_engine.model_file}
        activeDevice={telemetry?.inference_engine.device}
        lastLatencyMs={latestLatency}
        onOpenConsult={() => navigate('/consult')}
        onOpenFusion={() => navigate('/identify')}
        onRunYolo={() => {
          setOutputLines([]);
          setCameraMode('samples');
        }}
        onTriggerAgent={triggerOnlineAgentFromCurrent}
      />

      <Row gutter={[16, 16]} className="capture-grid">
        <Col xs={24} lg={16}>
          <Card
            size="small"
            style={{ height: '100%' }}
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Radio size={15} color="#0F7A52" />
                {cameraMode === 'samples' && !displayFrame ? '板端样本识别' : isBoardDisplay ? '电脑摄像头 · 板端推理' : '摄像头实时监测'}
              </span>
            }
            extra={
              <Space size={6}>
                {isBoardDisplay && !sampleView && !displayFrame && (
                  <Button size="small" onClick={() => { setOutputLines([]); setCameraMode(cameraMode === 'samples' ? 'off' : 'samples'); }}>
                    {cameraMode === 'samples' ? '返回等待摄像头' : '运行板端样本'}
                  </Button>
                )}
                {!isBoardDisplay && cameraMode === 'samples' && <Button size="small" disabled={!telemetry && !publishToBoard} loading={connecting} onClick={startLiveCamera}>{cameraButtonLabel}</Button>}
                {!isBoardDisplay && cameraMode !== 'off' && (
                  <Button size="small" danger onClick={stopCamera}>
                    {cameraMode === 'samples' ? '停止轮播' : '停止采集'}
                  </Button>
                )}
              </Space>
            }
          >
            <div className="capture-viewport"
              style={{
                position: 'relative',
                height: 'clamp(310px, 42vh, 438px)',
                borderRadius: 13,
                overflow: 'hidden',
                background: '#081611',
                border: '1px solid rgba(52, 211, 153, 0.28)',
              }}
            >
              {displayFrame ? (
                <div className="board-sample">
                  <img src={'data:image/jpeg;base64,' + displayFrame.image} alt="电脑摄像头监测框画面" />
                  <span className="board-source">电脑摄像头 · 监测框</span>
                  <div className="board-reading" role="status">
                    <div><Activity size={20} /><strong>{displayFrame.result.detected ? displayFrame.result.top1_class_cn : '未检测到水稻叶片'}</strong></div>
                    {displayFrame.result.detected && <p>{displayFrame.result.device}　·　{displayFrame.result.inference_ms} ms　·　置信度 {((displayFrame.result.top1_confidence ?? 0) * 100).toFixed(1)}%</p>}
                  </div>
                </div>
              ) : isBoardDisplay && cameraMode !== 'samples' ? (
                <div className="edge-waiting" role="status">
                  <Camera size={40} strokeWidth={1.5} color="#34D399" />
                  <strong>{displayOffline ? '正在重连板端服务' : '等待电脑摄像头画面接入'}</strong>
                  <span>可在电脑工作台点击“开启电脑摄像头并投屏”，或点右上角“运行板端样本”体验离线 YOLO 直推</span>
                </div>
              ) : cameraMode === 'live' ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <canvas ref={canvasRef} style={{ display: 'none' }} />
                  <div
                    ref={cameraGuideRef}
                    role="img"
                    aria-label="摄像头监测框"
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: '46%',
                      width: 'min(64%, 164px)',
                      aspectRatio: '1',
                      transform: 'translate(-50%, -50%)',
                      boxSizing: 'border-box',
                      border: `2px solid ${camPred ? '#34D399' : '#D1FAE5'}`,
                      borderRadius: 12,
                      boxShadow: '0 0 0 1000px rgba(3, 15, 11, 0.36)',
                      overflow: 'hidden',
                      pointerEvents: 'none',
                    }}
                  >
                    <div className="rg-scan-beam" />
                    <div style={{ position: 'relative', zIndex: 13, padding: '4px 6px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: '#ECFDF5', background: 'rgba(8, 22, 16, 0.78)' }}>
                      将稻叶放入框内
                    </div>
                  </div>
                </>
              ) : cameraMode === 'samples' ? (
                <BoardSampleMonitor onOutput={recordOutput} />
              ) : (
                <div
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 20,
                    textAlign: 'center',
                    color: '#D1FAE5',
                    background:
                      "linear-gradient(90deg,rgba(7,28,21,.85),rgba(7,28,21,.43)), url('/demo-images/healthy_2.jpg') center / cover",
                  }}
                >
                  <Camera size={38} color="#34D399" style={{ marginBottom: 10 }} />
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: '#FFFFFF', marginBottom: 6 }}>
                    摄像头待采集
                  </div>
                  <div style={{ fontSize: 12, color: 'rgba(209, 250, 229, 0.72)', maxWidth: 340, lineHeight: 1.65, marginBottom: 14 }}>
                    稻叶或手机上的叶片照片均可放入监测框。
                  </div>
                  <Space>
                    <Button
                      type="primary"
                      icon={<Camera size={14} />}
                      loading={connecting}
                      disabled={!telemetry && !publishToBoard}
                      onClick={startLiveCamera}
                      style={{ background: '#0F7A52', border: 'none', fontWeight: 600 }}
                    >
                      {cameraButtonLabel}
                    </Button>
                    <Button
                      disabled={connecting} onClick={() => { setOutputLines([]); setCameraMode('samples'); }}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        borderColor: 'rgba(255,255,255,0.2)',
                        color: '#ECFDF5',
                      }}
                    >
                      运行样本识别
                    </Button>
                  </Space>
                </div>
              )}

              {/* 实时叠加瞄准框与识别结论 */}
              {cameraMode === 'live' && (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      right: 10,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 999,
                        background: 'rgba(8, 22, 16, 0.84)',
                        border: '1px solid rgba(52, 211, 153, 0.45)',
                        color: '#6EE7B7',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      <span className="rg-pulse-dot" style={{ background: '#34D399' }} />
                      实时摄像头
                    </span>
                    {camPred && (
                      <span
                        className="num"
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          background: 'rgba(16, 185, 129, 0.26)',
                          border: '1px solid #34D399',
                          color: '#FFFFFF',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        {camPred.inferenceMs} ms
                      </span>
                    )}
                  </div>

                  {cameraMode === 'live' && !camPred && (
                    <div
                      role="status"
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        left: 10,
                        right: 10,
                        padding: '10px 13px',
                        borderRadius: 11,
                        background: 'rgba(8, 22, 16, 0.86)',
                        color: '#D5E7DE',
                        fontSize: 13.5,
                        fontWeight: 600,
                      }}
                    >
                      {cameraStatus}
                    </div>
                  )}

                  {camPred && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        left: 10,
                        right: 10,
                        padding: '10px 13px',
                        borderRadius: 11,
                        background: 'rgba(8, 22, 16, 0.90)',
                        border: `1px solid ${camPred.pest === 'healthy' ? '#34D399' : '#FB7185'}`,
                        backdropFilter: 'blur(12px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {camPred.pest === 'healthy' ? (
                          <CheckCircle2 size={18} color="#34D399" />
                        ) : (
                          <ShieldAlert size={18} color="#FB7185" />
                        )}
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#FFFFFF' }}>
                            实时识别：{camPred.label}
                          </div>
                          <div className="num" style={{ fontSize: 11, color: '#A7F3D0' }}>
                            置信度 {(camPred.confidence * 100).toFixed(1)}% · {camPred.backend}
                          </div>
                        </div>
                      </div>
                      {!isBoardDisplay && <Button size="small" onClick={() => navigate('/consult', { state: {
                        image: new File([camPred.frame], '现场监测.jpg', { type: 'image/jpeg' }),
                        complaint: '请结合这张现场采集影像复核叶片情况。摄像头初筛结果为' + camPred.label + '。',
                      } })}>转专家会诊</Button>}
                    </div>
                  )}
                </>
              )}
            </div>

          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <InferenceOutput lines={outputLines} active={Boolean(displayFrame) || cameraMode !== 'off'}
            offline={displayOffline} device={telemetry?.inference_engine.device} model={telemetry?.inference_engine.model_file} />
        </Col>
      </Row>
      {!isBoardDisplay && <>
      <aside className="capture-samples capture-library">
            <div className="sample-panel-title"><ScanLine size={20} /><h2>叶片影像识别</h2></div>
            <p>选择田间样本，或上传照片进行融合分类。</p>
            <div className="sample-entry-list">
              {DEMO_SAMPLES.filter(sample => entrySamples.includes(sample.id)).map(sample =>
                <button key={sample.id} onClick={() => navigate('/identify?sample=' + sample.id)}>
                  <img src={sample.imageUrl} alt="" />
                  <span><strong>{sample.title.split(' · ')[0]}</strong><small>{sample.stage} · 田间样本</small></span>
                  <ArrowUpRight size={17} />
                </button>
              )}
            </div>
            <Space wrap><Button onClick={() => navigate('/identify')}>打开影像识别</Button>
              <Button href="/rk3588?display=1&input=samples" target="_blank" rel="noreferrer">运行板端样本推理 ↗</Button></Space>
          </aside>
      <Row style={{ marginTop: 16 }}>
        <Col xs={24} lg={24}>
          <div
            style={{
              borderRadius: 16,
              padding: 18,
              background: 'linear-gradient(155deg, #091B14 0%, #0E291F 60%, #0A1E16 100%)',
              border: '1px solid rgba(52, 211, 153, 0.22)',
              color: '#ECFDF5',
              boxShadow: '0 14px 32px -12px rgba(8, 23, 17, 0.42)',
              height: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14.5, fontWeight: 700, color: '#FFFFFF' }}>
                <Cpu size={17} color="#34D399" />
                硬件遥测
              </span>
              <span className="num" style={{ fontSize: 11.5, color: '#6EE7B7' }}>
                NPU 频率 {metric(telemetry?.npu.freq_mhz, ' MHz')} · 运行时长 {metric(telemetry?.uptime_hours, ' h')}
              </span>
            </div>

            {/* 3 个 NPU 核心独立负荷环 + 关键指标卡 */}
            <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
              {telemetry?.npu.cores_pct.slice(0, 3).map((pct, idx) => (
                <Col xs={8} key={idx}>
                  <div
                    style={{
                      borderRadius: 12,
                      padding: '10px 12px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(52, 211, 153, 0.18)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                      <span style={{ color: '#A7F3D0', fontWeight: 600 }}>NPU Core {idx}</span>
                      <span className="num" style={{ fontSize: 16, fontWeight: 800, color: '#FFFFFF' }}>
                        {pct}%
                      </span>
                    </div>
                    <Progress
                      percent={pct}
                      size="small"
                      showInfo={false}
                      strokeColor={{ from: '#10B981', to: '#34D399' }}
                      trailColor="rgba(255,255,255,0.1)"
                      style={{ margin: '6px 0 2px' }}
                    />
                  </div>
                </Col>
              ))}
            </Row>

            <Row gutter={[10, 10]} style={{ marginBottom: 12 }}>
              {[
                {
                  icon: <Activity size={14} color="#60A5FA" />,
                  label: 'CPU 负载',
                  val: metric(telemetry?.cpu.usage_pct, '%'),
                  sub: metric(telemetry?.cpu.cores, ' 核'),
                },
                {
                  icon: <Thermometer size={14} color="#FBBF24" />,
                  label: 'NPU / SoC 温度',
                  val: metric(telemetry?.npu.temp_c, '℃'),
                  sub: 'SoC ' + metric(telemetry?.cpu.temp_c, '℃'),
                },
                {
                  icon: <HardDrive size={14} color="#A78BFA" />,
                  label: '内存',
                  val: metric(telemetry?.memory.usage_pct, '%'),
                  sub: metric(telemetry?.memory.used_gb, ' GB') + ' / ' + metric(telemetry?.memory.total_gb, ' GB'),
                },
                {
                  icon: <Zap size={14} color="#34D399" />,
                  label: '推理引擎',
                  val: telemetry?.inference_engine.model_file === 'none' ? '—' : telemetry?.inference_engine.model_file ?? '—',
                  sub: telemetry?.inference_engine.model_file !== 'none' ? telemetry?.inference_engine.device : '未加载',
                },
              ].map((m) => (
                <Col xs={12} sm={6} key={m.label}>
                  <div
                    style={{
                      borderRadius: 10,
                      padding: '9px 11px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#9CC0AF' }}>
                      {m.icon}
                      {m.label}
                    </div>
                    <div className="num" style={{ fontSize: 15.5, fontWeight: 800, color: '#FFFFFF', marginTop: 4 }}>
                      {m.val}
                    </div>
                    <div style={{ fontSize: 10, color: 'rgba(209,250,229,0.55)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.sub}
                    </div>
                  </div>
                </Col>
              ))}
            </Row>

            {/* 实时滚动波形图 */}
            {hasTelemetry && <Suspense fallback={null}><ReactECharts option={telemetryChartOption} style={{ height: 188 }} notMerge /></Suspense>}
          </div>
        </Col>
      </Row>

      <Card
        size="small"
        style={{ marginTop: 14 }}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Gauge size={15} color="#0F7A52" />
            推理基准测试
          </span>
        }
        extra={
          <Button size="small" loading={benchRunning} onClick={runLiveBenchmark}>
            运行测试
          </Button>
        }
      >
        {benchmark && benchChartOption ? (
          <>
            <Row gutter={[10, 10]} style={{ marginBottom: 10 }}>
              {[
                ['平均延迟', benchmark.avg_ms + ' ms'],
                ['估算吞吐', benchmark.fps + ' FPS'],
                ['P95 延迟', benchmark.p95_ms + ' ms'],
                ['P99 延迟', benchmark.p99_ms + ' ms'],
              ].map(([label, value]) => (
                <Col xs={12} sm={6} key={label}>
                  <div style={{ padding: '8px 10px', borderRadius: 10, background: '#F6FAF7', border: '1px solid #E1ECE6', textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: '#61766C' }}>{label}</div>
                    <div className="num" style={{ fontWeight: 700, marginTop: 4 }}>{value}</div>
                  </div>
                </Col>
              ))}
            </Row>
            <Suspense fallback={null}><ReactECharts option={benchChartOption} style={{ height: 224 }} notMerge /></Suspense>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无测试结果" />
        )}
      </Card>
      </>}
    </div>
  );
}
