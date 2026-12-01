import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckSquareOutlined,
  ExperimentOutlined,
  PlusOutlined,
  ReadOutlined,
  SolutionOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Divider,
  Empty,
  Input,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Steps,
  Tag,
  Timeline,
  Typography,
  Upload,
  message,
} from 'antd';
import { BookOpen, Bot, Download, FileText, Loader2, Printer, Sparkles } from 'lucide-react';
import type { AgentKey, AgentTurn, ConsultSession } from '@/types/domain';
import { listDetections, listPlots, runConsult } from '@/api/services';
import { AGENT_NAMES, AGENT_ROLES } from '@/mock/consult';
import { FrameAnalysis } from '@/components/FrameAnalysis';
import { RiskTag } from '@/components/common';
import { PEST_META } from '@/utils/constants';
import { caseById } from '@/mock/knowledge';
import { AGENT_PIPELINE_STAGES, useEngineMode } from '@/context/EngineModeContext';
import {
  downloadReportMarkdown,
  printReportAsPdf,
} from '@/services/longReportGenerator';
import { DEMO_SAMPLES } from '@/data/demoSamples';

const AGENT_COLORS: Record<AgentKey, string> = {
  pest_evidence_officer: '#0F7A52',
  differential_officer: '#2563EB',
  plant_protection_expert: '#C67C16',
  field_management_officer: '#7C3AED',
};

const AGENT_AVATAR_BG: Record<AgentKey, string> = {
  pest_evidence_officer: '#E6F6EE',
  differential_officer: '#EFF6FF',
  plant_protection_expert: '#FEF7E6',
  field_management_officer: '#F3EEFF',
};

