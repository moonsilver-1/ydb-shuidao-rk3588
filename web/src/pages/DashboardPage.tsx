import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOutlined,
  CameraOutlined,
  CloudOutlined,
  FieldNumberOutlined,
  RightOutlined,
  SunOutlined,
  TabletOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Divider, List, Row, Segmented, Space, Tag } from 'antd';
import { Bot, FileText, Sparkles, Wifi, WifiOff, Zap } from 'lucide-react';
import type { DashboardStats, DetectionRecord, Plot, WarningRecord } from '@/types/domain';
import {
  getDashboardStats,
  getLatestDetections,
  getRiskSeries,
  listPlots,
  listWarnings,
  USE_MOCK,
} from '@/api/services';
import { PestTag, RiskTag, StatCards } from '@/components/common';
import InferenceModeMatrix from '@/components/InferenceModeMatrix';
import { FieldMap } from '@/components/FieldMap';
import { PestBarChart, RiskTrendChart, SeverityPieChart } from '@/components/charts';
import { WarningList } from '@/components/WarningList';
import { PEST_META, PEST_ORDER, RISK_LEVEL_META, SEVERITY_META } from '@/utils/constants';
import { fmtTime, fromNow } from '@/utils/format';
import { plotById } from '@/mock/farm';
import { useEngineMode } from '@/context/EngineModeContext';
import { getDemoImageForPest } from '@/data/demoSamples';

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    inferenceRoute,
    setInferenceRoute,
    tasks,
    openReportByTaskId,
    completedCount,
    runningCount,
    enqueueAgentTask,
  } = useEngineMode();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [warnings, setWarnings] = useState<WarningRecord[]>([]);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [latest, setLatest] = useState<DetectionRecord[]>([]);
  const [trendPlot, setTrendPlot] = useState('P01');
  const [trendData, setTrendData] = useState<Awaited<ReturnType<typeof getRiskSeries>>>([]);

  useEffect(() => {
    (async () => {
      setStats(await getDashboardStats());
      setWarnings((await listWarnings()).slice(0, 8));
      setPlots(await listPlots());
      setLatest(await getLatestDetections());
    })();
  }, []);

  useEffect(() => {
    getRiskSeries('7d', trendPlot).then(setTrendData);
  }, [trendPlot]);

  const pestCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of latest) {
      for (const b of d.boxes) {
        counts.set(b.pest, (counts.get(b.pest) ?? 0) + 1);
      }
    }
    return counts;
  }, [latest]);

  const topRiskPlots = useMemo(
    () => [...plots].sort((a, b) => b.compositeRisk - a.compositeRisk).slice(0, 3),
    [plots],
  );

  const liveFeed = useMemo(() => latest.slice(0, 5), [latest]);
  const latestReadyTask = useMemo(() => tasks.find((t) => t.status === 'completed' && t.report), [tasks]);

  if (!stats) return null;

  const isOnlineAgent = inferenceRoute === 'online_agent';
  const isOfflineFusion = inferenceRoute === 'offline_fusion';
  const boxes = latest.flatMap((record) => record.boxes);
  const avgConfidence = boxes.length
    ? (boxes.reduce((sum, box) => sum + box.confidence, 0) * 100 / boxes.length).toFixed(1) + '%'
    : '—';

  return (
    <div>
      {/* 旗舰级双模三路指挥 Hero 横幅 */}
      <div className={`rg-hero-banner ${isOnlineAgent ? 'mode-agent' : ''}`}>
        <div className="rg-hero-grid-overlay" />
        <Row gutter={[20, 18]} align="middle" style={{ position: 'relative', zIndex: 2 }}>
          <Col xs={24} xl={13}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 11px',
                  borderRadius: 999,
                  background: isOnlineAgent ? 'rgba(234, 179, 8, 0.22)' : 'rgba(16, 185, 129, 0.22)',
                  border: `1px solid ${isOnlineAgent ? 'rgba(250, 204, 21, 0.5)' : 'rgba(52, 211, 153, 0.48)'}`,
                  color: isOnlineAgent ? '#FDE047' : '#6EE7B7',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                <span className="rg-pulse-dot" style={{ background: isOnlineAgent ? '#FACC15' : '#34D399' }} />
                {isOnlineAgent
                  ? '在线推理 · Agent 深度解析'
                  : isOfflineFusion
                    ? '离线推理 · 视觉融合 + DeepSeek 本地协同（无网）'
                    : '离线推理 · YOLO 模型直出（无网）'}
              </span>
              <span className="num" style={{ fontSize: 11.5, color: 'rgba(220, 244, 232, 0.7)' }}>
                {USE_MOCK ? '金穗智慧农场 · 全面监测总览' : '金穗智慧农场 · 地块总览'}
              </span>
            </div>

            <h1
              className="font-serif-sc"
              style={{
                fontSize: 25,
                fontWeight: 700,
                color: '#FFFFFF',
                margin: '0 0 8px',
                lineHeight: 1.35,
                letterSpacing: 0.3,
              }}
            >
              水稻病虫害全景监测与双模诊断总控台
            </h1>
            <p
              style={{
                fontSize: 13,
                color: 'rgba(218, 240, 229, 0.8)',
                margin: '0 0 18px',
                maxWidth: 640,
                lineHeight: 1.7,
              }}
            >
              在线模式提供 <b>Agent 深度解析</b>（四专家多轮会诊与 6 章节长文档）；离线模式（不需要网络）并行提供{' '}
              <b>YOLO 模型直接推理</b>与<b>本地视觉融合 + DeepSeek 离线协同</b>。
            </p>

            <Space size={10} wrap>
              <Button
                type="primary"
                size="large"
                icon={<Zap size={15} />}
                onClick={() => navigate('/identify')}
                style={{
                  background: 'linear-gradient(135deg, #0F7A52 0%, #10B981 100%)',
                  border: 'none',
                  height: 40,
                  paddingInline: 18,
                  fontWeight: 700,
                  boxShadow: '0 8px 20px rgba(16, 185, 129, 0.35)',
                }}
              >
                进入影像与症状识别
              </Button>
              <Button
                size="large"
                onClick={() => navigate('/rk3588')}
                style={{
                  background: 'rgba(52, 211, 153, 0.16)',
                  borderColor: 'rgba(52, 211, 153, 0.45)',
                  color: '#A7F3D0',
                  height: 40,
                  fontWeight: 700,
                }}
              >
                现场监测工作台
              </Button>
              <Button
                size="large"
                href="/rk3588?display=1"
                target="_blank"
                rel="noreferrer"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  borderColor: 'rgba(255, 255, 255, 0.22)',
                  color: '#ECFDF5',
                  height: 40,
                  fontWeight: 600,
                }}
              >
                打开板端实时屏 ↗
              </Button>
              {latestReadyTask && (
                <Button
                  size="large"
                  icon={<FileText size={15} />}
                  onClick={() => openReportByTaskId(latestReadyTask.id)}
                  style={{
                    background: 'rgba(234, 179, 8, 0.16)',
                    borderColor: 'rgba(250, 204, 21, 0.45)',
                    color: '#FEF08A',
                    height: 40,
                    fontWeight: 600,
                  }}
                >
                  阅读 Agent 长文档
                </Button>
              )}
            </Space>
          </Col>

          {/* 右侧：在线（Agent）+ 离线无网（YOLO 直推 / 本地视觉融合+DeepSeek）三路快捷卡 */}
          <Col xs={24} xl={11}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div
                onClick={() => setInferenceRoute('online_agent')}
                style={{
                  cursor: 'pointer',
                  borderRadius: 14,
                  padding: 13,
                  background: isOnlineAgent ? 'rgba(234, 179, 8, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1.5px solid ${isOnlineAgent ? '#FACC15' : 'rgba(255, 255, 255, 0.12)'}`,
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#FDE047', fontWeight: 700, fontSize: 12 }}>
                    <Wifi size={13} />
                    在线 · Agent
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF' }}>深度解析</div>
                <div style={{ fontSize: 11, color: 'rgba(218, 240, 229, 0.72)', marginTop: 5, lineHeight: 1.5 }}>
                  {runningCount > 0 ? `${runningCount} 项解析中` : `${completedCount} 份长文就绪`}
                </div>
              </div>

              <div
                onClick={() => setInferenceRoute('offline_yolo')}
                style={{
                  cursor: 'pointer',
                  borderRadius: 14,
                  padding: 13,
                  background: inferenceRoute === 'offline_yolo' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1.5px solid ${inferenceRoute === 'offline_yolo' ? '#34D399' : 'rgba(255, 255, 255, 0.12)'}`,
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#6EE7B7', fontWeight: 700, fontSize: 12 }}>
                    <WifiOff size={13} />
                    离线 · YOLO
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF' }}>模型直推</div>
                <div style={{ fontSize: 11, color: 'rgba(218, 240, 229, 0.72)', marginTop: 5, lineHeight: 1.5 }}>
                  无需网络 · 毫秒级实时分类
                </div>
              </div>

              <div
                onClick={() => setInferenceRoute('offline_fusion')}
                style={{
                  cursor: 'pointer',
                  borderRadius: 14,
                  padding: 13,
                  background: isOfflineFusion ? 'rgba(14, 165, 233, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1.5px solid ${isOfflineFusion ? '#38BDF8' : 'rgba(255, 255, 255, 0.12)'}`,
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#7DD3FC', fontWeight: 700, fontSize: 12 }}>
                    <WifiOff size={13} />
                    离线 · 融合
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF' }}>视觉+DeepSeek</div>
                <div style={{ fontSize: 11, color: 'rgba(218, 240, 229, 0.72)', marginTop: 5, lineHeight: 1.5 }}>
                  无需网络 · 板端本地协同
                </div>
              </div>
            </div>
          </Col>
        </Row>
      </div>

      {/* 在线（Agent 深度解析）vs 离线无网（YOLO 直接推理 + 本地视觉融合与 DeepSeek 离线协同） */}
      <InferenceModeMatrix
        variant="pc"
        onOpenConsult={() => navigate('/consult')}
        onRunYolo={() => navigate('/identify')}
        onOpenFusion={() => navigate('/identify')}
        onTriggerAgent={() => {
          const topPlot = topRiskPlots[0];
          enqueueAgentTask({
            plotId: topPlot?.id ?? 'P01',
            pest: 'rice_blast',
            boxes: latest[0]?.boxes ?? [],
            complaint: `来自农场概览页在线 Agent 深度解析请求：重点预警地块 ${topPlot?.name ?? '东区 1 号田'} 综合风险 ${topPlot?.compositeRisk ?? 72} 分，请生成完整防治长文档。`,
            title: `${topPlot?.name ?? '东区 1 号田'} · 在线 Agent 深度长文档`,
          });
        }}
      />

      {/* 核心指标卡 */}
      <StatCards
        items={[
          {
            title: '今日风险预警',
            value: stats.todayWarnings,
            suffix: '起',
            icon: <AlertOutlined />,
            iconBg: '#FFF1F2',
            delta: stats.todayWarningsDelta,
          },
          {
            title: '高风险地块',
            value: `${stats.highRiskPlots}/${stats.totalPlots}`,
            icon: <FieldNumberOutlined />,
            iconBg: '#FFF7ED',
            footer: <span style={{ color: '#7C9086' }}>视觉·环境·趋势融合</span>,
          },
          {
            title: '今日 YOLO 识别',
            value: stats.todayDetections,
            suffix: '帧',
            icon: <CameraOutlined />,
            iconBg: '#E6F6EE',
          },
          {
            title: 'Agent 长文档',
            value: completedCount,
            suffix: '份',
            icon: <Bot size={18} />,
            iconBg: '#FEF9E7',
            footer: (
              <span style={{ color: '#B47612', fontWeight: 600 }}>
                {runningCount > 0 ? `${runningCount} 项解析中` : '可导出 .md / PDF'}
              </span>
            ),
          },
          {
            title: '大田平均湿度',
            value: stats.avgHumidity,
            suffix: '%',
            icon: <CloudOutlined />,
            iconBg: '#EFF6FF',
            footer: <span style={{ color: '#7C9086' }}>阈值 85%RH</span>,
          },
          {
            title: '田间样本气温',
            value: `${stats.avgTemperature}℃`,
            icon: <SunOutlined />,
            iconBg: '#FAF5E8',
            footer: (
              <span style={{ color: '#7C9086' }}>
                <TabletOutlined /> 基地设备 {stats.totalDevices} 项
              </span>
            ),
          },
        ]}
      />

      {/* 第一排：7 天风险趋势 + 重点预警地块 */}
      <Row gutter={[14, 14]} style={{ marginTop: 14 }}>
        <Col xs={24} lg={16}>
          <Card
            size="small"
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={15} color="#0F7A52" />
                近 7 天综合风险趋势演变
              </span>
            }
            extra={
              <Segmented
                size="small"
                value={trendPlot}
                onChange={(v) => setTrendPlot(v as string)}
                options={plots.slice(0, 4).map((p) => ({ value: p.id, label: p.id }))}
              />
            }
          >
            <RiskTrendChart data={trendData} range="7d" height={322} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            size="small"
            title="重点预警地块 Top 3"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/map')}>
                数字沙盘 <RightOutlined style={{ fontSize: 10 }} />
              </Button>
            }
          >
            {topRiskPlots.map((p, i) => (
              <div
                key={p.id}
                style={{
                  padding: '11px 13px',
                  borderRadius: 12,
                  border: `1px solid ${RISK_LEVEL_META[p.riskLevel].border}`,
                  background: RISK_LEVEL_META[p.riskLevel].bg,
                  marginBottom: i < 2 ? 10 : 12,
                  cursor: 'pointer',
                  transition: 'transform 0.18s',
                }}
                onClick={() => navigate(`/identify?plotId=${p.id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0F241B' }}>
                    <span
                      className="num"
                      style={{
                        display: 'inline-block',
                        width: 18,
                        height: 18,
                        borderRadius: 6,
                        background: RISK_LEVEL_META[p.riskLevel].color,
                        color: '#fff',
                        fontSize: 11,
                        lineHeight: '18px',
                        textAlign: 'center',
                        marginRight: 7,
                      }}
                    >
                      {i + 1}
                    </span>
                    {p.name}
                  </span>
                  <RiskTag level={p.riskLevel} score={p.compositeRisk} />
                </div>
                <div style={{ fontSize: 11.5, color: '#52665C', marginTop: 6 }}>
                  {p.variety} · {p.stage} · {p.areaMu} 亩 · 责任人 {p.manager}
                </div>
                <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 11.5 }}>
                  <span style={{ color: '#6E8278' }}>
                    视觉 <b className="num" style={{ color: '#E11D48' }}>{p.visualRisk}</b>
                  </span>
                  <span style={{ color: '#6E8278' }}>
                    环境 <b className="num" style={{ color: '#D99429' }}>{p.envRisk}</b>
                  </span>
                  <span style={{ color: '#6E8278' }}>
                    趋势 <b className="num" style={{ color: '#0F7A52' }}>{p.trendRisk}</b>
                  </span>
                </div>
              </div>
            ))}
            <div style={{ fontSize: 11.5, color: '#7C9086', lineHeight: 1.65 }}>
              点击任意高危地块可直达双引擎诊断台执行 YOLO 快速复检或提交离线 Agent 长文档精析。
            </div>
          </Card>
        </Col>
      </Row>

      {/* 第二排：数字稻田沙盘 + 实时实拍检测流 */}
      <Row gutter={[14, 14]} style={{ marginTop: 14 }}>
        <Col xs={24} lg={15}>
          <Card
            size="small"
            title="数字稻田风险沙盘"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/map')}>
                全屏沙盘 <RightOutlined style={{ fontSize: 10 }} />
              </Button>
            }
          >
            <FieldMap plots={plots} height={368} showDevices onSelect={(pid) => navigate(`/identify?plotId=${pid}`)} />
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card
            size="small"
            title={
              <Space size={8}>
                近期巡检记录
                <span className="status-dot online pulse" style={{ marginRight: 0 }} />
              </Space>
            }
            extra={
              <Button type="link" size="small" onClick={() => navigate('/live')}>
                视觉巡检 <RightOutlined style={{ fontSize: 10 }} />
              </Button>
            }
          >
            <div style={{ maxHeight: 372, overflowY: 'auto' }}>
              <List
                size="small"
                dataSource={liveFeed}
                rowKey="id"
                renderItem={(d) => {
                  const p = plotById(d.plotId);
                  const thumb = getDemoImageForPest(d.boxes[0]?.pest ?? 'healthy', d.imageSeed);
                  return (
                    <List.Item
                      style={{ padding: '10px 6px', cursor: 'pointer' }}
                      onClick={() => navigate('/live')}
                    >
                      <div style={{ display: 'flex', gap: 11, width: '100%', alignItems: 'center' }}>
                        <img
                          src={thumb}
                          alt={p.name}
                          style={{
                            width: 52,
                            height: 44,
                            borderRadius: 8,
                            objectFit: 'cover',
                            flexShrink: 0,
                            border: '1px solid rgba(15, 45, 32, 0.1)',
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#0F241B' }}>{p.name}</span>
                            <span className="num" style={{ fontSize: 11, color: '#7C9086' }}>
                              {fmtTime(d.time, 'HH:mm:ss')}
                            </span>
                            {d.boxes.length > 0 ? (
                              <RiskTag
                                level={
                                  d.visualRisk >= 75
                                    ? 'critical'
                                    : d.visualRisk >= 55
                                      ? 'high'
                                      : d.visualRisk >= 35
                                        ? 'medium'
                                        : 'low'
                                }
                                score={d.visualRisk}
                              />
                            ) : (
                              <Tag style={{ fontSize: 10 }}>健康</Tag>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                            {d.boxes.slice(0, 2).map((b) => (
                              <PestTag key={b.id} pest={b.pest} size="small" />
                            ))}
                            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#0F7A52', fontWeight: 600 }} className="num">
                              {d.inferenceMs}ms · {fromNow(d.time)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </List.Item>
                  );
                }}
              />
            </div>
          </Card>
        </Col>
      </Row>

      {/* 第三排：最新预警 + 病虫害统计 + 严重程度 */}
      <Row gutter={[14, 14]} style={{ marginTop: 14 }}>
        <Col xs={24} lg={10}>
          <Card
            size="small"
            title={`最新预警（今日 ${stats.todayWarnings} 起）`}
            extra={
              <Button type="link" size="small" onClick={() => navigate('/warnings')}>
                全部 <RightOutlined style={{ fontSize: 10 }} />
              </Button>
            }
          >
            <WarningList records={warnings.slice(0, 6)} maxHeight={326} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card size="small" title="病虫害检出统计（今日）">
            <PestBarChart
              data={PEST_ORDER.map((k) => ({
                name: PEST_META[k].name,
                value: pestCounts.get(k) ?? 0,
                color: PEST_META[k].color,
              }))
                .filter((d) => d.value > 0)
                .sort((a, b) => b.value - a.value)}
              height={326}
            />
          </Card>
        </Col>
        <Col xs={24} lg={6}>
          <Card size="small" title="病斑严重程度构成">
            <SeverityPieChart
              data={Object.entries(SEVERITY_META).map(([name, meta]) => ({
                name,
                color: meta.color,
                value: boxes.filter((box) => box.severity === name).length,
              }))}
              height={218}
            />
            <Divider style={{ margin: '2px 0 10px' }} />
            <Row gutter={8}>
              <Col span={12}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#7C9086' }}>检出总目标</div>
                  <div className="num" style={{ fontSize: 19, fontWeight: 800, color: '#0F241B' }}>
                    {latest.reduce((a, b) => a + b.boxes.length, 0)} 处
                  </div>
                </div>
              </Col>
              <Col span={12}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#7C9086' }}>模型置信均值</div>
                  <div className="num" style={{ fontSize: 19, fontWeight: 800, color: '#0F7A52' }}>{avgConfidence}</div>
                </div>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

    </div>
  );
}
