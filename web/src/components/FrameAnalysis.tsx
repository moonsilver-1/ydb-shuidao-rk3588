import { useState } from 'react';
import { Eye, EyeOff, ScanLine, ShieldCheck, Sparkles } from 'lucide-react';
import type { DetectionBox } from '@/types/domain';
import { PEST_META } from '@/utils/constants';
import { getDemoImageForPest } from '@/data/demoSamples';

/**
 * 专业级视觉推理画布（Vision HUD）：
 * - 优先渲染真实水稻病害高清实拍图或用户上传影像
 * - 叠加发光高精度 YOLO 检测框（四角瞄准括弧 + 磨砂置信度标签）
 * - 支持激光扫描动画（scanning）、检测框开关与推理遥测顶栏
 */
export function FrameAnalysis({
  boxes,
  seed,
  imageUrl,
  height = 340,
  showBoxes = true,
  scanning = false,
  classification = false,
  modeTag,
  inferenceMs,
  label,
  timeText,
}: {
  boxes: DetectionBox[];
  seed: number;
  imageUrl?: string;
  height?: number;
  showBoxes?: boolean;
  scanning?: boolean;
  classification?: boolean;
  modeTag?: string;
  inferenceMs?: number;
  label?: string;
  timeText?: string;
}) {
  const [boxesVisible, setBoxesVisible] = useState(showBoxes);
  const [hoveredBox, setHoveredBox] = useState<string | null>(null);
  const isOnline = showBoxes || classification;

  const primaryPest = boxes[0]?.pest;
  const resolvedSrc = imageUrl || getDemoImageForPest(primaryPest ?? 'healthy', seed);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: 14,
        overflow: 'hidden',
        background: '#091712',
        border: '1px solid rgba(52, 211, 153, 0.22)',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.04), 0 12px 28px -10px rgba(8, 23, 17, 0.35)',
      }}
    >
      {/* 真实水稻影像底层 */}
      <img
        src={resolvedSrc}
        alt={label ?? '水稻检测帧'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          filter: scanning ? 'brightness(0.84) contrast(1.08) saturate(1.06)' : 'brightness(0.92) contrast(1.04)',
          transition: 'filter 0.35s ease',
        }}
      />

      {/* 微弱 HUD 校准暗角与精密网格 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 50% 50%, transparent 52%, rgba(6, 18, 13, 0.56) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: scanning ? 0.22 : 0.08,
          backgroundImage:
            'linear-gradient(rgba(52,211,153,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(52,211,153,0.45) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          transition: 'opacity 0.3s ease',
        }}
      />

      {/* 激光扫描动画 */}
      {scanning && <div className="rg-scan-beam" />}

      {/* 激光扫描 HUD 提示 */}
      {scanning && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 14,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 18px',
              borderRadius: 999,
              background: 'rgba(8, 23, 17, 0.86)',
              border: '1px solid rgba(52, 211, 153, 0.45)',
              color: '#ECFDF5',
              fontSize: 12.5,
              fontWeight: 600,
              backdropFilter: 'blur(12px)',
              boxShadow: '0 0 28px rgba(16, 185, 129, 0.35)',
            }}
          >
            <ScanLine size={16} color="#34D399" />
            <span>正在识别图像…</span>
          </div>
        </div>
      )}

      {/* YOLO 高精度检测框 */}
      {showBoxes &&
        boxesVisible &&
        !scanning &&
        boxes.map((b, idx) => {
          const meta = PEST_META[b.pest];
          const isHot = hoveredBox === b.id;
          const accent = b.severity === '严重' ? '#FB7185' : b.severity === '偏重' ? '#F59E0B' : '#34D399';
          return (
            <div
              key={b.id}
              className="rg-det-box"
              onMouseEnter={() => setHoveredBox(b.id)}
              onMouseLeave={() => setHoveredBox(null)}
              style={{
                position: 'absolute',
                left: `${b.bbox[0] * 100}%`,
                top: `${b.bbox[1] * 100}%`,
                width: `${b.bbox[2] * 100}%`,
                height: `${b.bbox[3] * 100}%`,
                border: `1.5px solid ${accent}`,
                background: isHot ? `${accent}28` : `${accent}14`,
                borderRadius: 5,
                boxShadow: isHot
                  ? `0 0 0 1px ${accent}, 0 0 24px ${accent}66`
                  : `0 0 14px ${accent}33`,
                animationDelay: `${idx * 75}ms`,
                transition: 'background 0.2s, box-shadow 0.2s',
                cursor: 'crosshair',
                zIndex: isHot ? 10 : 6,
              }}
            >
              {/* 顶部磨砂标签 */}
              <div
                style={{
                  position: 'absolute',
                  top: -24,
                  left: -1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: 'rgba(8, 22, 16, 0.92)',
                  border: `1px solid ${accent}`,
                  color: '#FFFFFF',
                  fontSize: 11,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  backdropFilter: 'blur(8px)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: accent,
                    boxShadow: `0 0 8px ${accent}`,
                  }}
                />
                <span>{meta.name}</span>
                <span className="num" style={{ color: accent }}>
                  {(b.confidence * 100).toFixed(1)}%
                </span>
                <span style={{ opacity: 0.72, fontSize: 10 }}>· {b.severity}</span>
              </div>

              {/* 四角高光瞄准括弧 */}
              {[
                { left: -2, top: -2, borderLeft: `3px solid ${accent}`, borderTop: `3px solid ${accent}`, borderTopLeftRadius: 4 },
                { right: -2, top: -2, borderRight: `3px solid ${accent}`, borderTop: `3px solid ${accent}`, borderTopRightRadius: 4 },
                { left: -2, bottom: -2, borderLeft: `3px solid ${accent}`, borderBottom: `3px solid ${accent}`, borderBottomLeftRadius: 4 },
                { right: -2, bottom: -2, borderRight: `3px solid ${accent}`, borderBottom: `3px solid ${accent}`, borderBottomRightRadius: 4 },
              ].map((corner, ci) => (
                <span
                  key={ci}
                  style={{
                    position: 'absolute',
                    width: 11,
                    height: 11,
                    ...corner,
                  }}
                />
              ))}
            </div>
          );
        })}

      {/* 顶部 HUD 遥测条 */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          right: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          zIndex: 15,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '5px 11px',
            borderRadius: 999,
            background: 'rgba(8, 23, 17, 0.80)',
            border: `1px solid ${isOnline ? 'rgba(52, 211, 153, 0.30)' : 'rgba(250, 204, 21, 0.38)'}`,
            backdropFilter: 'blur(10px)',
            color: '#ECFDF5',
            fontSize: 11,
            fontWeight: 600,
            minWidth: 0,
            maxWidth: '58%',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <span
            className="rg-pulse-dot"
            style={{ background: isOnline ? '#34D399' : '#FACC15', flexShrink: 0 }}
          />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {modeTag ?? '巡检画面'}
            {label ? ` · ${label}` : ''}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto', flexShrink: 0 }}>
          {inferenceMs !== undefined && (
            <span
              className="num"
              style={{
                padding: '4px 9px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                color: '#6EE7B7',
                fontSize: 11,
                fontWeight: 700,
                backdropFilter: 'blur(10px)',
                whiteSpace: 'nowrap',
              }}
            >
              {inferenceMs} ms
            </span>
          )}
          {timeText && (
            <span
              className="num"
              style={{
                padding: '4px 9px',
                borderRadius: 999,
                background: 'rgba(8, 23, 17, 0.74)',
                color: 'rgba(226, 240, 233, 0.85)',
                fontSize: 11,
                backdropFilter: 'blur(10px)',
                whiteSpace: 'nowrap',
              }}
            >
              {timeText}
            </span>
          )}
          {showBoxes && boxes.length > 0 && (
            <button
              type="button"
              onClick={() => setBoxesVisible((v) => !v)}
              title={boxesVisible ? '隐藏检测框' : '显示检测框'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'rgba(8, 23, 17, 0.76)',
                color: '#E6F4EC',
                fontSize: 11,
                cursor: 'pointer',
                backdropFilter: 'blur(10px)',
                whiteSpace: 'nowrap',
              }}
            >
              {boxesVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              <span>{boxesVisible ? '标注开' : '原图'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 底部目标统计 HUD */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: 10,
          right: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '7px 12px',
          borderRadius: 10,
          background: 'rgba(8, 23, 17, 0.80)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(12px)',
          color: '#D5E7DE',
          fontSize: 11.5,
          zIndex: 15,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {classification ? (
            <span>整图分类</span>
          ) : !showBoxes ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#FDE047', fontWeight: 600 }}>
              <Sparkles size={13} />
              离线样本已装载 · 等待提交多 Agent 后台深度解析长文档
            </span>
          ) : boxes.length > 0 ? (
            <>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#6EE7B7', fontWeight: 600 }}>
                <Sparkles size={13} />
                检出 {boxes.length} 处病斑目标
              </span>
              {Array.from(new Set(boxes.map((b) => b.pest))).map((p) => (
                <span
                  key={p}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '1px 8px',
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.08)',
                    fontSize: 11,
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: PEST_META[p].color }} />
                  {PEST_META[p].name}
                </span>
              ))}
            </>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6EE7B7', fontWeight: 500 }}>
              <ShieldCheck size={14} />
              未检出显著病害目标 · 叶片健康状态良好
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
