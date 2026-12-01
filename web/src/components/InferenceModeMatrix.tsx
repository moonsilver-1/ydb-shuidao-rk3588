import { Button } from 'antd';
import { Bot, Layers, Zap } from 'lucide-react';
import { useEngineMode, type InferenceRouteMode } from '@/context/EngineModeContext';

const modes = [
  { value: 'online_agent', label: '在线会诊', icon: Bot },
  { value: 'offline_yolo', label: '离线 YOLO', icon: Zap },
  { value: 'offline_fusion', label: '离线融合', icon: Layers },
] as const;

interface Props {
  variant: 'pc' | 'capture' | 'board';
  onTriggerAgent: () => void;
  onOpenConsult: () => void;
  onRunYolo: () => void;
  onOpenFusion: () => void;
}

export default function InferenceModeMatrix({ variant, onTriggerAgent, onOpenConsult, onRunYolo, onOpenFusion }: Props) {
  const { inferenceRoute, setInferenceRoute, browserOnline, tasks, openReportByTaskId } = useEngineMode();
  const report = tasks.find(task => task.status === 'completed' && task.report);
  const running = tasks.find(task => task.status === 'running');
  function selectMode(mode: InferenceRouteMode) {
    setInferenceRoute(mode);
    if (variant === 'board' && mode === 'offline_yolo') onRunYolo();
    if (variant === 'board' && mode === 'offline_fusion') onOpenFusion();
  }
  return (
    <section className="inference-toolbar" aria-label="推理模式">
      <div className="mode-options" role="group" aria-label="选择推理模式">
        {modes.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" aria-pressed={inferenceRoute === value} onClick={() => selectMode(value)}>
            <Icon size={16} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <div className="mode-actions">
        {inferenceRoute === 'online_agent' && <>
          {!browserOnline && <span role="status">网络离线</span>}
          {running && <span role="status">解析中 {running.progress}%</span>}
          {report && <Button onClick={() => openReportByTaskId(report.id)}>查看报告</Button>}
          {variant !== 'board' && <Button onClick={onOpenConsult}>专家会诊</Button>}
          <Button onClick={onTriggerAgent}>生成报告</Button>
        </>}
        {variant === 'pc' && inferenceRoute === 'offline_yolo' && <Button onClick={onRunYolo}>开始识别</Button>}
        {variant !== 'board' && inferenceRoute === 'offline_fusion' && <Button onClick={onOpenFusion}>打开融合识别</Button>}
      </div>
    </section>
  );
}
