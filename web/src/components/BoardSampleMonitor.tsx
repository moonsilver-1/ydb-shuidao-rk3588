import { useEffect, useState } from 'react';
import type { OutputResult, OutputSource } from './InferenceOutput';
import { Activity, Zap } from 'lucide-react';

const samples = ['leaf-reference-1.jpg', 'leaf-reference-2.jpg', 'leaf-reference-3.jpg'];
type Reading = {
  filename: string;
  top1_class_cn: string;
  top1_confidence: number;
  inference_ms: number;
  device: string;
};

export default function BoardSampleMonitor({
  onOutput,
}: {
  onOutput: (source: OutputSource, result: OutputResult | null) => void;
}) {
  const [index, setIndex] = useState(0);
  const [reading, setReading] = useState<Reading>();
  const [failed, setFailed] = useState(false);
  const file = samples[index];
  const imageUrl = '/demo-images/' + file;

  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;
    let timer: number | undefined;
    async function infer() {
      setFailed(false);
      try {
        const image = await fetch(imageUrl, { signal });
        if (!image.ok) throw new Error();
        const body = new FormData();
        body.append('file', await image.blob(), file);
        const response = await fetch('/api/v1/vision/image', { method: 'POST', body, signal });
        if (!response.ok) throw new Error();
        const result: Reading = await response.json();
        if (!signal.aborted) {
          setReading(result);
          onOutput('叶片样本', { ...result, sourceImage: imageUrl });
        }
      } catch {
        if (!signal.aborted) {
          setFailed(true);
          onOutput('叶片样本', null);
        }
      } finally {
        if (!signal.aborted) timer = window.setTimeout(() => setIndex((i) => (i + 1) % samples.length), 8500);
      }
    }
    void infer();
    return () => {
      request.abort();
      window.clearTimeout(timer);
    };
  }, [file, imageUrl, onOutput]);

  const current = reading?.filename === file ? reading : undefined;

  return (
    <div className="board-sample">
      <img src={imageUrl} alt={'水稻叶片样本 ' + (index + 1)} />
      {!current && !failed && <div className="rg-scan-beam" />}
      <div className="board-top-hud">
        <span className="board-source">
          <Zap size={12} />
          离线 YOLO 直推 样本 {index + 1} / {samples.length}
        </span>
        {current && (
          <span className="board-latency-pill num">{current.inference_ms} ms</span>
        )}
      </div>
      <div className="board-reading" role="status">
        <div>
          <Activity size={20} color="#34D399" />
          <strong>{current?.top1_class_cn ?? (failed ? '样本推理暂不可用' : '正在识别叶片…')}</strong>
        </div>
        {current && (
          <p className="num">
            {current.device} {current.inference_ms} ms 置信度 {(current.top1_confidence * 100).toFixed(1)}%
          </p>
        )}
      </div>
    </div>
  );
}
