import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CaretRightOutlined,
  DesktopOutlined,
  PauseOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Badge, Button, Card, Col, Empty, List, Row, Space, Statistic, Table, Tag, message } from 'antd';
import { Bot, Zap } from 'lucide-react';
import type { DetectionRecord, Severity } from '@/types/domain';
import { getLatestDetections, listDetections } from '@/api/services';
import { FrameAnalysis } from '@/components/FrameAnalysis';
import { PageHeader, PestTag, RiskTag, SeverityTag } from '@/components/common';
import { PEST_META } from '@/utils/constants';
import { fmtFullTime, SOURCE_LABEL } from '@/utils/format';
import { plotById } from '@/mock/farm';
import { useEngineMode } from '@/context/EngineModeContext';
import { getDemoImageForPest } from '@/data/demoSamples';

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
    () => latest.find((d) => d.id === activeId) ?? latest[0],
    [latest, activeId],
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
      imageUrl: getDemoImageForPest(pest, active.imageSeed),
      title: `${plot.name} · ${active.cameraId} 抓拍深度长文档`,
    });
    message.info('已提交诊断报告任务');
  };

  return (
    <div>
      <PageHeader
        title="视觉巡检"
        subtitle="查看各通道的巡检样本与识别记录"
        extra={
          <Space>
            <Tag color={isOnline ? 'green' : 'gold'} style={{ padding: '3px 10px', fontWeight: 600 }}>
              {isOnline ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Zap size={12} /> {running ? '通道轮巡' : '轮巡已暂停'}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Bot size={12} /> 离线浏览
                </span>
              )}
            </Tag>
            <Button
              icon={running ? <PauseOutlined /> : <CaretRightOutlined />}
              onClick={() => setRunning(!running)}
              disabled={!isOnline}
            >
              {running ? '暂停轮巡' : '开始轮巡'}
            </Button>
            <Button icon={<ReloadOutlined />} onClick={nextChannel}>
              下一通道
            </Button>
            <Link to="/rk3588">实时摄像头</Link>
          </Space>
        }
      />

      <Row gutter={[14, 14]}>
        {[
          { title: '巡检通道', value: summary.channels, suffix: '路' },
          { title: '当前检出目标', value: summary.targets, suffix: '处' },
          { title: '高风险通道', value: summary.highRisk, suffix: '路' },
          { title: '平均 YOLO 耗时', value: summary.avgMs, suffix: 'ms/帧' },
        ].map((s) => (
          <Col key={s.title} xs={12} lg={6}>
            <Card size="small" styles={{ body: { padding: 15 } }} hoverable>
              <Statistic
                title={<span style={{ fontSize: 12, color: '#61766C', fontWeight: 600 }}>{s.title}</span>}
                value={s.value}
                suffix={<span style={{ fontSize: 12, color: '#7C9086' }}>{s.suffix}</span>}
                valueStyle={{ fontSize: 24, fontWeight: 800, color: '#0F241B' }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={[14, 14]} style={{ marginTop: 14 }}>
        <Col xs={24} lg={13}>
          <Card size="small" title="大田摄像头通道矩阵">
            <Row gutter={[10, 10]}>
              {latest.map((d) => {
                const p = plotById(d.plotId);
                const selected = d.id === active.id;
                const level =
                  d.visualRisk >= 75 ? 'critical' : d.visualRisk >= 55 ? 'high' : d.visualRisk >= 35 ? 'medium' : 'low';
                return (
                  <Col key={d.id} xs={24} sm={12}>
                    <div
                      onClick={() => setActiveId(d.id)}
                      style={{
                        cursor: 'pointer',
                        borderRadius: 12,
                        padding: '11px 13px',
                        border: `1.5px solid ${selected ? '#0F7A52' : '#E3ECE6'}`,
                        background: selected ? '#EFFAF4' : '#FFFFFF',
                        boxShadow: selected ? '0 0 0 3px rgba(15, 122, 82, 0.12)' : undefined,
                        transition: 'all .18s',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Space size={6}>
                          <DesktopOutlined style={{ color: '#0F7A52', fontSize: 13 }} />
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#0F241B' }}>{d.cameraId}</span>
                        </Space>
                        <RiskTag level={level} score={d.visualRisk} />
                      </div>
                      <div style={{ fontSize: 11.5, color: '#6E8278', marginTop: 5 }}>
                        {p.name} · {p.variety} · {p.stage}
                      </div>
                      <div style={{ display: 'flex', gap: 5, marginTop: 8, alignItems: 'center', flexWrap: 'wrap', minHeight: 22 }}>
                        {d.boxes.length > 0 ? (
                          <>
                            {d.boxes.slice(0, 2).map((b) => (
                              <PestTag key={b.id} pest={b.pest} size="small" />
                            ))}
                            {d.boxes.length > 2 && (
                              <span style={{ fontSize: 10.5, color: '#7C9086' }}>+{d.boxes.length - 2}</span>
                            )}
                          </>
                        ) : (
                          <span style={{ fontSize: 11, color: '#0F7A52' }}>叶片健康 · 无异常</span>
                        )}
                        <span style={{ marginLeft: 'auto', fontSize: 10.5, color: '#8CA096' }} className="num">
                          {d.inferenceMs}ms
                        </span>
                      </div>
                    </div>
                  </Col>
                );
              })}
            </Row>
          </Card>

          <Card
            size="small"
            title="巡检事件记录"
            style={{ marginTop: 14 }}
            extra={<Badge count={feed.length} color="#0F7A52" overflowCount={99} />}
          >
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              <List
                size="small"
                dataSource={feed}
                rowKey="id"
                renderItem={(d) => (
                  <List.Item style={{ padding: '7px 2px' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="num" style={{ fontSize: 11, color: '#7C9086' }}>
                          {fmtFullTime(d.time).slice(5, 16)}
                        </span>
                        {d.boxes.slice(0, 2).map((b) => (
                          <PestTag key={b.id} pest={b.pest} size="small" />
                        ))}
                        <span style={{ marginLeft: 'auto' }}>
                          <RiskTag
                            level={d.visualRisk >= 75 ? 'critical' : d.visualRisk >= 55 ? 'high' : d.visualRisk >= 35 ? 'medium' : 'low'}
                            score={d.visualRisk}
                          />
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: '#8CA096', marginTop: 2 }}>
                        {plotById(d.plotId).name} · {d.cameraId} · {d.inferenceMs}ms
                      </div>
                    </div>
                  </List.Item>
                )}
              />
            </div>
          </Card>
        </Col>

        {/* 右侧：选中通道高精 Vision HUD */}
        <Col xs={24} lg={11}>
          <Card
            size="small"
            title={`${plot.name} · ${active.cameraId}`}
            extra={
              <Button
                size="small"
                type="primary"
                icon={<Bot size={13} />}
                onClick={handleEscalateFrame}
                style={{ background: '#C67C16', border: 'none' }}
              >
                转交 Agent 后台生成长报告
              </Button>
            }
          >
            <FrameAnalysis
              boxes={active.boxes}
              seed={active.imageSeed}
              height={320}
              modeTag="巡检样本"
              inferenceMs={active.inferenceMs}
              label={active.cameraId}
              timeText={fmtFullTime(active.time).slice(11, 19)}
            />
            <div
              style={{
                display: 'flex',
                gap: 16,
                marginTop: 11,
                fontSize: 12,
                color: '#52665C',
                flexWrap: 'wrap',
              }}
            >
              <span>拍摄：{fmtFullTime(active.time)}</span>
              <span className="num">耗时：{active.inferenceMs} ms</span>
              <span>来源：{SOURCE_LABEL[active.source]}</span>
              <span>视觉风险：<b className="num">{active.visualRisk}</b></span>
            </div>
          </Card>

          <Card size="small" title="当前帧 YOLO 检出目标明细" style={{ marginTop: 14 }}>
            {active.boxes.length === 0 ? (
              <Empty description="当前帧未检出病虫害目标" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={active.boxes}
                columns={[
                  { title: '类别', dataIndex: 'pest', width: 110, render: (p: DetectionRecord['boxes'][number]['pest']) => <PestTag pest={p} /> },
                  {
                    title: '置信度',
                    dataIndex: 'confidence',
                    width: 84,
                    render: (v: number) => <span className="num" style={{ fontWeight: 700 }}>{(v * 100).toFixed(1)}%</span>,
                  },
                  {
                    title: '病斑面积',
                    dataIndex: 'lesionAreaPct',
                    width: 88,
                    render: (v: number) => <span className="num">{v.toFixed(1)}%</span>,
                  },
                  { title: '严重度', dataIndex: 'severity', width: 82, render: (s: Severity) => <SeverityTag sev={s} /> },
                ]}
              />
            )}
            <div style={{ fontSize: 11.5, color: '#6E8278', marginTop: 10, lineHeight: 1.7 }}>
              适发条件参考：{active.boxes.length > 0 ? PEST_META[active.boxes[0].pest].favorable : '—'}
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
