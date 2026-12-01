import type { ThemeConfig } from 'antd';

/**
 * 稻影知微 RiceGuard · 翠微美学设计系统（Editorial Precision Agri-Tech）
 * 深邃森墨绿 HUD × 温润玉白磨砂卡片 × 稻穗琥珀金（Agent 模式）
 */
export const themeConfig: ThemeConfig = {
  token: {
    colorPrimary: '#0F7A52',
    colorInfo: '#0F7A52',
    colorSuccess: '#10B981',
    colorWarning: '#D99429',
    colorError: '#E11D48',
    colorTextBase: '#13241C',
    colorBgLayout: '#F3F6F4',
    colorBgContainer: '#FFFFFF',
    colorBorder: '#DFE8E2',
    colorBorderSecondary: '#E9F0EC',
    borderRadius: 10,
    borderRadiusLG: 14,
    borderRadiusSM: 6,
    fontSize: 13,
    controlHeight: 34,
    boxShadow: '0 1px 2px rgba(11, 31, 23, 0.04), 0 4px 16px rgba(11, 31, 23, 0.04)',
    boxShadowSecondary: '0 10px 30px rgba(11, 31, 23, 0.08)',
    fontFamily:
      "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei', sans-serif",
  },
  components: {
    Layout: {
      headerBg: 'rgba(255, 255, 255, 0.84)',
      headerHeight: 62,
      siderBg: '#0B1F17',
      bodyBg: '#F3F6F4',
    },
    Card: {
      paddingLG: 18,
      headerFontSize: 14,
      headerHeight: 48,
      borderRadiusLG: 14,
    },
    Table: {
      headerBg: '#F6FAF7',
      headerColor: '#52665C',
      headerSplitColor: 'transparent',
      cellPaddingBlock: 11,
      cellPaddingInline: 12,
      rowHoverBg: '#F4FAF6',
    },
    Button: {
      borderRadius: 9,
      fontWeight: 500,
    },
    Segmented: {
      borderRadius: 9,
      itemSelectedBg: '#FFFFFF',
      trackBg: '#EBF1ED',
    },
    Statistic: {
      contentFontSize: 24,
    },
    Tag: {
      borderRadiusSM: 6,
    },
  },
};
