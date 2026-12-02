import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileTextOutlined,
  InboxOutlined,
  PictureOutlined,
  SearchOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Input,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Upload,
  message,
} from 'antd';
import type { UploadFile } from 'antd';
import {
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { PestKey } from '@/types/domain';
import SharePhotoResult from '@/components/SharePhotoResult';
import { FrameAnalysis } from '@/components/FrameAnalysis';
import { PEST_META } from '@/utils/constants';
import { plots } from '@/mock/farm';
import { classifyImage, diagnoseByText, sharePhotoResult } from '@/api/services';
import type { ClassifyResult, TextDiagnosisResult } from '@/api/services';
import {
  DEMO_SAMPLES,
  getQuickActionForPest,
  type DemoSample,
} from '@/data/demoSamples';
import { AGENT_PIPELINE_STAGES, useEngineMode } from '@/context/EngineModeContext';
import { downloadReportMarkdown } from '@/services/longReportGenerator';

const { TextArea } = Input;

const SOTA_MODEL_ID = 'rice_cls_sota';
const MODEL_PESTS: Partial<Record<string, PestKey | 'healthy'>> = {
  brown_spot: 'brown_spot',
  healthy: 'healthy',
  leaf_blast: 'rice_blast',
  bacterial_leaf_streak: 'bacterial_streak',
};

/** ===== 核心标签页：在线 YOLO 极速响应 × 离线 Agent 后台长文档 ===== */
function DualEngineImageStudio() {
  const [searchParams] = useSearchParams();
  const {
    engineMode,
    setEngineMode,
    enqueueAgentTask,
    tasks,
    openReportByTaskId,
  } = useEngineMode();

  const navigate = useNavigate();
  const initialSample = DEMO_SAMPLES.find(s => s.id === searchParams.get('sample')) ?? DEMO_SAMPLES[0];
  useEffect(() => {
    if (searchParams.has('sample')) setEngineMode('online_yolo');
  }, [searchParams, setEngineMode]);
  const [selectedSample, setSelectedSample] = useState<DemoSample | null>(initialSample);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const autoSendPhone = useRef<HTMLInputElement>(null);
  const [originFile, setOriginFile] = useState<File | null>(null);
  const [plotId, setPlotId] = useState<string>(searchParams.get('plotId') ?? initialSample.plotId);
  const [complaint, setComplaint] = useState<string>(initialSample.defaultComplaint);

  const [scanning, setScanning] = useState(false);
  const [yoloResult, setYoloResult] = useState<(ClassifyResult & { pest: PestKey | 'healthy' }) | null>(null);
  const [classificationError, setClassificationError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const [history, setHistory] = useState<
    { id: string; name: string; mode: 'YOLO' | 'Agent'; time: string; summary: string; latency: string }[]
  >([]);

  const currentImageUrl = customImageUrl ?? selectedSample?.imageUrl ?? DEMO_SAMPLES[0].imageUrl;
  const currentLabel = originFile?.name || selectedSample?.title || '田间样本';
  const isOnlineYolo = engineMode === 'online_yolo';
  const unsupportedSample = selectedSample?.pest === 'sheath_blight';
  const previewOnly = isOnlineYolo && unsupportedSample;

  useEffect(() => {
    if (customImageUrl) return () => URL.revokeObjectURL(customImageUrl);
  }, [customImageUrl]);

  const handlePickSample = (sample: DemoSample) => {
    setSelectedSample(sample);
    setCustomImageUrl(null);
    setOriginFile(null);
    setPlotId(sample.plotId);
    setComplaint(sample.defaultComplaint);
    setYoloResult(null);
    setClassificationError(null);
    setRequestVersion((version) => version + 1);
  };

  const handleCustomUpload = (f: UploadFile) => {
    const raw = (f.originFileObj ?? f) as File;
    setSelectedSample(null);
    setCustomImageUrl(URL.createObjectURL(raw));
    setOriginFile(raw);
    setComplaint('');
    setYoloResult(null);
    setClassificationError(null);
    setRequestVersion((version) => version + 1);
  };

  useEffect(() => {
    if (!isOnlineYolo || unsupportedSample || (!selectedSample && !originFile)) {
      setScanning(false);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    setYoloResult(null);
    setClassificationError(null);
    setScanning(true);

    async function classifySelection() {
      try {
        let file = originFile;
        if (!file && selectedSample) {
          const response = await fetch(selectedSample.imageUrl, { signal });
          if (!response.ok) throw new Error('无法读取样本图片');
          const image = await response.blob();
          file = new File([image], selectedSample.name, { type: image.type });
        }
        if (!file || signal.aborted) return;

        const result = await classifyImage(file, SOTA_MODEL_ID, signal, Boolean(originFile));
        if (signal.aborted) return;
        const pest = MODEL_PESTS[result.top1Class];
        if (!pest) throw new Error('模型返回了未知的分类标签');
        setYoloResult({ ...result, pest });
        const name = pest === 'healthy' ? '健康水稻' : PEST_META[pest].name;
        const entry = {
          id: `H-${Date.now()}`,
          name: selectedSample?.title ?? result.filename,
          mode: 'YOLO' as const,
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          summary: `${name} ${(result.top1Confidence * 100).toFixed(1)}%`,
          latency: `${result.inferenceMs}ms`,
        };
        setHistory((prev) => [entry, ...prev].slice(0, 6));
        if (originFile && result.shareId && autoSendPhone.current?.checked) {
          try {
            await sharePhotoResult(result.shareId, 'phone');
            if (!signal.aborted) message.success('结果已发布到手机接收页');
          } catch (err) {
            if (!signal.aborted) message.error(err instanceof Error ? err.message : '发送失败，请点击发送到手机重试');
          }
        }
      } catch (error) {
        if (!signal.aborted) setClassificationError(error instanceof Error ? error.message : '分类请求失败');
      } finally {
        if (!signal.aborted) setScanning(false);
      }
    }

    void classifySelection();
    return () => controller.abort();
  }, [isOnlineYolo, originFile, requestVersion, selectedSample, unsupportedSample]);

  const triggerAgentBackground = () => {
    const inferredPest: PestKey | 'healthy' =
      yoloResult?.pest ?? selectedSample?.pest ?? 'rice_blast';
    const inferredBoxes = yoloResult ? [] : selectedSample?.boxes ?? [];
    const task = enqueueAgentTask({
      plotId,
      pest: inferredPest,
      boxes: inferredBoxes,
      complaint: complaint.trim() || selectedSample?.defaultComplaint || '田间水稻叶片疑似病害深度解析请求。',
      imageUrl: currentImageUrl,
      title: `${plots.find((p) => p.id === plotId)?.name ?? plotId} ${currentLabel}`,
    });
    setHistory((prev) =>
      [
        {
          id: task.id,
          name: currentLabel,
          mode: 'Agent' as const,
          time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          summary: '已进入后台多 Agent 队列 正在生成报告',
          latency: '后台异步',
        },
        ...prev,
      ].slice(0, 6),
    );
    message.info('已提交会诊，报告生成后会通知你。');
  };

  const sampleMismatch = selectedSample && yoloResult && selectedSample.pest !== yoloResult.pest;
  const quickAction = selectedSample && !sampleMismatch
    ? selectedSample.quickAction
    : getQuickActionForPest(yoloResult?.pest ?? 'rice_blast');

  return (
    <div>
      <section className="capture-title">
        <h1>影像识别</h1>
        <div className="mode-options" role="group" aria-label="识别方式">
          <button type="button" aria-pressed={isOnlineYolo} onClick={() => setEngineMode('online_yolo')}>影像分类</button>
          <button type="button" aria-pressed={!isOnlineYolo} onClick={() => setEngineMode('offline_agent')}>会诊报告</button>
        </div>
      </section>

      {/* 真实水稻高清病害样本选择带（一排视觉精美的实拍缩略图卡） */}
      <Card
        size="small"
        style={{ marginBottom: 14 }}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} color="#0F7A52" />
            水稻田间样本
          </span>
        }
      >
        <div className="rg-sample-grid">
          {DEMO_SAMPLES.map(sample => (
            <button type="button" className="specimen-tile" key={sample.id}
              aria-pressed={selectedSample?.id === sample.id && !customImageUrl}
              onClick={() => handlePickSample(sample)}>
              <img src={sample.imageUrl} alt="" />
              <span>{sample.title}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* 主双栏工作台：左侧视觉 HUD + 上传控台 ｜ 右侧动态引擎结果区 */}
      <Row gutter={[14, 14]}>
        {/* 左侧 13 栏：Vision HUD + 自定义上传与参数 */}
        <Col xs={24} lg={previewOnly ? 24 : 13}>
          <Card
            size="small"
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <PictureOutlined style={{ color: '#0F7A52' }} />
                {isOnlineYolo ? '监测图像' : '离线待解析样本预览'}
              </span>
            }
            extra={
              <Space size={8}>
                <Select
                  size="small"
                  value={plotId}
                  onChange={setPlotId}
                  style={{ width: 156 }}
                  options={plots.map((p) => ({ value: p.id, label: `${p.id} ${p.name}` }))}
                />
                {previewOnly ? null : isOnlineYolo ? (
                  <Button
                    type="primary"
                    size="small"
                    icon={<Zap size={13} />}
                    loading={scanning}
                    onClick={() => setRequestVersion((version) => version + 1)}
                    style={{ background: '#0F7A52', border: 'none' }}
                  >
                    重新分类
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    size="small"
                    icon={<Bot size={13} />}
                    onClick={triggerAgentBackground}
                    style={{ background: '#C67C16', border: 'none' }}
                  >
                    提交 Agent 后台解析
                  </Button>
                )}
              </Space>
            }
          >
            {previewOnly ? (
              <img
                src={currentImageUrl}
                alt={currentLabel}
                style={{ display: 'block', width: '100%', height: 370, objectFit: 'cover', borderRadius: 14 }}
              />
            ) : (
              <FrameAnalysis
                boxes={[]}
                imageUrl={currentImageUrl}
                height={370}
                scanning={isOnlineYolo && scanning}
                showBoxes={false}
                classification={isOnlineYolo}
                modeTag={isOnlineYolo ? 'YOLO 融合分类' : '会诊影像'}
                inferenceMs={isOnlineYolo ? yoloResult?.inferenceMs : undefined}
                label={currentLabel}
              />
            )}

            {/* 拖拽上传自定义照片 + 田间主诉 */}
            <Row gutter={[12, 12]} style={{ marginTop: 14 }}>
              <Col xs={24} md={10}>
                <Upload.Dragger
                  accept="image/*"
                  maxCount={1}
                  showUploadList={false}
                  customRequest={({ file: f }) => handleCustomUpload(f as UploadFile)}
                  style={{ padding: '6px 8px', background: '#FAFDFB', borderColor: '#CBE0D4' }}
                >
                  <InboxOutlined style={{ color: '#0F7A52', fontSize: 26 }} />
                  <div style={{ fontSize: 14, fontWeight: 600, color: '#13241C', marginTop: 4 }}>
                    上传田间照片
                  </div>
                  <div style={{ fontSize: 14, color: '#294335' }}>支持 JPG 和 PNG</div>
                </Upload.Dragger>
                {isOnlineYolo && <label style={{ display: 'block', marginTop: 8 }}>
                  <input type="checkbox" ref={autoSendPhone} /> 识别后自动发送到手机
                </label>}
              </Col>
              <Col xs={24} md={14}>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#294335', marginBottom: 5 }}>
                  田间症状与环境记录
                </div>
                <TextArea
                  rows={3}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="记录病斑变化、近期降雨或施肥情况"
                  style={{ borderRadius: 10 }}
                />
              </Col>
            </Row>
          </Card>

        </Col>

        {/* 右侧 11 栏：根据模式动态展现【YOLO 极速响应卡】或【Agent 后台长文档控制台】 */}
        <Col xs={24} lg={11} style={previewOnly ? { display: 'none' } : undefined}>
          {isOnlineYolo ? (
            /* ===== 在线模式右侧：YOLO 极速响应与秒级处方 ===== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Card
                size="small"
                title={
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#0F7A52' }}>
                    <Zap size={15} />
                    监测结果
                  </span>
                }
                extra={
                  yoloResult && (
                    <Tag color="green" className="num" style={{ fontWeight: 700, margin: 0 }}>
                      耗时 {yoloResult.inferenceMs} ms
                    </Tag>
                  )
                }
              >
                {yoloResult ? (
                  <>
                    {/* 主病害醒目横幅 */}
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        background:
                          yoloResult.pest === 'healthy'
                            ? 'linear-gradient(135deg, #ECFDF5 0%, #F4FBF7 100%)'
                            : 'linear-gradient(135deg, #FFF5F6 0%, #FFF9F5 100%)',
                        border: `1px solid ${yoloResult.pest === 'healthy' ? '#A7F3D0' : '#FECDD3'}`,
                        marginBottom: 14,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {yoloResult.pest === 'healthy' ? (
                            <ShieldCheck size={20} color="#0F7A52" />
                          ) : (
                            <ShieldAlert size={20} color="#E11D48" />
                          )}
                          <div>
                            <div style={{ fontSize: 17, fontWeight: 800, color: '#0F241B' }}>
                              {yoloResult.pest === 'healthy'
                                ? '健康水稻'
                                : PEST_META[yoloResult.pest].name}
                            </div>
                            <div style={{ fontSize: 14, color: '#294335', fontStyle: 'italic' }}>
                              {yoloResult.pest === 'healthy'
                                ? 'Oryza sativa Healthy Baseline'
                                : PEST_META[yoloResult.pest].latin}
                            </div>
                          </div>
                        </div>
                        <Tag color="green">{(yoloResult.top1Confidence * 100).toFixed(2)}%</Tag>
                      </div>
                    </div>

                    {originFile && yoloResult.shareId && <SharePhotoResult key={yoloResult.shareId} id={yoloResult.shareId} />}
                    {sampleMismatch && selectedSample && <Alert type="warning" showIcon
                      message="分类结果与样本标注不一致"
                      description={'这张样本标注为' + (selectedSample.pest === 'healthy' ? '健康水稻' : PEST_META[selectedSample.pest].name) + '，请复核原图。'}
                      style={{ marginBottom: 14 }} />}
                    {!sampleMismatch && (
                      <div
                        style={{
                          borderRadius: 12,
                          padding: 15,
                          background: '#F7FBF8',
                          border: '1px solid #DCEBE2',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: '#0F7A52', marginBottom: 8 }}>
                          <FlaskConical size={15} />
                          参考处置 {quickAction.headline}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 14, color: '#24382F' }}>
                          <div>
                            <b style={{ color: '#0F241B' }}>首选药剂：</b>
                            {quickAction.drug}
                          </div>
                          <div>
                            <b style={{ color: '#0F241B' }}>推荐剂量：</b>
                            {quickAction.dosage}
                          </div>
                          <div>
                            <b style={{ color: '#0F241B' }}>施药窗口：</b>
                            <span style={{ color: '#C67C16', fontWeight: 600 }}>{quickAction.window}</span>
                          </div>
                          <div style={{ fontSize: 14, color: '#294335', paddingTop: 4, borderTop: '1px dashed #D8E7DE' }}>
                            农艺提示：{quickAction.tip}
                          </div>
                        </div>
                      </div>
                    )}

                    <Button type="primary" block icon={<Bot size={15} />}
                      onClick={() => navigate('/consult?plotId=' + encodeURIComponent(plotId), { state: {
                        image: originFile, sampleId: selectedSample?.id,
                        complaint: complaint.trim() || '请结合这张影像和初筛结果复核叶片情况。',
                      } })}>
                      转专家会诊
                    </Button>
                  </>
                ) : classificationError ? (
                  <Alert type="error" showIcon message="融合分类失败" description={classificationError} />
                ) : (
                  <Empty
                    description={scanning ? '正在运行双模型融合分类…' : '选择样本或上传照片开始分类'}
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </Card>
            </div>
          ) : (
            /* ===== 离线模式右侧：Agent 后台深度解析与长文档输出队列 ===== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Card
                size="small"
                title={
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#B47612' }}>
                    <Bot size={16} />
                    会诊报告
                  </span>
                }
              >
                <Button type="primary" onClick={triggerAgentBackground} style={{ marginBottom: 16 }}>提交样本会诊</Button>

                {/* 实时后台队列列表 */}
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0F241B', marginBottom: 10 }}>
                  会诊记录（{tasks.length}）
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
                  {tasks.map((task) => {
                    const isDone = task.status === 'completed';
                    const stage = AGENT_PIPELINE_STAGES[task.stageIndex];
                    return (
                      <div
                        key={task.id}
                        style={{
                          borderRadius: 12,
                          padding: 13,
                          background: isDone ? '#F6FBF8' : '#FFFBF0',
                          border: `1px solid ${isDone ? '#CBE8D8' : '#F6DC97'}`,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                          {task.imageUrl && <img
                            src={task.imageUrl}
                            alt={task.title}
                            style={{ width: 52, height: 52, borderRadius: 9, objectFit: 'cover', flexShrink: 0 }}
                          />}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontSize: 14, fontWeight: 700, color: '#0F241B' }}>{task.title}</span>
                              <span className="num" style={{ fontSize: 14, color: '#294335' }}>
                                {task.createdAt}
                              </span>
                            </div>

                            {!isDone ? (
                              <div style={{ marginTop: 6 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, color: '#B47612', fontWeight: 600 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <Loader2 size={13} className="rg-spin" />
                                    {stage.agent} {stage.label}
                                  </span>
                                  <span className="num">{task.progress}%</span>
                                </div>
                                <Progress
                                  percent={task.progress}
                                  size="small"
                                  showInfo={false}
                                  strokeColor={{ from: '#D99429', to: '#10B981' }}
                                  style={{ margin: '4px 0 3px' }}
                                />
                                <div style={{ fontSize: 14, color: '#294335' }}>{task.stageText}</div>
                              </div>
                            ) : (
                              <div style={{ marginTop: 6 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 14, color: '#0F7A52', fontWeight: 600 }}>
                                  <CheckCircle2 size={13} />
                                  {task.stageText}
                                </div>
                                <Space size={8} style={{ marginTop: 8 }}>
                                  <Button
                                    size="small"
                                    type="primary"
                                    icon={<FileText size={13} />}
                                    onClick={() => openReportByTaskId(task.id)}
                                    style={{ background: '#0F7A52', border: 'none' }}
                                  >
                                    查看报告
                                  </Button>
                                  {task.report && (
                                    <Button
                                      size="small"
                                      icon={<Download size={13} />}
                                      onClick={() => downloadReportMarkdown(task.report!)}
                                    >
                                      下载 .md
                                    </Button>
                                  )}
                                </Space>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          )}

          {/* 近期双引擎调度流水 */}
          <Card
            size="small"
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} color="#0F7A52" />
                本次识别记录
              </span>
            }
            style={{ marginTop: 14 }}
          >
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={history}
              columns={[
                {
                  title: '引擎',
                  dataIndex: 'mode',
                  width: 72,
                  render: (m: 'YOLO' | 'Agent') => (
                    <Tag color={m === 'YOLO' ? 'green' : 'gold'} style={{ margin: 0, fontWeight: 700 }}>
                      {m}
                    </Tag>
                  ),
                },
                { title: '样本', dataIndex: 'name', ellipsis: true },
                { title: '输出摘要', dataIndex: 'summary', ellipsis: true },
                {
                  title: '耗时',
                  dataIndex: 'latency',
                  width: 76,
                  render: (v: string) => <span className="num" style={{ fontSize: 14, color: '#0F7A52' }}>{v}</span>,
                },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

/** ===== 症状诊断标签页 ===== */
function TextDiagnosisTab() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TextDiagnosisResult | null>(null);

  const handleDiagnose = async () => {
    if (!text.trim()) {
      message.warning('请输入症状描述');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await diagnoseByText(text);
      setResult(res);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '诊断失败');
    } finally {
      setLoading(false);
    }
  };

  const sampleTexts = [
    '叶片出现褐色梭形病斑，中央灰白，边缘褐色并带有淡黄色晕圈',
    '近水面叶鞘出现大片云纹状灰白斑，早晨可见白色菌丝缠绕',
    '大风阵雨后叶片沿叶脉出现细长暗绿色半透明水渍条斑与黄色菌脓',
  ];

  return (
    <Row gutter={[14, 14]}>
      <Col xs={24} lg={11}>
        <Card size="small" title="田间症状自然语言输入">
          <TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder="请描述观察到的水稻病害特征，例如：叶片出现褐色梭形病斑，中央灰白…"
            maxLength={500}
            showCount
          />
          <Space style={{ marginTop: 12 }} wrap>
            <Button type="primary" icon={<SearchOutlined />} loading={loading} onClick={handleDiagnose}>
              快速匹配症状
            </Button>
          </Space>
          <Divider style={{ margin: '14px 0 10px' }} />
          <div style={{ fontSize: 14, fontWeight: 600, color: '#294335', marginBottom: 8 }}>
            一键填入典型症状描述
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sampleTexts.map((s, i) => (
              <div
                key={i}
                onClick={() => setText(s)}
                style={{
                  cursor: 'pointer',
                  padding: '8px 11px',
                  borderRadius: 9,
                  border: '1px solid #DFEAE4',
                  background: '#FAFDFB',
                  fontSize: 14,
                  color: '#2B3D34',
                }}
              >
                {s}
              </div>
            ))}
          </div>
        </Card>
      </Col>

      <Col xs={24} lg={13}>
        {result ? (
          <Card size="small" title="症状匹配结论">
            <Alert
              type={result.riskLevel === 'critical' || result.riskLevel === 'high' ? 'error' : 'warning'}
              showIcon
              message={result.summary}
              style={{ marginBottom: 12 }}
            />
            {result.topMatch && (
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#0F241B', marginBottom: 6 }}>
                  {result.topMatch.diseaseName}{' '}
                  <span style={{ fontSize: 14, color: '#294335', fontWeight: 400 }}>{result.topMatch.diseaseNameEn}</span>
                </div>
                <div style={{ marginBottom: 10 }}>
                  {result.topMatch.matchedKeywords.map((kw) => (
                    <Tag key={kw} color="green">{kw}</Tag>
                  ))}
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.8, color: '#2B3D34' }}>
                  <div><b>推荐防治：</b>{result.topMatch.treatment.join('；')}</div>
                  <div><b>预防要点：</b>{result.topMatch.prevention.join('；')}</div>
                  <div><b>适发条件：</b>{result.topMatch.favorable}</div>
                </div>
              </div>
            )}
          </Card>
        ) : (
          <Card size="small" title="症状匹配结论">
            <Empty description="输入症状并点击分析查看结果" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </Card>
        )}
      </Col>
    </Row>
  );
}

interface VideoJob {
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  processed_frames: number;
  avg_inference_ms: number;
  class_counts: Record<string, number>;
  output_video_url: string | null;
}

function VideoDetectTab() {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<VideoJob | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadRef = useRef<AbortController | null>(null);

  useEffect(() => () => uploadRef.current?.abort(), []);

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const poll = async () => {
      try {
        const response = await fetch(`/api/v1/vision/video/${encodeURIComponent(jobId)}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Video status unavailable');
        const job = (await response.json()) as VideoJob;
        if (controller.signal.aborted) return;
        setProgress(job.progress);
        if (job.status === 'completed') {
          setResult(job);
          setStatus('处理完成');
          setUploading(false);
        } else if (job.status === 'failed') {
          setStatus('无法处理此视频');
          setUploading(false);
        } else {
          setStatus(job.status === 'queued' ? '排队中' : '正在处理');
          timer = window.setTimeout(poll, 1000);
        }
      } catch {
        if (controller.signal.aborted) return;
        setStatus('暂时无法查询处理进度');
        setUploading(false);
      }
    };
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [jobId]);

  const handleVideoUpload = async (file: File) => {
    uploadRef.current?.abort();
    const controller = new AbortController();
    uploadRef.current = controller;
    setUploading(true);
    setProgress(0);
    setResult(null);
    setJobId(null);
    setStatus('正在上传');
    const form = new FormData();
    form.append('file', file);
    try {
      const response = await fetch('/api/v1/vision/video', { method: 'POST', body: form, signal: controller.signal });
      if (!response.ok) throw new Error('Video upload failed');
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (typeof data.job_id !== 'string' || !data.job_id) throw new Error('Missing video job ID');
      setJobId(data.job_id);
    } catch {
      if (controller.signal.aborted) return;
      setStatus('视频上传失败');
      setUploading(false);
    }
  };

  const classLabels: Record<string, string> = {
    rice_blast: '稻瘟病',
    leaf_blast: '稻瘟病',
    sheath_blight: '纹枯病',
    brown_spot: '褐斑病',
    healthy: '健康水稻',
    neck_blast: '细菌性条斑病',
  };

  return (
    <Card size="small" title="巡检视频逐帧识别">
      <Upload.Dragger
        accept="video/*"
        maxCount={1}
        disabled={uploading}
        showUploadList={false}
        beforeUpload={(file) => {
          void handleVideoUpload(file);
          return Upload.LIST_IGNORE;
        }}
      >
        <VideoCameraOutlined style={{ color: '#0F7A52', fontSize: 34 }} />
        <p style={{ fontSize: 14, fontWeight: 600, color: '#13241C', marginTop: 8 }}>
          点击或拖拽田间巡航视频到此处
        </p>
        <p style={{ fontSize: 14, color: '#294335' }}>支持 MP4、AVI、MOV</p>
      </Upload.Dragger>

      {(uploading || status) && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 14, color: '#294335', marginBottom: 6 }}>
            {jobId && <><b className="num">{jobId}</b> </>}{status}
          </div>
          {(uploading || result) && <Progress percent={Math.round(progress)} strokeColor="#0F7A52" />}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 16 }}>
          <Row gutter={12}>
            {[
              { label: '已处理帧数', val: result.processed_frames },
              { label: '平均推理耗时', val: `${result.avg_inference_ms}ms` },
              { label: '识别类别数', val: `${Object.keys(result.class_counts).length} 类` },
            ].map((item) => (
              <Col span={6} key={item.label}>
                <div style={{ padding: 12, borderRadius: 10, background: '#F6FAF7', border: '1px solid #DFECE4' }}>
                  <div style={{ fontSize: 14, color: '#294335' }}>{item.label}</div>
                  <div className="num" style={{ fontSize: 20, fontWeight: 800, color: '#0F241B', marginTop: 2 }}>
                    {item.val}
                  </div>
                </div>
              </Col>
            ))}
          </Row>
          <Divider />
          <Table
            size="small"
            rowKey="cls"
            pagination={false}
            dataSource={Object.entries(result.class_counts).map(([cls, count]) => ({
              cls,
              count,
              name: classLabels[cls] ?? cls,
            }))}
            columns={[
              { title: '分类结果', dataIndex: 'name', width: 160 },
              { title: '命中帧数', dataIndex: 'count', width: 110 },
              {
                title: '占总帧比例',
                render: (_, row) => (
                  <Progress percent={result.processed_frames ? Math.round(row.count * 100 / result.processed_frames) : 0} size="small" strokeColor="#0F7A52" />
                ),
              },
            ]}
          />
          {result.output_video_url && (
            <Button href={result.output_video_url} icon={<Download size={14} />} style={{ marginTop: 12 }}>
              下载识别视频
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export default function PestIdentifyPage() {
  return (
    <div>
      <Tabs
        defaultActiveKey="image"
        items={[
          {
            key: 'image',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <PictureOutlined />
                图片识别
              </span>
            ),
            children: <DualEngineImageStudio />,
          },
          {
            key: 'text',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <FileTextOutlined />
                症状诊断
              </span>
            ),
            children: <TextDiagnosisTab />,
          },
          {
            key: 'video',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <VideoCameraOutlined />
                视频识别
              </span>
            ),
            children: <VideoDetectTab />,
          },
        ]}
      />
    </div>
  );
}