/** 多 会诊报告报告中心 & 四专家交互会诊室 */
export default function ConsultPage() {
  const [searchParams] = useSearchParams();
  const draft = useLocation().state;
  const sourceSample = DEMO_SAMPLES.find(sample => sample.id === draft?.sampleId);
  const {
    tasks,
    enqueueAgentTask,
    openReportByTaskId,
    completedCount,
    runningCount,
  } = useEngineMode();

  const [plotId, setPlotId] = useState(searchParams.get('plotId') ?? 'P01');
  const [plots, setPlots] = useState<Awaited<ReturnType<typeof listPlots>>>([]);
  const [detections, setDetections] = useState<Awaited<ReturnType<typeof listDetections>>>([]);
  const [detectionId, setDetectionId] = useState<string | undefined>();
  const [complaint, setComplaint] = useState<string>(draft?.complaint ?? DEMO_SAMPLES[0].defaultComplaint);
  const [useKb, setUseKb] = useState(true);
  const [useCase, setUseCase] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(draft?.image instanceof File ? draft.image : null);
  const [imageUrl, setImageUrl] = useState<string>();
  const [session, setSession] = useState<ConsultSession | null>(null);
  const [streamTurns, setStreamTurns] = useState<AgentTurn[]>([]);
  const [step, setStep] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    listPlots().then(setPlots);
  }, []);
  useEffect(() => {
    listDetections(plotId, 3).then((d) => {
      setDetections(d);
      setDetectionId(d.find(x => x.imageUrl && x.boxes.length)?.id ?? d.find(x => x.imageUrl)?.id ?? d[0]?.id);
    });
  }, [plotId]);

  useEffect(() => () => requestRef.current?.abort(), []);
  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const onPickImage = (file: File) => {
    setImageFile(file);
    return false;
  };

  const selectedDet = useMemo(
    () => detections.find((d) => d.id === detectionId),
    [detections, detectionId],
  );

  const sampleUrl = sourceSample?.imageUrl ?? selectedDet?.imageUrl;
  const startLiveConsult = async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    const started = performance.now();
    setPhase('running');
    setSession(null);
    setStreamTurns([]);
    setElapsedMs(null);
    setStep(0);
    setStatusText('正在提交会诊材料');
    try {
      let image = imageFile;
      if (!image) {
        if (!sampleUrl) throw new Error('这条记录没有原图，请上传会诊照片');
        const photo = await fetch(sampleUrl, { signal: controller.signal });
        if (!photo.ok) throw new Error('无法获取会诊样本，请上传照片后重试');
        const blob = await photo.blob();
        image = new File([blob], 'rice-sample.jpg', { type: blob.type });
      }
      const result = await runConsult({
        plotId,
        detectionId: imageFile || sourceSample ? undefined : detectionId,
        complaint,
        useKnowledgeBase: useKb,
        useCaseLibrary: useCase,
        image,
      }, (event) => {
        if (controller.signal.aborted) return;
        if (event.message) setStatusText(event.message);
        if (event.step !== undefined) setStep(event.step);
        const turn = event.turn;
        if (turn) setStreamTurns((entries) => [...entries, turn]);
      }, controller.signal);
      if (controller.signal.aborted) return;
      setSession(result);
      setElapsedMs(performance.now() - started);
      setPhase('done');
      message.success('会诊已完成');
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatusText(error instanceof Error ? error.message : '会诊未能完成');
      setPhase('error');
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  };

  const reportMarkdown = session?.reportMarkdown;
  const downloadConsultReport = () => {
    if (!reportMarkdown || !session) return;
    const url = URL.createObjectURL(new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '水稻会诊报告-' + session.id + '.md';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const printConsultReport = () => {
    if (!reportMarkdown) return;
    const preview = window.open('', '_blank', 'width=900,height=720');
    if (!preview) {
      message.warning('请允许打开打印窗口');
      return;
    }
    preview.opener = null;
    preview.document.title = '水稻病虫害会诊报告';
    const body = preview.document.createElement('pre');
    body.textContent = reportMarkdown;
    const typography = preview.document.createElement('link');
    typography.rel = 'stylesheet';
    typography.href = '/fonts/field-type.css';
    body.style.cssText = 'white-space:pre-wrap;word-break:break-word;font:500 16px/1.95 var(--reading-type);padding:24px';
    typography.onload = () => { void preview.document.fonts.ready.then(() => preview.print()); };
    typography.onerror = () => preview.print();
    preview.document.head.append(typography);
    preview.document.body.append(body);
    preview.focus();
  };

  return (
    <div>
      <section className="capture-title">
        <h1>专家会诊</h1>
      </section>
      {/* 交互式四专家多轮会诊台 */}
      <Row gutter={[14, 14]}>
        <Col xs={24} lg={7}>
          <Card size="small" title={<Space><SolutionOutlined /> 会诊材料</Space>}>
            <Descriptions size="small" column={1} styles={{ label: { width: 64 } }}>
              <Descriptions.Item label="地块">
                <Select
                  size="small"
                  style={{ width: '100%' }}
                  disabled={phase === 'running'}
                  value={plotId}
                  onChange={setPlotId}
                  options={plots.map((p) => ({ value: p.id, label: `${p.id} ${p.name}` }))}
                />
              </Descriptions.Item>
              {!imageFile && !sourceSample && <Descriptions.Item label="检测帧">
                <Select
                  size="small"
                  style={{ width: '100%' }}
                  disabled={phase === 'running'}
                  value={detectionId}
                  onChange={setDetectionId}
                  options={detections.slice(0, 8).map((d) => ({
                    value: d.id,
                    label: `${d.id} ${d.boxes.length} 目标 风险${d.visualRisk}`,
                  }))}
                />
              </Descriptions.Item>}
            </Descriptions>
            <Divider style={{ margin: '10px 0' }} />
            <div style={{ fontSize: 14, color: '#294335', marginBottom: 6 }}>
              田间照片（未上传时使用关联样本）
            </div>
            <Upload accept="image/*" showUploadList={false} beforeUpload={onPickImage} disabled={phase === 'running'}>
              {imageUrl || sourceSample ? (
                <img src={imageUrl ?? sampleUrl} alt="待会诊照片" style={{ width: 92, height: 92, objectFit: 'cover', borderRadius: 10 }} />
              ) : (
                <div
                  style={{
                    width: 92,
                    height: 92,
                    border: '1.5px dashed #BDD3C7',
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#294335',
                    fontSize: 14,
                    background: '#FAFDFB',
                    cursor: 'pointer',
                  }}
                >
                  <PlusOutlined style={{ fontSize: 18, marginBottom: 4 }} />
                  上传照片
                </div>
              )}
            </Upload>
            <div style={{ fontSize: 14, color: '#294335', margin: '12px 0 6px' }}>田间主诉与观察描述</div>
            <Input.TextArea
              rows={4}
              value={complaint}
              disabled={phase === 'running'}
              onChange={(e) => setComplaint(e.target.value)}
              maxLength={300}
              showCount
            />
            <Space style={{ marginTop: 10 }} direction="vertical" size={4}>
              <Checkbox checked={useKb} disabled={phase === 'running'} onChange={(e) => setUseKb(e.target.checked)}>
                <Space size={4}><ReadOutlined style={{ color: '#0F7A52' }} /> 检索植保知识库（RAG）</Space>
              </Checkbox>
              <Checkbox checked={useCase} disabled={phase === 'running'} onChange={(e) => setUseCase(e.target.checked)}>
                <Space size={4}><CheckSquareOutlined style={{ color: '#0F7A52' }} /> 匹配历史验证病例库</Space>
              </Checkbox>
            </Space>

            <Space direction="vertical" style={{ width: '100%', marginTop: 14 }} size={8}>
              <Button
                type="primary"
                block
                icon={<ExperimentOutlined />}
                loading={phase === 'running'}
                disabled={!complaint.trim()}
                onClick={startLiveConsult}
                style={{ background: '#0F7A52', border: 'none', height: 38, fontWeight: 700 }}
              >
                开始专家会诊
              </Button>
            </Space>

          </Card>

          {selectedDet && !imageFile && !sourceSample && (
            <Card size="small" title={`关联影像 ${selectedDet.id}`} style={{ marginTop: 14 }}>
              <FrameAnalysis
                boxes={[]}
                imageUrl={imageUrl ?? sampleUrl}
                showBoxes={false}
                modeTag={imageUrl ? '上传影像' : '关联样本'}
                height={196}
                label={selectedDet.cameraId}
              />
            </Card>
          )}
        </Col>

        {/* 中间：四专家会诊实况 */}
        <Col xs={24} lg={10}>
          <Card
            size="small"
            title="专家会诊过程"
            extra={elapsedMs !== null && <Tag>总耗时 {(elapsedMs / 1000).toFixed(1)} 秒</Tag>}
          >
            {phase === 'idle' && (
              <Empty
                description="提交影像与症状后，专家意见会依次显示在这里"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ marginTop: 48 }}
              />
            )}
            {phase === 'running' && (
              <>
                <Space role="status" style={{ marginBottom: 14, color: '#294335' }}>
                  <Spin size="small" />
                  {statusText}
                </Space>
                <Steps
                  size="small"
                  current={step}
                  style={{ marginBottom: 18 }}
                  items={[
                    { title: '初步会诊' },
                    { title: '鉴别复核' },
                    { title: '报告生成' },
                  ]}
                />
              </>
            )}
            {phase === 'error' && <Alert type="error" showIcon message={statusText} style={{ marginBottom: 12 }} />}
            {streamTurns.length > 0 && (
              <>
                <Timeline
                  items={streamTurns.map((t) => ({
                    dot: (
                      <Avatar
                        size={24}
                        style={{
                          background: AGENT_AVATAR_BG[t.agent],
                          color: AGENT_COLORS[t.agent],
                          fontSize: 14,
                          fontWeight: 700,
                        }}
                      >
                        {AGENT_NAMES[t.agent].slice(0, 1)}
                      </Avatar>
                    ),
                    children: (
                      <div
                        className="agent-fields"
                        style={{
                          border: '1px solid #E4EFE9',
                          borderRadius: 11,
                          padding: '10px 13px',
                          background: '#FAFDFB',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                          <span style={{ fontWeight: 700, fontSize: 14, color: AGENT_COLORS[t.agent] }}>
                            {AGENT_NAMES[t.agent]}
                          </span>
                          <Tag style={{ fontSize: 14 }}>第 {t.round} 轮</Tag>
                          {t.usedFallback && <Tag>规则辅助</Tag>}
                          {t.latencyMs !== null && !t.usedFallback && (
                            <span className="num" style={{ fontSize: 14, color: '#294335', marginLeft: 'auto' }}>
                              {t.latencyMs} ms
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 14, color: '#294335', marginBottom: 6 }}>{AGENT_ROLES[t.agent]}</div>
                        {t.fields.map((f) => (
                          <div key={f.label} style={{ marginBottom: 6 }}>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#384C42', marginBottom: 3 }}>
                              {f.label}
                            </div>
                            {f.items.map((item, i) => (
                              <div key={i} className="agent-field-item">
                                {item}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ),
                  }))}
                />
              </>
            )}
          </Card>
        </Col>

        {/* 右侧：会诊摘要与导出 */}
        <Col xs={24} lg={7}>
          <Card size="small" title="结论与报告">
            {session?.conclusion ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                  {session.conclusion.diagnosisLabel && <Tag color="green">{session.conclusion.diagnosisLabel}</Tag>}
                  <RiskTag level={session.conclusion.riskLevel} />
                  {session.conclusion.confidence !== null
                    ? <span>置信度 {(session.conclusion.confidence * 100).toFixed(0)}%</span>
                    : session.conclusion.confidenceLabel && <span>置信度 {session.conclusion.confidenceLabel}</span>}
                  {session.usedFallback && <Tag>包含规则辅助环节</Tag>}
                </div>
                <Typography.Paragraph style={{ fontSize: 15, color: '#24382F', lineHeight: 1.9 }}>
                  {session.conclusion.judgment}
                </Typography.Paragraph>
                <Divider style={{ margin: '10px 0' }} />
                {[
                  { title: '关键证据链', items: session.conclusion.evidence },
                  { title: '精准防治措施', items: session.conclusion.measures },
                  { title: '水肥与田管建议', items: session.conclusion.fieldAdvice },
                ].map((blk) => (
                  <div key={blk.title} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0F7A52', marginBottom: 4 }}>
                      {blk.title}
                    </div>
                    {blk.items.map((it, i) => (
                      <div key={i} className="agent-field-item">
                        {it}
                      </div>
                    ))}
                  </div>
                ))}
                {session.similarCases.length > 0 && (
                  <>
                    <Divider style={{ margin: '10px 0' }} />
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#294335', marginBottom: 5 }}>相似历史病例</div>
                    {session.similarCases.map((c) => {
                      const rec = caseById(c.caseId);
                      return (
                        <div key={c.caseId} style={{ fontSize: 14, display: 'flex', gap: 6, marginBottom: 4 }}>
                          <span className="num" style={{ color: '#0F7A52', fontWeight: 700 }}>{c.caseId}</span>
                          <span style={{ color: '#294335' }}>
                            相似度 {(c.similarity * 100).toFixed(0)}% {rec?.diagnosis ? PEST_META[rec.diagnosis].name : ''}
                          </span>
                        </div>
                      );
                    })}
                  </>
                )}

                {reportMarkdown && (
                  <Space wrap style={{ width: '100%', marginTop: 12 }}>
                    <Button type="primary" icon={<FileText size={14} />} onClick={() => setReportOpen(true)}>
                      查看会诊报告
                    </Button>
                    <Button icon={<Download size={14} />} onClick={downloadConsultReport}>
                      导出 Markdown
                    </Button>
                  </Space>
                )}
              </>
            ) : (
              <Empty description="等待会诊报告" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ marginTop: 40 }} />
            )}
          </Card>
        </Col>
      </Row>
      <details className="consult-archive"><summary>后台报告库（{tasks.length}）</summary>
      {/* 已生成 / 进行中的长文档报告库卡片带 */}
      <Card
        size="small"
        style={{ marginBottom: 14 }}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <BookOpen size={15} color="#0F7A52" />
            后台报告库
          </span>
        }
      >
        <Row gutter={[12, 12]}>
          {tasks.map((task) => {
            const isDone = task.status === 'completed' && task.report;
            const stage = AGENT_PIPELINE_STAGES[task.stageIndex];
            return (
              <Col xs={24} md={12} xl={8} key={task.id}>
                <div
                  style={{
                    borderRadius: 14,
                    padding: 14,
                    background: isDone ? '#FAFDFB' : '#FFFBF0',
                    border: `1px solid ${isDone ? '#D6EAE0' : '#F3DC9B'}`,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', gap: 11, alignItems: 'center' }}>
                    {task.imageUrl && <img
                      src={task.imageUrl}
                      alt={task.title}
                      style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
                    />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#0F241B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {task.title}
                      </div>
                      <div style={{ fontSize: 14, color: '#294335', marginTop: 2 }}>
                        {isDone
                          ? `${task.report!.reportNo} 约 ${task.report!.wordCount} 字`
                          : `${stage.agent} ${stage.label}`}
                      </div>
                      <div style={{ marginTop: 5 }}>
                        {isDone ? (
                          <RiskTag level={task.report!.riskLevel} score={task.report!.compositeRisk} />
                        ) : (
                          <Tag color="gold" icon={<Loader2 size={11} className="rg-spin" style={{ marginRight: 4 }} />}>
                            后台解析 {task.progress}%
                          </Tag>
                        )}
                      </div>
                    </div>
                  </div>

                  {!isDone ? (
                    <Progress percent={task.progress} size="small" strokeColor={{ from: '#D99429', to: '#10B981' }} />
                  ) : (
                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                      <Button
                        type="primary"
                        size="small"
                        icon={<FileText size={13} />}
                        onClick={() => openReportByTaskId(task.id)}
                        style={{ flex: 1, background: '#0F7A52', border: 'none' }}
                      >
                        阅读报告
                      </Button>
                      <Button
                        size="small"
                        icon={<Download size={13} />}
                        onClick={() => downloadReportMarkdown(task.report!)}
                      >
                        .md
                      </Button>
                      <Button
                        size="small"
                        icon={<Printer size={13} />}
                        onClick={() => printReportAsPdf(task.report!)}
                      >
                        PDF
                      </Button>
                    </div>
                  )}
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>
      </details>
      <Modal
        open={reportOpen}
        title="水稻病虫害会诊报告"
        width={860}
        onCancel={() => setReportOpen(false)}
        footer={
          <Space>
            <Button onClick={downloadConsultReport}>导出 Markdown</Button>
            <Button icon={<Printer size={14} />} onClick={printConsultReport}>打印或保存 PDF</Button>
          </Space>
        }
      >
        {session?.report?.map((section, index) => (
          <section key={section.heading + index}>
            <Typography.Title level={5}>{section.heading}</Typography.Title>
            <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{section.body}</Typography.Paragraph>
          </section>
        ))}
      </Modal>
    </div>
  );
}
