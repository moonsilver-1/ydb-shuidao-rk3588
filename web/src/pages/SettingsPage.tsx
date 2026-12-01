import { useEffect, useState } from 'react';
import {
  DashboardOutlined,
  ExperimentOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Descriptions,
  Input,
  List,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  message,
} from 'antd';
import { PageHeader } from '@/components/common';
import { RISK_WEIGHTS } from '@/utils/constants';
import { AGENT_PIPELINE_STAGES, DEEPSEEK_PRESETS, useEngineMode, type DeepSeekPreset } from '@/context/EngineModeContext';

type VisionModel = { id: string; name: string; backend?: string; status: string };
export default function SettingsPage() {
  const { deepseekConfig, setDeepSeekConfig } = useEngineMode();
  const [models, setModels] = useState<VisionModel[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/vision/models', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (Array.isArray(result?.models)) setModels(result.models);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const [dsTesting, setDsTesting] = useState(false);
  const [dsTestResult, setDsTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const handlePresetChange = (preset: DeepSeekPreset) => {
    const meta = DEEPSEEK_PRESETS[preset];
    setDeepSeekConfig({
      ...deepseekConfig,
      preset,
      baseUrl: meta.baseUrl,
      model: meta.model,
    });
    setDsTestResult(null);
  };

  const handleTestDeepSeek = async () => {
    setDsTesting(true);
    setDsTestResult(null);
    try {
      const res = await fetch('/api/v1/deepseek/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_url: deepseekConfig.baseUrl,
          api_key: deepseekConfig.apiKey,
          model: deepseekConfig.model,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setDsTestResult({
        ok: true,
        text: `连通成功！模型 ${data.model} · 首响 ${data.latency_ms} ms · 回复：「${data.reply}」`,
      });
      message.success(`DeepSeek (${data.model}) 连通测试通过！`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '无法连接后端或 DeepSeek API';
      setDsTestResult({ ok: false, text: msg });
      message.error(msg);
    } finally {
      setDsTesting(false);
    }
  };

  return (
    <div>
      <PageHeader title="系统设置" subtitle="推理引擎、风险分级与诊断流程" />

      <Tabs
        defaultActiveKey="deepseek"
        items={[
          {
            key: 'deepseek',
            label: (
              <Space size={6}>
                <ExperimentOutlined />
                DeepSeek 引擎接入
              </Space>
            ),
            children: (
              <Row gutter={[14, 14]}>
                <Col xs={24} lg={14}>
                  <Card
                    size="small"
                    title="DeepSeek 配置"
                    extra={
                      <Space>
                        <span style={{ fontSize: 12, color: '#64707C' }}>启用报告生成</span>
                        <Switch
                          checked={deepseekConfig.enabled}
                          onChange={(enabled) => setDeepSeekConfig({ ...deepseekConfig, enabled })}
                        />
                      </Space>
                    }
                  >
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#4C6157', marginBottom: 6 }}>
                        运行方案
                      </div>
                      <Select
                        style={{ width: '100%' }}
                        value={deepseekConfig.preset}
                        onChange={(v) => handlePresetChange(v as DeepSeekPreset)}
                        options={(Object.keys(DEEPSEEK_PRESETS) as DeepSeekPreset[]).map((k) => ({
                          value: k,
                          label: DEEPSEEK_PRESETS[k].label,
                        }))}
                      />
                      <div style={{ fontSize: 11.5, color: '#7C9086', marginTop: 6 }}>
                        {DEEPSEEK_PRESETS[deepseekConfig.preset].desc}
                      </div>
                    </div>

                    <Row gutter={12}>
                      <Col xs={24} md={14}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#4C6157', marginBottom: 5 }}>
                          API Base URL
                        </div>
                        <Input
                          value={deepseekConfig.baseUrl}
                          onChange={(e) => setDeepSeekConfig({ ...deepseekConfig, baseUrl: e.target.value })}
                          placeholder="https://api.deepseek.com/v1 或 http://127.0.0.1:11434/v1"
                        />
                      </Col>
                      <Col xs={24} md={10}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#4C6157', marginBottom: 5 }}>
                          模型名称（Model）
                        </div>
                        <Input
                          value={deepseekConfig.model}
                          onChange={(e) => setDeepSeekConfig({ ...deepseekConfig, model: e.target.value })}
                          placeholder="deepseek-chat / deepseek-reasoner / deepseek-r1:1.5b"
                        />
                      </Col>
                    </Row>

                    <div style={{ marginTop: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#4C6157', marginBottom: 5 }}>
                        DeepSeek API Key（本地 Ollama 可留空）
                      </div>
                      <Input.Password
                        value={deepseekConfig.apiKey}
                        onChange={(e) => setDeepSeekConfig({ ...deepseekConfig, apiKey: e.target.value })}
                        placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
                      />
                    </div>

                    <Space style={{ marginTop: 14 }} wrap>
                      <Button type="primary" loading={dsTesting} onClick={handleTestDeepSeek}>
                        测试 DeepSeek 连通性
                      </Button>
                    </Space>

                    {dsTestResult && (
                      <div
                        style={{
                          marginTop: 12,
                          padding: '10px 12px',
                          borderRadius: 10,
                          fontSize: 12.5,
                          background: dsTestResult.ok ? '#ECFDF5' : '#FFF1F2',
                          border: `1px solid ${dsTestResult.ok ? '#A7F3D0' : '#FECDD3'}`,
                          color: dsTestResult.ok ? '#065F46' : '#BE123C',
                        }}
                      >
                        {dsTestResult.text}
                      </div>
                    )}
                  </Card>
                </Col>

              </Row>
            ),
          },
          {
            key: 'risk',
            label: <Space size={6}><DashboardOutlined />预警策略</Space>,
            children: (
              <Row gutter={[12, 12]}>
                <Col xs={24} lg={12}>
                  <Card size="small" title="风险融合权重">
                    <Descriptions size="small" column={1} bordered>
                      <Descriptions.Item label="视觉风险">{RISK_WEIGHTS.visual * 100}%</Descriptions.Item>
                      <Descriptions.Item label="环境风险">{RISK_WEIGHTS.env * 100}%</Descriptions.Item>
                      <Descriptions.Item label="趋势风险">{RISK_WEIGHTS.trend * 100}%</Descriptions.Item>
                    </Descriptions>
                  </Card>
                </Col>
                <Col xs={24} lg={12}>
                  <Card size="small" title="风险分级">
                    <Descriptions size="small" column={1} bordered>
                      <Descriptions.Item label="低风险">低于 35</Descriptions.Item>
                      <Descriptions.Item label="中风险">35–54</Descriptions.Item>
                      <Descriptions.Item label="高风险">55–74</Descriptions.Item>
                      <Descriptions.Item label="严重风险">75 及以上</Descriptions.Item>
                    </Descriptions>
                  </Card>
                </Col>
              </Row>
            ),
          },
          {
            key: 'model',
            label: <Space size={6}><RobotOutlined />视觉模型</Space>,
            children: (
              <Card size="small" title="已注册视觉模型">
                <Table
                  size="small"
                  pagination={false}
                  rowKey="id"
                  dataSource={models}
                  locale={{ emptyText: '暂无模型信息' }}
                  columns={[
                    { title: '名称', dataIndex: 'name' },
                    { title: '推理后端', dataIndex: 'backend', render: (value?: string) => value ?? '—' },
                    { title: '状态', dataIndex: 'status', render: (value: string) => value === 'ready' ? '可用' : '未加载' },
                  ]}
                />
              </Card>
            ),
          },
          {
            key: 'agent',
            label: <Space size={6}><ExperimentOutlined />诊断流程</Space>,
            children: (
              <Card size="small" title="诊断流程">
                <List
                  size="small"
                  dataSource={AGENT_PIPELINE_STAGES}
                  renderItem={(stage) => (
                    <List.Item><List.Item.Meta title={stage.label} description={stage.agent} /></List.Item>
                  )}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
