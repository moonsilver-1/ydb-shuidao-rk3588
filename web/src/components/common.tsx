import type { ReactNode } from 'react';
import { Card, Col, Row, Statistic } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import type { DeviceStatus, PestKey, RiskLevel, Severity } from '@/types/domain';
import { PEST_META, RISK_LEVEL_META, SEVERITY_META } from '@/utils/constants';

/** 风险等级标签 */
export function RiskTag({ level, score }: { level: RiskLevel; score?: number }) {
  const m = RISK_LEVEL_META[level];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11.5,
        fontWeight: 600,
        lineHeight: '20px',
        padding: '1px 9px',
        borderRadius: 999,
        color: m.color,
        background: m.bg,
        border: `1px solid ${m.border}`,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: m.color }} />
      {m.label}
      {score !== undefined && <span className="num">{score}</span>}
    </span>
  );
}

/** 严重程度标签 */
export function SeverityTag({ sev }: { sev: Severity }) {
  const m = SEVERITY_META[sev];
  return (
    <span
      style={{
        fontSize: 11.5,
        fontWeight: 600,
        lineHeight: '20px',
        padding: '1px 8px',
        borderRadius: 6,
        color: m.color,
        background: `${m.color}14`,
        border: `1px solid ${m.color}30`,
      }}
    >
      {sev}
    </span>
  );
}

/** 病虫害标签 */
export function PestTag({ pest, size = 'normal' }: { pest: PestKey | 'multi'; size?: 'small' | 'normal' }) {
  if (pest === 'multi') {
    return (
      <span
        style={{
          fontSize: size === 'small' ? 11 : 12,
          fontWeight: 600,
          lineHeight: size === 'small' ? '18px' : '20px',
          padding: '0 8px',
          borderRadius: 6,
          color: '#4C6157',
          background: '#EEF3F0',
          border: '1px solid #DAE5DF',
        }}
      >
        混合发生
      </span>
    );
  }
  const m = PEST_META[pest];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: size === 'small' ? 11 : 12,
        fontWeight: 600,
        lineHeight: size === 'small' ? '18px' : '21px',
        padding: '0 8px',
        borderRadius: 6,
        color: m.color,
        background: `${m.color}14`,
        border: `1px solid ${m.color}32`,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: 2, background: m.color }} />
      {m.name}
    </span>
  );
}

/** 设备状态渲染 */
export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const map: Record<DeviceStatus, { label: string; color: string }> = {
    online: { label: '在线', color: '#0F7A52' },
    offline: { label: '离线', color: '#8A9892' },
    fault: { label: '故障', color: '#D97706' },
  };
  const m = map[status];
  return (
    <span style={{ fontSize: 12, fontWeight: 600, color: m.color }}>
      <span className={`status-dot ${status === 'online' ? 'online' : status}`} />
      {m.label}
    </span>
  );
}

/** 页面头部 */
export function PageHeader({
  title,
  subtitle,
  extra,
}: {
  title: string;
  subtitle?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h2 className="page-title">{title}</h2>
        {subtitle && <div className="page-subtitle">{subtitle}</div>}
      </div>
      {extra}
    </div>
  );
}

/** 指标统计卡组 */
export interface StatItem {
  title: string;
  value: string | number;
  suffix?: string;
  icon?: ReactNode;
  iconBg?: string;
  delta?: number;
  deltaLabel?: string;
  footer?: ReactNode;
}

export function StatCards({ items, span = 4 }: { items: StatItem[]; span?: number }) {
  return (
    <Row gutter={[14, 14]}>
      {items.map((it) => (
        <Col key={it.title} xs={12} sm={12} md={8} xl={8} xxl={span}>
          <Card
            size="small"
            styles={{ body: { padding: '14px 15px' } }}
            hoverable
            style={{ height: '100%', borderRadius: 14 }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#61766C',
                    marginBottom: 7,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {it.title}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span
                    className="num"
                    style={{ fontSize: 24, fontWeight: 800, color: '#0F241B', letterSpacing: -0.6, lineHeight: 1.1 }}
                  >
                    {it.value}
                  </span>
                  {it.suffix && (
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: '#7C9086' }}>{it.suffix}</span>
                  )}
                </div>
                {(it.delta !== undefined || it.footer) && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 11.5,
                      minHeight: 18,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {it.delta !== undefined && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          fontWeight: 600,
                          color: it.delta > 0 ? '#E11D48' : it.delta < 0 ? '#0F7A52' : '#7C9086',
                          background: it.delta > 0 ? '#FFF1F2' : it.delta < 0 ? '#E6F6EE' : '#F1F5F3',
                          borderRadius: 999,
                          padding: '1px 7px',
                          lineHeight: '17px',
                          flexShrink: 0,
                        }}
                      >
                        {it.delta > 0 ? (
                          <ArrowUpOutlined style={{ fontSize: 9 }} />
                        ) : it.delta < 0 ? (
                          <ArrowDownOutlined style={{ fontSize: 9 }} />
                        ) : null}
                        {it.delta > 0 ? '+' : ''}
                        {it.delta} {it.deltaLabel ?? 'vs 昨日'}
                      </span>
                    )}
                    {it.footer}
                  </div>
                )}
              </div>
              {it.icon && (
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: it.iconBg ?? '#E6F6EE',
                    color: '#0F7A52',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    flexShrink: 0,
                    marginLeft: 10,
                    border: '1px solid rgba(15, 122, 82, 0.1)',
                  }}
                >
                  {it.icon}
                </div>
              )}
            </div>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

/** 数值+单位的安全 Statistic 封装 */
export function MetricStatistic(props: {
  title: string;
  value: number | string;
  suffix?: string;
  precision?: number;
}) {
  return (
    <Statistic
      title={<span style={{ fontSize: 12, color: '#61766C', fontWeight: 500 }}>{props.title}</span>}
      value={props.value}
      suffix={
        props.suffix ? <span style={{ fontSize: 12, color: '#7C9086' }}>{props.suffix}</span> : undefined
      }
      precision={props.precision}
      valueStyle={{ fontSize: 22, fontWeight: 700, color: '#0F241B' }}
    />
  );
}
