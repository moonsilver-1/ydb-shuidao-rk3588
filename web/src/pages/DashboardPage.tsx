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
import { Bot, Sparkles } from 'lucide-react';
import type { DashboardStats, DetectionRecord, Plot, WarningRecord } from '@/types/domain';
import {
  getDashboardStats,
  getLatestDetections,
  getRiskSeries,
  listPlots,
  listWarnings,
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

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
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

  if (!stats) return null;

  const boxes = latest.flatMap((record) => record.boxes);
  const avgConfidence = boxes.length
    ? (boxes.reduce((sum, box) => sum + box.confidence, 0) * 100 / boxes.length).toFixed(1) + '%'
    : '—';

  return (
    <div>
      <section className="capture-title">
        <h1>农场概览</h1>
        <Space wrap>
          <Button onClick={() => navigate('/rk3588')}>现场采集</Button>
          <Button type="primary" onClick={() => navigate('/identify')}>影像识别</Button>
        </Space>
      </section>
      <InferenceModeMatrix
        variant="pc"
        onOpenConsult={() => navigate('/consult')}
        onRunYolo={() => navigate('/identify')}
        onOpenFusion={() => navigate('/identify')}
        onTriggerAgent={() => {
          const topPlot = topRiskPlots[0];
          const frame = latest.find(d => d.plotId === topPlot?.id);
          enqueueAgentTask({
            plotId: topPlot?.id ?? 'P01',
            pest: frame?.boxes[0]?.pest ?? 'healthy',
            boxes: frame?.boxes ?? [],
            imageUrl: frame?.imageUrl,
            complaint: `来自农场概览页在线 Agent 深度解析请求：重点预警地块 ${topPlot?.name ?? '东区 1 号田'} 综合风险 ${topPlot?.compositeRisk ?? 72} 分，请生成完整防治长文档。`,
            title: `${topPlot?.name ?? '东区 1 号田'} 在线 会诊报告`,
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
          },
          {
            title: '今日 YOLO 识别',
            value: stats.todayDetections,
            suffix: '帧',
            icon: <CameraOutlined />,
            iconBg: '#E6F6EE',
          },
          {
            title: '会诊报告',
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
            footer: <span style={{ color: '#294335' }}>阈值 85%RH</span>,
          },
          {
            title: '田间样本气温',
            value: `${stats.avgTemperature}℃`,
            icon: <SunOutlined />,
            iconBg: '#FAF5E8',
            footer: (
              <span style={{ color: '#294335' }}>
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
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#0F241B' }}>
                    <span
                      className="num"
                      style={{
                        display: 'inline-block',
                        width: 18,
                        height: 18,
                        borderRadius: 6,
                        background: RISK_LEVEL_META[p.riskLevel].color,
                        color: '#fff',
                        fontSize: 14,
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
                <div style={{ fontSize: 14, color: '#294335', marginTop: 6 }}>
                  {p.variety} {p.stage} {p.areaMu} 亩 责任人 {p.manager}
                </div>
                <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 14 }}>
                  <span style={{ color: '#294335' }}>
                    视觉 <b className="num" style={{ color: '#E11D48' }}>{p.visualRisk}</b>
                  </span>
                  <span style={{ color: '#294335' }}>
                    环境 <b className="num" style={{ color: '#D99429' }}>{p.envRisk}</b>
                  </span>
                  <span style={{ color: '#294335' }}>
                    趋势 <b className="num" style={{ color: '#0F7A52' }}>{p.trendRisk}</b>
                  </span>
                </div>
              </div>
            ))}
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
                  const thumb = d.imageUrl;
                  return (
                    <List.Item
                      style={{ padding: '10px 6px', cursor: 'pointer' }}
                      onClick={() => navigate('/live')}
                    >
                      <div style={{ display: 'flex', gap: 11, width: '100%', alignItems: 'center' }}>
                        {thumb && <img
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
                        />}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 14, fontWeight: 700, color: '#0F241B' }}>{p.name}</span>
                            <span className="num" style={{ fontSize: 14, color: '#294335' }}>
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
                              <Tag style={{ fontSize: 14 }}>健康</Tag>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                            {d.boxes.slice(0, 2).map((b) => (
                              <PestTag key={b.id} pest={b.pest} size="small" />
                            ))}
                            <span style={{ marginLeft: 'auto', fontSize: 14, color: '#0F7A52', fontWeight: 600 }} className="num">
                              {d.inferenceMs}ms {fromNow(d.time)}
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
                  <div style={{ fontSize: 14, color: '#294335' }}>检出总目标</div>
                  <div className="num" style={{ fontSize: 19, fontWeight: 800, color: '#0F241B' }}>
                    {latest.reduce((a, b) => a + b.boxes.length, 0)} 处
                  </div>
                </div>
              </Col>
              <Col span={12}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 14, color: '#294335' }}>模型置信均值</div>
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
