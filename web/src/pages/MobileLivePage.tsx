import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';

type LiveFrame = {
  state: 'live';
  time_ms: number;
  result: { detected: boolean; top1_class_cn?: string; top1_confidence?: number; inference_ms?: number };
};

type SharedPhoto = { filename: string; time_ms: number; label: string; confidence: number; inference_ms: number };

export default function MobileLivePage() {
  const [frame, setFrame] = useState<LiveFrame>();
  const [photo, setPhoto] = useState<SharedPhoto>();
  const [status, setStatus] = useState('正在连接');
  useEffect(() => {
    const stream = new EventSource('/api/v1/rk3588/live_results');
    stream.onmessage = event => {
      const latest = JSON.parse(event.data) as (LiveFrame | { state: 'idle' }) & { photo?: SharedPhoto };
      setPhoto(latest.photo);
      setFrame(latest.state === 'live' ? latest : undefined);
      setStatus('已连接');
    };
    stream.onerror = () => { setFrame(undefined); setStatus('连接中断，正在重连'); };
    return () => stream.close();
  }, []);

  const result = frame?.result;
  return <main className="mobile-live">
    <header><Radio size={23} /><h1>识别结果</h1></header>
    {photo && <section aria-label="电脑发送的照片结果">
      <p>{photo.filename}</p>
      <h2 role="status">{photo.label}</h2>
      <dl>
        <div><dt>置信度</dt><dd>{(photo.confidence * 100).toFixed(1)}%</dd></div>
        <div><dt>推理耗时</dt><dd>{photo.inference_ms} ms</dd></div>
        <div><dt>识别时间</dt><dd>{new Date(photo.time_ms).toLocaleString('zh-CN', { hour12: false })}</dd></div>
      </dl>
    </section>}
    {(frame || !photo) && <section>
      {frame && <p>实时摄像头</p>}
      <h2 role="status">{result ? result.detected ? result.top1_class_cn : '未检出水稻叶片' : status === '已连接' ? '等待识别结果' : status}</h2>
      {!frame && status === '已连接' && <p>在电脑上传照片，识别后点「发送到手机」。</p>}
      {frame && <dl>
        {result?.top1_confidence != null && <div><dt>置信度</dt><dd>{(result.top1_confidence * 100).toFixed(1)}%</dd></div>}
        {result?.inference_ms != null && <div><dt>推理耗时</dt><dd>{result.inference_ms} ms</dd></div>}
        <div><dt>更新时间</dt><dd>{new Date(frame.time_ms).toLocaleTimeString('zh-CN', { hour12: false })}</dd></div>
      </dl>}
    </section>}
    {photo && status !== '已连接' && <p role="status">{status}</p>}
  </main>;
}
