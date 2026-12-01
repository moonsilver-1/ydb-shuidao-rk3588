import { Activity, Bot, Cpu, Layers, Radio, Zap } from 'lucide-react';
import { useEngineMode } from '@/context/EngineModeContext';

export type OutputResult = {
  top1_class_cn: string | null;
  top1_confidence: number | null;
  inference_ms?: number;
  device?: string;
  detected?: boolean;
};

export type OutputSource = '电脑摄像头' | '叶片样本';
export type OutputLine = { time: number; source: OutputSource; result: OutputResult | null };

function summary(line: OutputLine): string {
  if (!line.result) return '识别请求失败';
  return line.result.detected === false ? '未检测到水稻叶片' : line.result.top1_class_cn ?? '未返回类别';
}

const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export default function InferenceOutput({
  lines,
  model,
  device,
  active,
  offline,
}: {
  lines: OutputLine[];
  model?: string;
  device?: string;
  active: boolean;
  offline: boolean;
}) {
  const { inferenceRoute } = useEngineMode();
  const current = active ? lines[0] : undefined;
  const result = current?.result;
  const isHealthy = result?.top1_class_cn?.includes('健康');
  const isAlert = Boolean(result && result.detected !== false && !isHealthy);

  const stage = !current
    ? offline
      ? '连接中断'
      : active
        ? '等待结果'
        : '待采集'
    : !result
      ? '识别失败'
      : result.detected === false
        ? '叶片筛查 · 跳过分类'
        : '模型分类完成';

  const routeBadge =
    inferenceRoute === 'online_agent'
      ? { icon: Bot, text: '在线·Agent深度', cls: 'route-agent' }
      : inferenceRoute === 'offline_fusion'
        ? { icon: Layers, text: '离线·融合协同', cls: 'route-online' }
        : { icon: Zap, text: '离线·YOLO直推', cls: 'route-yolo' };

  const RouteIcon = routeBadge.icon;

  return (
    <aside className="inference-output" aria-label="推理与实时输出">
      <div className="inference-top">
        <h2>
          <Activity size={19} />
          实时推理输出
        </h2>
        <span className={`inference-route-tag ${routeBadge.cls}`}>
          <RouteIcon size={12} />
          {routeBadge.text}
        </span>
      </div>

      <div className={`inference-current ${isAlert ? 'is-alert' : isHealthy ? 'is-healthy' : ''}`}>
        <div className="inference-stage-row">
          <span className={`inference-stage-dot ${active && !offline ? 'live' : ''}`} />
          <span>{stage}</span>
          {current && <em className="inference-source-chip">{current.source}</em>}
        </div>
        <strong>{current ? summary(current) : '—'}</strong>
        <div className="inference-metrics">
          <div className="inference-metric-tile">
            <small>置信度</small>
            <b className="num">
              {result?.top1_confidence == null ? '—' : (result.top1_confidence * 100).toFixed(1) + '%'}
            </b>
          </div>
          <div className="inference-metric-tile">
            <small>模型耗时</small>
            <b className="num">
              {result?.inference_ms == null ? '—' : result.inference_ms + ' ms'}
            </b>
          </div>
        </div>
      </div>

      <div className="inference-engine">
        <div className="inference-engine-row">
          <Cpu size={14} />
          <b>{result?.device || device || '等待推理设备'}</b>
        </div>
        <span className="num">{model && model !== 'none' ? model : '等待加载权重'}</span>
      </div>

      <h3>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Radio size={13} />
          最近输出
        </span>
        <small>接收时间</small>
      </h3>
      {lines.length ? (
        <ol>
          {lines.map((line) => (
            <li key={line.time}>
              <time dateTime={new Date(line.time).toISOString()}>{clock.format(line.time)}</time>
              <span className="line-result">{summary(line)}</span>
              <em className="line-src">{line.source === '电脑摄像头' ? '摄像头' : '样本'}</em>
            </li>
          ))}
        </ol>
      ) : (
        <p className="inference-empty">等待第一条实时推理输出…</p>
      )}
    </aside>
  );
}
