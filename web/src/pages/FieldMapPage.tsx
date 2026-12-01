import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApartmentOutlined, EnvironmentOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Card, Col, Descriptions, List, Progress, Row, Space, Table, Tag } from 'antd';
import type { Device, Plot } from '@/types/domain';
import { listDevices, listPlots, listDetections } from '@/api/services';
import { FieldMap } from '@/components/FieldMap';
import { PageHeader, RiskTag } from '@/components/common';
import { RISK_LEVEL_META } from '@/utils/constants';
import { fromNow } from '@/utils/format';

const FieldScene = lazy(() => import('@/components/FieldScene'));

/** 田间地图页：地块总平面 + 选中地块详情。 */
export default function FieldMapPage() {
  const navigate = useNavigate();
  const [plots, setPlots] = useState<Plot[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [spatial, setSpatial] = useState(true);
  const [webglAvailable, setWebglAvailable] = useState(true);
  const handleUnavailable = useCallback(() => { setWebglAvailable(false); setSpatial(false); }, []);
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(params.get('plot') || 'P01');
  const [recentDets, setRecentDets] = useState<Awaited<ReturnType<typeof listDetections>>>([]);

  useEffect(() => {
    listPlots().then((p) => {
      setPlots(p);
      setSelected(id => p.some(plot => plot.id === id) ? id : p[0]?.id ?? id);
    });
    listDevices().then(setDevices);
    listDetections(undefined, 2).then((d) => setRecentDets(d.slice(0, 12)));
  }, []);

  const plot = plots.find((p) => p.id === selected);
  const plotDevices = devices.filter((d) => d.plotId === selected);
  const plotDets = useMemo(
    () => recentDets.filter((d) => d.plotId === selected),
    [recentDets, selected],
  );

  return (
    <div>
      <PageHeader
        title="田间地图"

        extra={
          <Space>
            <Tag icon={<EnvironmentOutlined />} color="green">
              {plots.length} 个地块
            </Tag>
            <Button icon={<ApartmentOutlined />} onClick={() => navigate('/devices')}>
              设备台账
            </Button>
          </Space>
        }
      />

      <Row gutter={[12, 12]}>
        <Col xs={24} lg={16}>
          <Card size="small" title="田块" extra={
            <div className="mode-options" role="group" aria-label="地图视图">
              <button type="button" aria-pressed={spatial} disabled={!webglAvailable} title={webglAvailable ? undefined : '设备无法显示三维地图'} onClick={() => setSpatial(true)}>三维</button>
              <button type="button" aria-pressed={!spatial} onClick={() => setSpatial(false)}>平面</button>
            </div>
          }>
            {spatial ? (
              <Suspense fallback={<div className="field-scene" role="status">正在加载地图…</div>}>
                <FieldScene initialWalk={params.get('view') === 'walk'} plots={plots} selected={selected} onSelect={setSelected} onUnavailable={handleUnavailable} />
              </Suspense>
            ) : (
            <FieldMap
              plots={plots}
              devices={devices}
              selectedPlotId={selected}
              onSelect={setSelected}
              height={520}
            />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          {plot && (
            <>
              <Card
                size="small"
                title={`${plot.name}（${plot.id}）`}
                extra={<RiskTag level={plot.riskLevel} score={plot.compositeRisk} />}
              >
                <Descriptions size="small" column={1} labelStyle={{ width: 88 }}>
                  <Descriptions.Item label="水稻品种">{plot.variety}</Descriptions.Item>
                  <Descriptions.Item label="生育期">{plot.stage}</Descriptions.Item>
                  <Descriptions.Item label="面积">{plot.areaMu} 亩</Descriptions.Item>
                  <Descriptions.Item label="管理员">{plot.manager}</Descriptions.Item>
                </Descriptions>
                <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                  {[
                    { label: '视觉风险', v: plot.visualRisk },
                    { label: '环境风险', v: plot.envRisk },
                    { label: '趋势风险', v: plot.trendRisk },
                    { label: '综合风险', v: plot.compositeRisk },
                  ].map((x) => (
                    <div key={x.label} style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, color: '#294335' }}>{x.label}</div>
                      <Progress
                        type="circle"
                        size={54}
                        percent={x.v}
                        strokeColor={RISK_LEVEL_META[plot.riskLevel].color}
                        format={(p) => <span style={{ fontSize: 14 }}>{p}</span>}
                        style={{ marginTop: 4 }}
                      />
                    </div>
                  ))}
                </div>
                <Space wrap style={{ marginTop: 12 }}>
                  <Button size="small" onClick={() => navigate(`/live`)}>
                    查看实时画面
                  </Button>
                  <Button size="small" type="primary" onClick={() => navigate(`/consult?plotId=${plot.id}`)}>
                    发起会诊
                  </Button>
                  <Button size="small" onClick={() => navigate(`/warnings`)}>
                    预警记录 <RightOutlined style={{ fontSize: 9 }} />
                  </Button>
                </Space>
              </Card>

              <Card size="small" title="地块设备" style={{ marginTop: 12 }}>
                <List
                  size="small"
                  dataSource={plotDevices}
                  rowKey="id"
                  renderItem={(d) => (
                    <List.Item style={{ padding: '7px 0' }}>
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 500 }}>{d.name}</span>
                        <span style={{ marginLeft: 'auto' }}>{d.id}</span>
                      </div>
                    </List.Item>
                  )}
                />
              </Card>

              <Card size="small" title="近期检测" style={{ marginTop: 12 }}>
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  dataSource={plotDets.slice(0, 6)}
                  columns={[
                    { title: '记录', dataIndex: 'id', width: 74 },
                    { title: '时间', dataIndex: 'time', width: 96, render: (t: string) => <span style={{ fontSize: 14 }} className="num">{fromNow(t)}</span> },
                    { title: '目标', dataIndex: 'boxes', render: (b: unknown[]) => `${b?.length ?? 0} 处` },
                    { title: '视觉风险', dataIndex: 'visualRisk', width: 82, render: (v: number) => <span className="num">{v}</span> },
                  ]}
                />
              </Card>
            </>
          )}
        </Col>
      </Row>
    </div>
  );
}
