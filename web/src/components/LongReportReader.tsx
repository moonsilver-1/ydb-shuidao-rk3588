import { useState } from 'react';
import { Button, Drawer, Progress, Space, Table, Tag, message } from 'antd';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  FlaskConical,
  Printer,
  ShieldCheck,
  Sparkles,
  Thermometer,
  X,
} from 'lucide-react';
import { useEngineMode } from '@/context/EngineModeContext';
import {
  downloadReportMarkdown,
  printReportAsPdf,
  reportToMarkdown,
} from '@/services/longReportGenerator';
import { RISK_LEVEL_META } from '@/utils/constants';
import { AGENT_NAMES, AGENT_ROLES } from '@/mock/consult';

/**
 * 出版级多 Agent 长文档深度诊断报告阅读器：
 * - 左侧粘性目录（TOC）+ 风险评分矩阵卡
 * - 右侧杂志级长文排版：执行摘要、病理鉴别矩阵、微气候耦合、四专家推理审计链、精准药剂处方表、14 天执行时间轴、知识库与 ROI 评估
 * - 支持真实下载 Markdown (.md)、打印/导出 PDF、一键复制全文
 */
export function LongReportReader() {
  const { activeReport, closeReport } = useEngineMode();
  const [activeChapter, setActiveChapter] = useState<string>('ch-pathology');

  if (!activeReport) return null;

  const riskMeta = RISK_LEVEL_META[activeReport.riskLevel];

  const scrollToChapter = (id: string) => {
    setActiveChapter(id);
    const el = document.getElementById(`rg-doc-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyMd = async () => {
    try {
      await navigator.clipboard.writeText(reportToMarkdown(activeReport));
      message.success('已复制完整 Markdown 长文档到剪贴板');
    } catch {
      message.info('已准备 Markdown 下载');
      downloadReportMarkdown(activeReport);
    }
  };

  return (
    <Drawer
      open={Boolean(activeReport)}
      onClose={closeReport}
      width="min(1180px, 96vw)"
      closable={false}
      styles={{
        header: { display: 'none' },
        body: { padding: 0, background: '#F4F7F5', display: 'flex', flexDirection: 'column', height: '100%' },
      }}
    >
      {/* 顶部编辑工具栏 */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 22px',
          background: 'rgba(9, 27, 20, 0.96)',
          borderBottom: '1px solid rgba(52, 211, 153, 0.22)',
          color: '#ECFDF5',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #D99429 0%, #F0B94B 100%)',
              color: '#1A1305',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <FileText size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#FFFFFF' }}>
                离线多 Agent 深度解析长文档
              </span>
              <span
                className="num"
                style={{
                  fontSize: 11,
                  padding: '1px 8px',
                  borderRadius: 999,
                  background: 'rgba(234, 179, 8, 0.2)',
                  border: '1px solid rgba(234, 179, 8, 0.45)',
                  color: '#FDE047',
                }}
              >
                {activeReport.reportNo}
              </span>
              <span className="num" style={{ fontSize: 11, color: 'rgba(209, 250, 229, 0.72)' }}>
                全文约 {activeReport.wordCount.toLocaleString()} 字 · 6 章节 · 预计阅读 {activeReport.readingMinutes} 分钟
              </span>
            </div>
          </div>
        </div>

        <Space size={8} wrap>
          <Button
            size="small"
            icon={<Copy size={13} />}
            onClick={handleCopyMd}
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'rgba(255,255,255,0.16)',
              color: '#ECFDF5',
            }}
          >
            复制全文
          </Button>
          <Button
            size="small"
            icon={<Printer size={13} />}
            onClick={() => printReportAsPdf(activeReport)}
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'rgba(255,255,255,0.16)',
              color: '#ECFDF5',
            }}
          >
            打印 / 导出 PDF
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<Download size={13} />}
            onClick={() => {
              downloadReportMarkdown(activeReport);
              message.success('已下载完整 Markdown 长文档');
            }}
            style={{
              background: 'linear-gradient(135deg, #0F7A52 0%, #10B981 100%)',
              border: 'none',
            }}
          >
            下载 .md 长文档
          </Button>
          <button
            type="button"
            onClick={closeReport}
            aria-label="关闭阅读器"
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.06)',
              color: '#D1FAE5',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </Space>
      </div>

      {/* 主体双栏：左侧目录 + 右侧杂志级正文 */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* 左侧目录导航（桌面端显示） */}
        <aside
          className="mobile-hide"
          style={{
            width: 268,
            flexShrink: 0,
            borderRight: '1px solid rgba(15, 45, 32, 0.08)',
            background: '#F9FBFA',
            padding: '18px 14px',
            overflowY: 'auto',
          }}
        >
          {/* 风险雷达迷你卡 */}
          <div
            style={{
              borderRadius: 12,
              padding: 14,
              background: '#FFFFFF',
              border: '1px solid rgba(15, 45, 32, 0.08)',
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: '#52665C' }}>综合风险评估</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '1px 8px',
                  borderRadius: 999,
                  color: riskMeta.color,
                  background: riskMeta.bg,
                  border: `1px solid ${riskMeta.border}`,
                }}
              >
                {riskMeta.label}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 10 }}>
              <span className="num" style={{ fontSize: 32, fontWeight: 800, color: riskMeta.color, lineHeight: 1 }}>
                {activeReport.compositeRisk}
              </span>
              <span style={{ fontSize: 11.5, color: '#7C9086' }}>/ 100 分</span>
            </div>
            {[
              { label: '视觉风险 (45%)', val: activeReport.visualRisk, color: '#E11D48' },
              { label: '环境风险 (35%)', val: activeReport.envRisk, color: '#D99429' },
              { label: '趋势风险 (20%)', val: activeReport.trendRisk, color: '#0F7A52' },
            ].map((item) => (
              <div key={item.label} style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#52665C' }}>
                  <span>{item.label}</span>
                  <span className="num" style={{ fontWeight: 600 }}>{item.val}</span>
                </div>
                <Progress percent={item.val} size="small" showInfo={false} strokeColor={item.color} />
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 1,
              color: '#7C9086',
              textTransform: 'uppercase',
              padding: '0 8px 8px',
            }}
          >
            报告章节大纲（6 章）
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {activeReport.chapters.map((ch) => {
              const active = activeChapter === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => scrollToChapter(ch.id)}
                  style={{
                    textAlign: 'left',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '9px 10px',
                    borderRadius: 9,
                    background: active ? '#E6F6EE' : 'transparent',
                    color: active ? '#0B5A3C' : '#3E5248',
                    fontWeight: active ? 600 : 500,
                    fontSize: 12.5,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    transition: 'all 0.16s',
                  }}
                >
                  <span
                    className="num"
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: active ? '#0F7A52' : '#8CA096',
                      marginTop: 1,
                    }}
                  >
                    {ch.index}
                  </span>
                  <span style={{ lineHeight: 1.4 }}>{ch.title}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* 右侧长文档正文区 */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '26px 32px 64px' }}>
          <article
            style={{
              maxWidth: 840,
              margin: '0 auto',
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1px solid rgba(15, 45, 32, 0.08)',
              boxShadow: '0 14px 40px -16px rgba(11, 31, 23, 0.12)',
              overflow: 'hidden',
            }}
          >
            {/* 出版级封面页眉 */}
            <div
              style={{
                padding: '30px 36px 26px',
                background:
                  'radial-gradient(circle at 86% 20%, rgba(234, 179, 8, 0.2), transparent 44%), linear-gradient(135deg, #091D15 0%, #123627 65%, #0D291D 100%)',
                color: '#F3FAF6',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: 1.2,
                    color: '#FDE047',
                    textTransform: 'uppercase',
                  }}
                >
                  <Sparkles size={13} />
                  RICEGUARD OFFLINE MULTI-AGENT DOSSIER
                </span>
                <span className="num" style={{ fontSize: 11.5, color: 'rgba(209, 250, 229, 0.72)' }}>
                  生成于 {activeReport.generatedAt}
                </span>
              </div>

              <h1
                className="font-serif-sc"
                style={{
                  fontSize: 25,
                  lineHeight: 1.4,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  margin: '14px 0 8px',
                }}
              >
                {activeReport.title}
              </h1>
              <div style={{ fontSize: 13, color: 'rgba(216, 240, 228, 0.8)' }}>{activeReport.subtitle}</div>

              {/* 元信息胶囊行 */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
                {[
                  `主诊结论：${activeReport.primaryName} (${activeReport.primaryLatin})`,
                  `确诊置信度：${(activeReport.confidence * 100).toFixed(1)}%`,
                  `地块：${activeReport.plot.id} ${activeReport.plot.name} · ${activeReport.plot.areaMu} 亩`,
                  `责任人：${activeReport.plot.manager}`,
                ].map((chip) => (
                  <span
                    key={chip}
                    style={{
                      fontSize: 11.5,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: 'rgba(255, 255, 255, 0.1)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      color: '#ECFDF5',
                    }}
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            {/* 执行摘要与影像缩略对照 */}
            <div style={{ padding: '28px 36px 0' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1.5fr) minmax(220px, 0.9fr)',
                  gap: 18,
                  padding: 18,
                  borderRadius: 14,
                  background: '#F6FAF7',
                  border: '1px solid #DFECE4',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#0F7A52',
                      marginBottom: 8,
                    }}
                  >
                    <BookOpen size={14} />
                    执行摘要 · EXECUTIVE SUMMARY
                  </div>
                  <p style={{ margin: '0 0 12px', fontSize: 13.5, lineHeight: 1.8, color: '#14261E', fontWeight: 500 }}>
                    {activeReport.executiveSummary.verdict}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {activeReport.executiveSummary.keyHighlights.map((hl, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12.5, color: '#334B40' }}>
                        <CheckCircle2 size={14} color="#0F7A52" style={{ marginTop: 3, flexShrink: 0 }} />
                        <span>{hl}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      position: 'relative',
                      height: 138,
                      borderRadius: 10,
                      overflow: 'hidden',
                      border: '1px solid rgba(15, 45, 32, 0.12)',
                    }}
                  >
                    <img
                      src={activeReport.imageUrl}
                      alt="样本影像"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 6,
                        left: 6,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'rgba(8, 23, 17, 0.82)',
                        color: '#6EE7B7',
                        fontSize: 10.5,
                        fontWeight: 600,
                      }}
                    >
                      归档样本影像 · {activeReport.boxes.length} 处病斑 ROI
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 8,
                    }}
                  >
                    <div style={{ padding: '8px 10px', borderRadius: 9, background: '#FFFFFF', border: '1px solid #E2ECE6' }}>
                      <div style={{ fontSize: 10.5, color: '#7C9086' }}>预计减损幅度</div>
                      <div className="num" style={{ fontSize: 13, fontWeight: 700, color: '#0F7A52', marginTop: 2 }}>
                        {activeReport.executiveSummary.estimatedYieldProtection}
                      </div>
                    </div>
                    <div style={{ padding: '8px 10px', borderRadius: 9, background: '#FFFFFF', border: '1px solid #E2ECE6' }}>
                      <div style={{ fontSize: 10.5, color: '#7C9086' }}>预估保产价值</div>
                      <div className="num" style={{ fontSize: 13, fontWeight: 700, color: '#C67C16', marginTop: 2 }}>
                        {activeReport.executiveSummary.economicValueSaved}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* DeepSeek 真实大模型生成正文与 R1 思考链（当接入 DeepSeek 时优先置顶展示） */}
            {activeReport.deepseekOutput && (
              <div style={{ padding: '22px 36px 0' }}>
                <div
                  style={{
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '1.5px solid rgba(16, 185, 129, 0.35)',
                    background: '#FAFDFB',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      padding: '12px 16px',
                      background: 'linear-gradient(135deg, #091D15 0%, #123627 100%)',
                      color: '#ECFDF5',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                      <Sparkles size={15} color="#34D399" />
                      {activeReport.deepseekOutput.provider} · 生成报告
                    </span>
                    <Space size={6}>
                      <Tag color="green" style={{ margin: 0 }}>{activeReport.deepseekOutput.model}</Tag>
                      <Tag color="gold" className="num" style={{ margin: 0 }}>
                        {(activeReport.deepseekOutput.elapsedMs / 1000).toFixed(1)}s · {activeReport.deepseekOutput.totalTokens} tokens
                      </Tag>
                    </Space>
                  </div>

                  {activeReport.deepseekOutput.reasoningContent && (
                    <details
                      style={{
                        padding: '12px 16px',
                        background: '#0C2119',
                        color: '#A7F3D0',
                        borderBottom: '1px solid rgba(52, 211, 153, 0.18)',
                      }}
                    >
                      <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#FDE047' }}>
                        展开查看 DeepSeek-R1 深度病理思考链（Chain of Thought）
                      </summary>
                      <pre
                        style={{
                          margin: '10px 0 0',
                          whiteSpace: 'pre-wrap',
                          fontSize: 12,
                          lineHeight: 1.75,
                          color: '#D1FAE5',
                          fontFamily: 'inherit',
                        }}
                      >
                        {activeReport.deepseekOutput.reasoningContent}
                      </pre>
                    </details>
                  )}

                  <div
                    style={{
                      padding: '18px 22px',
                      whiteSpace: 'pre-wrap',
                      fontSize: 14,
                      lineHeight: 1.9,
                      color: '#192B22',
                    }}
                  >
                    {activeReport.deepseekOutput.markdownBody}
                  </div>
                </div>
              </div>
            )}

            {/* 6 章节完整长文渲染 */}
            <div className="rg-editorial-prose" style={{ padding: '22px 36px 40px' }}>
              {activeReport.chapters.map((ch) => (
                <section
                  key={ch.id}
                  id={`rg-doc-${ch.id}`}
                  style={{ paddingTop: 24, marginBottom: 24, borderTop: '1px solid #EDF2EE' }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
                    <span className="num" style={{ fontSize: 14, fontWeight: 800, color: '#0F7A52' }}>
                      CHAPTER {ch.index}
                    </span>
                    <span style={{ fontSize: 11.5, color: '#8CA096' }}>{ch.subtitle}</span>
                  </div>
                  <h2
                    className="font-serif-sc"
                    style={{ fontSize: 19, fontWeight: 700, color: '#0E241B', margin: '0 0 10px' }}
                  >
                    {ch.title}
                  </h2>
                  <div
                    style={{
                      fontSize: 13.5,
                      color: '#4C6157',
                      borderLeft: '3px solid #10B981',
                      paddingLeft: 12,
                      marginBottom: 14,
                      lineHeight: 1.75,
                    }}
                  >
                    {ch.lead}
                  </div>

                  {ch.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}

                  {/* 重点提示框 */}
                  {ch.callout && (
                    <div
                      style={{
                        margin: '16px 0',
                        padding: '14px 16px',
                        borderRadius: 12,
                        background:
                          ch.callout.tone === 'critical'
                            ? '#FFF5F6'
                            : ch.callout.tone === 'amber'
                              ? '#FFFBF0'
                              : '#EFFAF4',
                        border: `1px solid ${
                          ch.callout.tone === 'critical'
                            ? '#FECDD3'
                            : ch.callout.tone === 'amber'
                              ? '#FDE68A'
                              : '#A7F3D0'
                        }`,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                          fontWeight: 700,
                          fontSize: 13.5,
                          color:
                            ch.callout.tone === 'critical'
                              ? '#BE123C'
                              : ch.callout.tone === 'amber'
                                ? '#92400E'
                                : '#065F46',
                          marginBottom: 5,
                        }}
                      >
                        {ch.callout.tone === 'emerald' ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}
                        {ch.callout.title}
                      </div>
                      <div style={{ fontSize: 13, lineHeight: 1.75, color: '#2B3D34' }}>{ch.callout.body}</div>
                    </div>
                  )}

                  {/* 鉴别诊断对比矩阵 */}
                  {ch.diffTable && (
                    <div style={{ marginTop: 14 }}>
                      <Table
                        size="small"
                        pagination={false}
                        rowKey="disease"
                        dataSource={ch.diffTable}
                        bordered
                        columns={[
                          {
                            title: '候选诊断',
                            dataIndex: 'disease',
                            width: 155,
                            render: (v, r) => (
                              <div>
                                <div style={{ fontWeight: 600, color: '#10231B' }}>{v}</div>
                                <div style={{ fontSize: 11, color: '#7C9086', fontStyle: 'italic' }}>{r.latin}</div>
                              </div>
                            ),
                          },
                          {
                            title: '匹配概率',
                            dataIndex: 'probability',
                            width: 110,
                            render: (v: number) => (
                              <div>
                                <span className="num" style={{ fontWeight: 700, color: v > 70 ? '#0F7A52' : '#64748B' }}>
                                  {v.toFixed(1)}%
                                </span>
                                <Progress
                                  percent={Math.round(v)}
                                  size="small"
                                  showInfo={false}
                                  strokeColor={v > 70 ? '#0F7A52' : '#94A3B8'}
                                />
                              </div>
                            ),
                          },
                          { title: '支持征象', dataIndex: 'matchingFeatures' },
                          { title: '鉴别与排他依据', dataIndex: 'excludingEvidence' },
                          {
                            title: '判定',
                            dataIndex: 'verdict',
                            width: 88,
                            render: (v: string) => (
                              <Tag color={v === '首选确诊' ? 'green' : v === '次要鉴别' ? 'gold' : 'default'}>
                                {v}
                              </Tag>
                            ),
                          },
                        ]}
                      />
                    </div>
                  )}

                  {/* 微气候耦合因子卡片 */}
                  {ch.envMetrics && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                        gap: 12,
                        marginTop: 14,
                      }}
                    >
                      {ch.envMetrics.map((m) => (
                        <div
                          key={m.label}
                          style={{
                            padding: 14,
                            borderRadius: 12,
                            background: '#FAFDFB',
                            border: `1px solid ${
                              m.status === 'danger' ? '#FECDD3' : m.status === 'warn' ? '#FDE68A' : '#D1FAE5'
                            }`,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                              <Thermometer size={14} color="#0F7A52" />
                              {m.label}
                            </span>
                            <Tag color={m.status === 'danger' ? 'red' : m.status === 'warn' ? 'orange' : 'green'}>
                              {m.current}
                            </Tag>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#7C9086', marginBottom: 4 }}>参考阈值：{m.threshold}</div>
                          <div style={{ fontSize: 12.5, color: '#334B40', lineHeight: 1.65 }}>{m.impact}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 四专家推理实录 */}
                  {ch.agentTurns && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                      {ch.agentTurns.map((t, idx) => (
                        <div
                          key={`${t.agent}-${idx}`}
                          style={{
                            padding: 14,
                            borderRadius: 12,
                            background: '#F8FBF9',
                            border: '1px solid #E2ECE6',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                            <span
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 7,
                                background: '#0F7A52',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Bot size={14} />
                            </span>
                            <span style={{ fontWeight: 700, fontSize: 13.5, color: '#0F291E' }}>
                              {AGENT_NAMES[t.agent]}
                            </span>
                            <Tag color="green">第 {t.round} 轮推理</Tag>
                            <span style={{ fontSize: 11.5, color: '#7C9086' }}>{AGENT_ROLES[t.agent]}</span>
                          </div>
                          {t.fields.map((f) => (
                            <div key={f.label} style={{ marginBottom: 6 }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: '#0F7A52', marginBottom: 4 }}>
                                {f.label}
                              </div>
                              {f.items.map((it, ii) => (
                                <div key={ii} className="agent-field-item">
                                  {it}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 精准植保处方表 */}
                  {ch.prescriptionTable && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#0F7A52', marginBottom: 8 }}>
                        <FlaskConical size={14} />
                        标准化植保用药处方表（每亩基准）
                      </div>
                      <Table
                        size="small"
                        pagination={false}
                        rowKey="stage"
                        dataSource={ch.prescriptionTable}
                        bordered
                        scroll={{ x: 640 }}
                        columns={[
                          { title: '防治阶段', dataIndex: 'stage', width: 140, render: (v) => <b>{v}</b> },
                          {
                            title: '推荐药剂与成分',
                            dataIndex: 'agentName',
                            width: 180,
                            render: (v, r) => (
                              <div>
                                <div style={{ fontWeight: 600, color: '#0F291E' }}>{v}</div>
                                <div style={{ fontSize: 11, color: '#64748B' }}>{r.activeIngredient}</div>
                              </div>
                            ),
                          },
                          {
                            title: '亩用量',
                            dataIndex: 'dosagePerMu',
                            width: 110,
                            render: (v) => <span className="num" style={{ fontWeight: 700, color: '#0F7A52' }}>{v}</span>,
                          },
                          { title: '兑水稀释与靶标部位', dataIndex: 'dilution', render: (v, r) => `${v} · ${r.targetPart}` },
                          { title: '安全间隔期', dataIndex: 'phiDays', width: 88, render: (v) => <Tag>{v}</Tag> },
                        ]}
                      />
                    </div>
                  )}

                  {/* 14 天执行时间轴 */}
                  {ch.actionTimeline && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                      {ch.actionTimeline.map((step, i) => (
                        <div
                          key={step.day}
                          style={{
                            display: 'flex',
                            gap: 14,
                            padding: 14,
                            borderRadius: 12,
                            background: i === 0 ? '#EFFAF4' : '#FAFDFB',
                            border: `1px solid ${i === 0 ? '#A7F3D0' : '#E5EEE9'}`,
                          }}
                        >
                          <div style={{ flexShrink: 0, width: 138 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#0F7A52' }}>
                              <CalendarClock size={13} />
                              {step.day}
                            </div>
                            <Tag color={i === 0 ? 'green' : 'default'} style={{ marginTop: 6 }}>
                              {step.phase}
                            </Tag>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: 13.5, color: '#10231B', marginBottom: 4 }}>
                              {step.title}
                              <span style={{ fontWeight: 400, fontSize: 11.5, color: '#7C9086', marginLeft: 8 }}>
                                责任人：{step.owner}
                              </span>
                            </div>
                            {step.actions.map((act, ai) => (
                              <div key={ai} className="agent-field-item">
                                {act}
                              </div>
                            ))}
                            <div style={{ marginTop: 6, fontSize: 11.5, color: '#0F7A52', fontWeight: 600 }}>
                              验收指标：{step.metricTarget}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 参考文献与溯源 */}
                  {ch.citations && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10, marginTop: 14 }}>
                      {ch.citations.map((c) => (
                        <div
                          key={c.code}
                          style={{
                            padding: '11px 14px',
                            borderRadius: 10,
                            background: '#F8FBF9',
                            border: '1px solid #E3EDE7',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="num" style={{ fontSize: 11, fontWeight: 700, color: '#0F7A52' }}>
                              {c.code}
                            </span>
                            <Tag color="green" style={{ margin: 0 }}>相关度 {c.relevance}</Tag>
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#10231B', marginTop: 4 }}>{c.title}</div>
                          <div style={{ fontSize: 11.5, color: '#7C9086', marginTop: 2 }}>{c.source}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </article>
        </main>
      </div>
    </Drawer>
  );
}
