import { Radio } from 'lucide-react';

export type OutputResult = {
  top1_class?: string;
  sourceImage?: string;
  top1_class_cn: string | null;
  top1_confidence: number | null;
  inference_ms?: number;
  device?: string;
  detected?: boolean;
};

export type OutputSource = '电脑摄像头' | '板端摄像头' | '叶片样本';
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
        ? '未检出叶片'
        : '模型分类完成';

  return (
    <aside className="inference-output" aria-label="推理与实时输出">
      <div className={`inference-current ${isAlert ? 'is-alert' : isHealthy ? 'is-healthy' : ''}`}>
        <div className="result-name">
          <h2>识别结果</h2>
          <strong role="status">{current ? summary(current) : stage}</strong>
          {current && <span className="result-source">{current.source}</span>}
        </div>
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

      {(result?.device || device || (model && model !== 'none')) && (
        <p className="inference-engine">{[result?.device || device, model === 'none' ? undefined : model].filter(Boolean).join(' ')}</p>
      )}
      <section className="result-history">
        <h3><Radio size={15} />最近记录</h3>
        {lines.length ? (
          <ol>
            {lines.map((line) => (
              <li key={line.time}>
                <time dateTime={new Date(line.time).toISOString()}>{clock.format(line.time)}</time>
                <span className="line-result">{summary(line)}</span>
                <em className="line-src">{line.source === '叶片样本' ? '样本' : '摄像头'}</em>
              </li>
            ))}
          </ol>
        ) : (
          <p className="inference-empty">暂无采集记录</p>
        )}
      </section>
    </aside>
  );
}
