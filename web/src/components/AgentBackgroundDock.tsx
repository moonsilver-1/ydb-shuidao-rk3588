import { Button, Progress, Tag } from 'antd';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { AGENT_PIPELINE_STAGES, useEngineMode } from '@/context/EngineModeContext';
import { downloadReportMarkdown } from '@/services/longReportGenerator';

/**
 * 全局悬浮 Agent 后台解析任务坞（右下角）：
 * - 无论用户切换到哪个页面，离线 Agent 任务均在后台持续解析
 * - 实时展示当前活跃 Agent 阶段、进度百分比与已完成的长文档报告列表
 */
export function AgentBackgroundDock() {
  const {
    tasks,
    runningCount,
    completedCount,
    openReportByTaskId,
    dockExpanded,
    setDockExpanded,
  } = useEngineMode();

  return (
    <div
      style={{
        position: 'fixed',
        right: 22,
        bottom: 22,
        zIndex: 900,
        width: dockExpanded ? 390 : 'auto',
        maxWidth: 'calc(100vw - 24px)',
      }}
    >
      {dockExpanded ? (
        <div
          style={{
            borderRadius: 16,
            background: 'rgba(10, 27, 20, 0.96)',
            border: '1px solid rgba(234, 179, 8, 0.34)',
            boxShadow: '0 22px 50px -12px rgba(6, 18, 13, 0.55)',
            backdropFilter: 'blur(18px)',
            color: '#F0FDF4',
            overflow: 'hidden',
          }}
        >
          {/* 标题栏 */}
          <div
            onClick={() => setDockExpanded(false)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 15px',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: runningCount > 0 ? 'rgba(234, 179, 8, 0.22)' : 'rgba(16, 185, 129, 0.2)',
                  color: runningCount > 0 ? '#FDE047' : '#34D399',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {runningCount > 0 ? <Loader2 size={15} className="rg-spin" /> : <Bot size={15} />}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF' }}>
                  Agent 后台解析队列
                </div>
                <div style={{ fontSize: 11, color: 'rgba(209, 250, 229, 0.68)' }}>
                  {runningCount > 0
                    ? `${runningCount} 项正在后台深度解析 · ${completedCount} 份长文档就绪`
                    : `${completedCount} 份长文档报告已生成 · 随时阅读导出`}
                </div>
              </div>
            </div>
            <ChevronDown size={16} color="rgba(209,250,229,0.7)" />
          </div>

          {/* 任务列表 */}
          <div style={{ maxHeight: 350, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {tasks.map((task) => {
              const stage = AGENT_PIPELINE_STAGES[task.stageIndex];
              const isDone = task.status === 'completed';
              return (
                <div
                  key={task.id}
                  style={{
                    borderRadius: 12,
                    padding: 12,
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: `1px solid ${isDone ? 'rgba(52, 211, 153, 0.24)' : 'rgba(234, 179, 8, 0.32)'}`,
                  }}
                >
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <img
                      src={task.imageUrl}
                      alt={task.title}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 8,
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid rgba(255,255,255,0.14)',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: '#FFFFFF',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {task.title}
                        </span>
                        <span className="num" style={{ fontSize: 10.5, color: 'rgba(209,250,229,0.55)', flexShrink: 0 }}>
                          {task.createdAt}
                        </span>
                      </div>

                      {!isDone ? (
                        <div style={{ marginTop: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: '#FDE047' }}>
                            <span>
                              <Sparkles size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
                              {stage.agent} · {stage.label}
                            </span>
                            <span className="num">{task.progress}%</span>
                          </div>
                          <Progress
                            percent={task.progress}
                            size="small"
                            showInfo={false}
                            strokeColor={{ from: '#D99429', to: '#34D399' }}
                            trailColor="rgba(255,255,255,0.12)"
                            style={{ margin: '4px 0 2px' }}
                          />
                          <div style={{ fontSize: 11, color: 'rgba(209, 250, 229, 0.65)', lineHeight: 1.45 }}>
                            {task.stageText}
                          </div>
                        </div>
                      ) : (
                        <div style={{ marginTop: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#6EE7B7' }}>
                            <CheckCircle2 size={12} />
                            <span>{task.stageText}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                            <Button
                              size="small"
                              type="primary"
                              icon={<FileText size={12} />}
                              onClick={() => openReportByTaskId(task.id)}
                              style={{
                                background: 'linear-gradient(135deg, #0F7A52 0%, #10B981 100%)',
                                border: 'none',
                                fontSize: 11.5,
                                height: 27,
                              }}
                            >
                              阅读完整长文档
                            </Button>
                            {task.report && (
                              <Button
                                size="small"
                                icon={<Download size={12} />}
                                onClick={() => downloadReportMarkdown(task.report!)}
                                style={{
                                  background: 'rgba(255,255,255,0.08)',
                                  borderColor: 'rgba(255,255,255,0.16)',
                                  color: '#E6F4EC',
                                  fontSize: 11.5,
                                  height: 27,
                                }}
                              >
                                .md
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDockExpanded(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 16px',
            borderRadius: 999,
            border: `1px solid ${runningCount > 0 ? 'rgba(234, 179, 8, 0.55)' : 'rgba(52, 211, 153, 0.35)'}`,
            background: 'rgba(9, 27, 20, 0.94)',
            color: '#ECFDF5',
            cursor: 'pointer',
            backdropFilter: 'blur(16px)',
            boxShadow: runningCount > 0
              ? '0 10px 30px rgba(217, 148, 41, 0.32)'
              : '0 10px 30px rgba(8, 23, 17, 0.35)',
          }}
        >
          <span
            className="rg-pulse-dot"
            style={{ background: runningCount > 0 ? '#FACC15' : '#34D399' }}
          />
          <Bot size={16} color={runningCount > 0 ? '#FDE047' : '#34D399'} />
          <span style={{ fontSize: 12.5, fontWeight: 600 }}>
            {runningCount > 0 ? `Agent 后台解析中 (${runningCount})` : 'Agent 长文档报告库'}
          </span>
          <Tag
            color={runningCount > 0 ? 'gold' : 'green'}
            style={{ margin: 0, borderRadius: 999, fontSize: 11 }}
          >
            {completedCount} 份就绪
          </Tag>
          <ChevronUp size={15} color="rgba(209,250,229,0.75)" />
        </button>
      )}
    </div>
  );
}
