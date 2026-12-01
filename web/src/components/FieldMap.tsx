import { useMemo, useState } from 'react';
import type { Device, Plot } from '@/types/domain';
import { RISK_LEVEL_META } from '@/utils/constants';

/**
 * 智慧稻田电子沙盘地图（4×2 灌区栅格俯视图）：
 * - 带有水稻垄沟等高纹理、主灌渠动效与风险状态脉冲标识
 */
export function FieldMap({
  plots,
  devices,
  selectedPlotId,
  onSelect,
  height = 380,
  showDevices = true,
}: {
  plots: Plot[];
  devices?: Device[];
  selectedPlotId?: string;
  onSelect?: (plotId: string) => void;
  height?: number;
  showDevices?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const gridRows = useMemo(() => {
    const maxRow = Math.max(...plots.map((p) => p.grid.row));
    const maxCol = Math.max(...plots.map((p) => p.grid.col));
    const grid: (Plot | undefined)[][] = Array.from({ length: maxRow + 1 }, () =>
      Array.from({ length: maxCol + 1 }, () => undefined),
    );
    for (const p of plots) grid[p.grid.row][p.grid.col] = p;
    return grid;
  }, [plots]);

  const devicesByPlot = useMemo(() => {
    const m = new Map<string, Device[]>();
    for (const d of devices ?? []) {
      if (!d.plotId) continue;
      m.set(d.plotId, [...(m.get(d.plotId) ?? []), d]);
    }
    return m;
  }, [devices]);

  const KIND_BADGE: Record<Device['kind'], string> = {
    camera: 'CAM',
    env_sensor: 'ENV',
    edge: 'EDGE',
  };

  return (
    <div
      style={{
        position: 'relative',
        minHeight: height,
        background:
          'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.09), transparent 52%), linear-gradient(180deg, #EDF4EF 0%, #E6EFEA 100%)',
        border: '1px solid #D9E6DF',
        borderRadius: 14,
        padding: 16,
        overflow: 'auto',
      }}
    >
      {/* 顶部图例栏 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#4C6157' }}>
          N ↑ · 金穗一号基地 · 1,860 亩数字稻田沙盘
        </span>
        <span style={{ display: 'flex', gap: 10, fontSize: 11, color: '#52665C' }}>
          {(Object.keys(RISK_LEVEL_META) as (keyof typeof RISK_LEVEL_META)[]).map((k) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: RISK_LEVEL_META[k].color,
                }}
              />
              {RISK_LEVEL_META[k].label}
            </span>
          ))}
        </span>
      </div>

      {/* 灌溉主渠 */}
      <div
        style={{
          position: 'relative',
          height: 8,
          margin: '14px 0 -4px',
          borderRadius: 99,
          background:
            'repeating-linear-gradient(90deg, rgba(14, 165, 233, 0.25) 0 18px, rgba(16, 185, 129, 0.18) 18px 36px)',
          border: '1px solid rgba(14, 165, 233, 0.22)',
        }}
      />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: 12,
          marginTop: 16,
          position: 'relative',
        }}
      >
        {gridRows.flat().map((p, i) =>
          p ? (
            <div
              key={p.id}
              onMouseEnter={() => setHover(p.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelect?.(p.id)}
              style={{
                cursor: 'pointer',
                borderRadius: 12,
                border: `1.5px solid ${
                  selectedPlotId === p.id
                    ? '#0F7A52'
                    : hover === p.id
                      ? RISK_LEVEL_META[p.riskLevel].color
                      : 'rgba(15, 45, 32, 0.1)'
                }`,
                borderTop: `4px solid ${RISK_LEVEL_META[p.riskLevel].color}`,
                background: 'rgba(255,255,255,0.95)',
                boxShadow:
                  selectedPlotId === p.id
                    ? '0 0 0 3px rgba(15, 122, 82, 0.15), 0 10px 24px -8px rgba(11,31,23,0.14)'
                    : hover === p.id
                      ? '0 10px 22px -8px rgba(11, 31, 23, 0.12)'
                      : '0 2px 8px rgba(11, 31, 23, 0.04)',
                transform: hover === p.id ? 'translateY(-2px)' : 'none',
                padding: '12px 13px',
                minHeight: 142,
                transition: 'all .2s cubic-bezier(0.2,0.8,0.2,1)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0F241B' }}>{p.name}</span>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: RISK_LEVEL_META[p.riskLevel].color,
                    background: RISK_LEVEL_META[p.riskLevel].bg,
                    border: `1px solid ${RISK_LEVEL_META[p.riskLevel].border}`,
                    borderRadius: 999,
                    padding: '0 7px',
                    lineHeight: '18px',
                  }}
                >
                  {RISK_LEVEL_META[p.riskLevel].label}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#6E8278', marginTop: 4 }}>
                {p.id} · {p.variety} · {p.stage}
              </div>

              {/* 稻垄肌理 + 综合风险大数 */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 'auto', paddingTop: 10 }}>
                <div
                  style={{
                    flex: 1,
                    height: 34,
                    borderRadius: 7,
                    background:
                      'repeating-linear-gradient(160deg, rgba(16,185,129,0.16) 0 3px, transparent 3px 8px), #F5FAF6',
                    border: '1px solid #E3EFE8',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      bottom: 0,
                      height: 4,
                      width: `${p.compositeRisk}%`,
                      background: RISK_LEVEL_META[p.riskLevel].color,
                      borderRadius: 99,
                    }}
                  />
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div
                    className="num"
                    style={{ fontSize: 20, fontWeight: 800, color: RISK_LEVEL_META[p.riskLevel].color, lineHeight: 1 }}
                  >
                    {p.compositeRisk}
                  </div>
                  <div style={{ fontSize: 9.5, color: '#8CA096', marginTop: 2 }}>综合风险</div>
                </div>
              </div>

              {showDevices && (
                <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
                  {(devicesByPlot.get(p.id) ?? []).map((d) => (
                    <span
                      key={d.id}
                      title={d.name}
                      className="num"
                      style={{
                        fontSize: 9.5,
                        fontWeight: 600,
                        lineHeight: '16px',
                        padding: '0 6px',
                        borderRadius: 4,
                        background: '#E8F7F0',
                        color: '#0F7A52',
                        border: '1px solid #C6EAD8',
                      }}
                    >
                      {KIND_BADGE[d.kind]}
                    </span>
                  ))}
                  <span style={{ marginLeft: 'auto', fontSize: 10.5, color: '#7C9086' }}>
                    {p.areaMu} 亩
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div key={`empty-${i}`} style={{ minHeight: 142 }} />
          ),
        )}
      </div>
    </div>
  );
}
