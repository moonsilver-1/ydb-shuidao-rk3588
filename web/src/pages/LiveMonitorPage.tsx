import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CaretRightOutlined,
  PauseOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Button, Space, message } from 'antd';
import { ArrowUpRight, Camera, FileText } from 'lucide-react';
import type { DetectionRecord } from '@/types/domain';
import { getLatestDetections, listDetections } from '@/api/services';
import { FrameAnalysis } from '@/components/FrameAnalysis';
import { PageHeader, RiskTag } from '@/components/common';
import { PEST_META } from '@/utils/constants';
import { fmtFullTime, SOURCE_LABEL } from '@/utils/format';
import { plotById } from '@/mock/farm';
import { useEngineMode } from '@/context/EngineModeContext';
import { riskLevelOf } from '@/utils/risk';

/**
 * 巡检记录浏览与通道轮巡。
 */
export default function LiveMonitorPage() {
  const { engineMode, enqueueAgentTask } = useEngineMode();
  const [latest, setLatest] = useState<DetectionRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const [feed, setFeed] = useState<DetectionRecord[]>([]);

  useEffect(() => {
    getLatestDetections().then((d) => {
      setLatest(d);
      setActiveId(d[0]?.id ?? null);
    });
    listDetections(undefined, 1).then((d) => setFeed(d.slice(0, 24)));
  }, []);

  const active = useMemo(
    () => latest.find((d) => d.id === activeId) ?? feed.find(d => d.id === activeId) ?? latest[0],
    [latest, feed, activeId],
  );

  const nextChannel = useCallback(() => {
    setActiveId((id) => latest[(latest.findIndex((frame) => frame.id === id) + 1) % latest.length]?.id ?? null);
  }, [latest]);

  useEffect(() => {
    if (!running || engineMode !== 'online_yolo' || latest.length < 2) return;
    const timer = window.setInterval(nextChannel, 5000);
    return () => window.clearInterval(timer);
  }, [running, engineMode, latest.length, nextChannel]);

  const summary = useMemo(() => {
    const targets = latest.reduce((a, b) => a + b.boxes.length, 0);
    const avgMs = latest.length
      ? Math.round(latest.reduce((a, b) => a + b.inferenceMs, 0) / latest.length)
      : 0;
    const highRisk = latest.filter((d) => d.visualRisk >= 55).length;
    return { targets, avgMs, highRisk, channels: latest.length };
  }, [latest]);

  if (!latest.length || !active) return null;

  const plot = plotById(active.plotId);
  const isOnline = engineMode === 'online_yolo';

  const handleEscalateFrame = () => {
    const pest = active.boxes[0]?.pest ?? 'healthy';
    enqueueAgentTask({
      plotId: active.plotId,
      pest,
      boxes: active.boxes,
      complaint: `${active.cameraId}（${plot.name}）巡检样本，记录了 ${active.boxes.length} 处目标。`,
      imageUrl: active.imageUrl,
      title: `${plot.name} ${active.cameraId} 巡检报告`,
    });
    message.info('已提交诊断报告任务');
  };

  function openRecord(id: string) {
    setRunning(false);
    setActiveId(id);
  }

  return (
    <div className="patrol-page">
      <PageHeader title="视觉巡检" extra={<Space wrap>
        <Button icon={running ? <PauseOutlined /> : <CaretRightOutlined />} disabled={!isOnline}
          onClick={() => setRunning(!running)}>{running && isOnline ? '暂停轮巡' : '开始轮巡'}</Button>
        <Button icon={<ReloadOutlined />} onClick={nextChannel}>下一通道</Button>
        <Link className="patrol-camera-link" to="/rk3588">实时摄像头 <ArrowUpRight size={16} /></Link>
      </Space>} />
      <dl className="patrol-overview">
        {[
          ['巡检通道', summary.channels, '路'], ['样本目标', summary.targets, '处'],
          ['高风险通道', summary.highRisk, '路'], ['平均耗时', summary.avgMs, 'ms'],
        ].map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<span>{unit}</span></dd></div>)}
      </dl>
      <div className="patrol-layout">
        <section className="patrol-film" aria-label="当前巡检样本">
          <header><div><span>{active.cameraId}</span><h2>{plot.name}</h2></div>
            <RiskTag level={riskLevelOf(active.visualRisk)} score={active.visualRisk} />
          </header>
          <div onClick={() => setRunning(false)}><FrameAnalysis key={active.id} compare boxes={active.boxes} imageUrl={active.imageUrl} height={410}
            modeTag="巡检样本" label={plot.name + '巡检原图'} /></div>
          <div className="patrol-caption"><time>{fmtFullTime(active.time)}</time><span>{SOURCE_LABEL[active.source]}</span>
            <span>{active.inferenceMs} ms</span></div>
          <div className="patrol-record">
            <div><h3>{active.boxes.length ? PEST_META[active.boxes[0].pest].name : '健康样本'}</h3>
              <p>{active.imageUrl ? (active.boxes.length ? '原图标注 ' + active.boxes.length + ' 处' : '样本未标记病斑') : '仅有巡检记录'}</p>
            </div>
            <Button icon={<FileText size={16} />} onClick={handleEscalateFrame}>生成巡检报告</Button>
          </div>
          {active.boxes.length > 0 && <details className="patrol-detail" onToggle={event => { if (event.currentTarget.open) setRunning(false); }}><summary>查看巡检记录明细</summary>
            <table><caption>演示记录</caption><thead><tr><th>对象</th><th>置信度</th><th>面积占比</th><th>程度</th></tr></thead>
              <tbody>{active.boxes.map((box, i) => <tr key={box.id}><td>{PEST_META[box.pest].name} {i + 1}</td>
                <td>{(box.confidence * 100).toFixed(1)}%</td><td>{box.lesionAreaPct.toFixed(1)}%</td><td>{box.severity}</td></tr>)}</tbody>
            </table><p>{PEST_META[active.boxes[0].pest].favorable}</p>
          </details>}
        </section>
        <aside className="patrol-index">
          <section className="patrol-channels" aria-label="摄像头通道">
            <header><h2>摄像头通道</h2><span>{running && isOnline ? '轮巡中' : '手动查看'}</span></header>
            {latest.map(d => <button key={d.id} type="button" className="patrol-channel" aria-pressed={d.cameraId === active.cameraId}
              onClick={() => openRecord(d.id)}>
              {d.imageUrl ? <img src={d.imageUrl} alt="" /> : <span className="patrol-no-thumbnail"><Camera size={21} /></span>}
              <span className="patrol-channel-name"><strong>{plotById(d.plotId).name}</strong><span>{d.cameraId}</span></span>
              <span className="patrol-channel-result">{d.boxes.length ? PEST_META[d.boxes[0].pest].shortName : '健康'}</span>
            </button>)}
          </section>
          <section className="patrol-events"><header><h2>巡检事件</h2><span>{feed.length} 条记录</span></header>
            <div className="patrol-event-list">{feed.map(d => <button type="button" key={d.id} aria-pressed={d.id === active.id}
              onClick={() => { openRecord(d.id); document.querySelector('.patrol-film')?.scrollIntoView({ block: 'start' }); }}>
              <time>{fmtFullTime(d.time).slice(5, 16)}</time><strong>{plotById(d.plotId).name}</strong>
              <span>{d.boxes.length ? PEST_META[d.boxes[0].pest].name : '健康'}</span><ArrowUpRight size={16} />
            </button>)}</div>
          </section>
        </aside>
      </div>
    </div>
  );
}
