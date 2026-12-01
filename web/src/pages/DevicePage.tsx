import { useState } from 'react';
import { Button, Card, Col, Descriptions, Drawer, Input, Row, Segmented, Space, Statistic, Table } from 'antd';
import { Link } from 'react-router-dom';
import { devices, plotById } from '@/mock/farm';
import type { Device } from '@/types/domain';
import { PageHeader } from '@/components/common';

const labels = { edge: 'RK3588 边缘节点', camera: '田间摄像头', env_sensor: '环境传感器' };
export default function DevicePage() {
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<Device | null>(null);
  const filtered = devices.filter(d => (kind === 'all' || d.kind === kind) &&
    (d.name + d.id).toLowerCase().includes(search.trim().toLowerCase()));
  return <div>
    <PageHeader title="设备管理" subtitle="杭州基地设备台账" extra={<Link to="/rk3588">查看当前节点监测</Link>} />
    <Row gutter={[12, 12]}>
      {Object.entries(labels).map(([key, label]) => <Col key={key} xs={24} sm={8}>
        <Card size="small"><Statistic title={label} value={devices.filter(d => d.kind === key).length}
          suffix={key === 'env_sensor' ? '套' : key === 'camera' ? '路' : '台'} /></Card>
      </Col>)}
    </Row>
    <Card size="small" title={`设备台账（${devices.length}）`} style={{ marginTop: 14 }}>
      <Space wrap style={{ marginBottom: 14 }}>
        <Input.Search value={search} onChange={e => setSearch(e.target.value)} allowClear placeholder="搜索名称或编号" />
        <Segmented value={kind} onChange={setKind} options={[
          { label: '全部', value: 'all' }, ...Object.entries(labels).map(([value, label]) => ({ value, label })),
        ]} />
      </Space>
      <Table size="small" rowKey="id" pagination={false} dataSource={filtered} scroll={{ x: 420 }}
        columns={[
          { title: '设备名称', dataIndex: 'name', render: (name: string, device: Device) => <Button type="link" onClick={() => setActive(device)}>{name}</Button> },
          { title: '编号', dataIndex: 'id' },
          { title: '所属地块', dataIndex: 'plotId', render: (id: string) => plotById(id).name },
        ]} />
    </Card>
    <Drawer open={!!active} title={active?.name} onClose={() => setActive(null)}>
      {active && <Descriptions column={1} items={[
        { key: 'id', label: '编号', children: active.id },
        { key: 'kind', label: '类型', children: labels[active.kind] },
        { key: 'plot', label: '地块', children: plotById(active.plotId).name },
      ]} />}
    </Drawer>
  </div>;
}
