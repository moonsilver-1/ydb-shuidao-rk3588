import { useEffect, useState } from 'react';
import { Eye, EyeOff, ImageOff, RotateCcw } from 'lucide-react';
import { PEST_META } from '@/utils/constants';
import type { DetectionBox } from '@/types/domain';

interface FrameProps {
  boxes: DetectionBox[];
  compare?: boolean;
  imageUrl?: string;
  height?: number;
  showBoxes?: boolean;
  scanning?: boolean;
  classification?: boolean;
  modeTag?: string;
  inferenceMs?: number;
  label?: string;
  timeText?: string;
}

export function FrameAnalysis(props: FrameProps) {
  return <PhotoFrame key={props.imageUrl} {...props} />;
}

function PhotoFrame({ imageUrl, boxes, compare = false, height = 340, showBoxes = true, scanning, classification,
  modeTag, inferenceMs, label, timeText }: FrameProps) {
  const [size, setSize] = useState<[number, number]>();
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true);
  const [focusId, setFocusId] = useState<string>();
  useEffect(() => {
    if (!imageUrl) return;
    const photo = new Image();
    photo.onload = () => setSize([photo.naturalWidth, photo.naturalHeight]);
    photo.onerror = () => setFailed(true);
    photo.src = imageUrl;
    return () => { photo.onload = photo.onerror = null; };
  }, [imageUrl]);

  const marks = showBoxes && !classification && !scanning ? boxes.flatMap(b => {
    if (!b.bbox || !size) return [];
    const [x, y, w, h] = b.bbox;
    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.00001 || y + h > 1.00001) return [];
    return [{ id: b.id, name: PEST_META[b.pest].name, x: x * size[0], y: y * size[1], w: w * size[0], h: h * size[1] }];
  }) : [];
  const selected = visible ? marks.find(mark => mark.id === focusId) : undefined;
  const [wholeOnly, setWholeOnly] = useState(false);
  const detail = selected ?? (compare && visible && !wholeOnly ? marks[0] : undefined);
  const full = size ? [0, 0, ...size] : undefined;
  let view = full;
  if (size && detail) {
    const w = Math.min(size[0], Math.max(size[0] * 0.23, detail.w * 3.4));
    const h = Math.min(size[1], Math.max(size[1] * 0.20, detail.h * 2.4));
    view = [Math.max(0, Math.min(size[0] - w, detail.x + detail.w / 2 - w / 2)),
      Math.max(0, Math.min(size[1] - h, detail.y + detail.h / 2 - h / 2)), w, h];
  }
  function draw(viewBox: number[], caption: string, kind: string) {
    if (!imageUrl || !size) return null;
    const bounds = viewBox.join(' ');
    return <figure className={'photo-pane ' + kind}>
      <svg className="photo-view" viewBox={bounds} role="img" aria-label={(label ?? '水稻样本') + caption}>
        <svg x={viewBox[0]} y={viewBox[1]} width={viewBox[2]} height={viewBox[3]} viewBox={bounds} overflow="hidden">
          <image href={imageUrl} width={size[0]} height={size[1]} />
          {visible && marks.map((mark, i) => (kind !== 'photo-detail' || mark.id === detail?.id) && <rect key={mark.id} className="photo-mark" x={mark.x} y={mark.y}
            width={mark.w} height={mark.h} vectorEffect="non-scaling-stroke" onClick={() => setFocusId(mark.id)}>
            <title>{mark.name}，标注 {i + 1}</title>
          </rect>)}
        </svg>
      </svg>
      {compare && detail && <figcaption>{caption}</figcaption>}
    </figure>;
  }
  return (
    <div className="photo-analysis">
      <div className={'photo-stage' + (compare && detail ? ' photo-comparison' : '') + (selected ? ' has-focus' : '')} style={{ height }}>
        {imageUrl && size && full && view ? (
          <>
            {draw(!compare && selected ? view : full, '原图', 'photo-original')}
            {compare && detail && draw(view, '病斑 ' + (marks.indexOf(detail) + 1), 'photo-detail')}
          </>
        ) : <div className="photo-status" role="status"><ImageOff size={22} />{!imageUrl ? '这条记录没有原图' : failed ? '原图加载失败' : '正在加载原图'}</div>}
        {scanning && <span className="photo-scanning" role="status">正在识别图像</span>}
      </div>
      <div className="photo-toolbar">
        <div className="photo-info"><strong>{modeTag ?? '巡检样本'}</strong>
          {classification && <span>整图分类</span>}
          {inferenceMs !== undefined && <span>{inferenceMs} ms</span>}{timeText && <time>{timeText}</time>}
        </div>
        {marks.length > 0 && <button type="button" aria-pressed={visible} onClick={() => { setVisible(!visible); setFocusId(undefined); }}>
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}{visible ? '隐藏标注' : '显示标注'}
        </button>}
      </div>
      {marks.length > 0 && visible && <div className="photo-picks" role="group" aria-label="放大病斑">
        {marks.map((mark, i) => <button key={mark.id} type="button" aria-pressed={selected?.id === mark.id}
          onClick={() => setFocusId(mark.id)}>{mark.name} {i + 1}</button>)}
        {selected && <button type="button" onClick={() => { setFocusId(undefined); setWholeOnly(true); }}><RotateCcw size={14} />查看全图</button>}
      </div>}
    </div>
  );
}
