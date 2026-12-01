import type { ThemeConfig } from 'antd';

export const themeConfig: ThemeConfig = {
  token: {
    colorPrimary: '#305540',
    colorInfo: '#305540',
    colorSuccess: '#10B981',
    colorWarning: '#D99429',
    colorError: '#E11D48',
    colorTextBase: '#13241C',
    colorBgLayout: '#F5F5EE',
    colorBgContainer: '#FFFFFF',
    colorBorder: '#DFE8E2',
    colorBorderSecondary: '#E9F0EC',
    borderRadius: 10,
    borderRadiusLG: 10,
    borderRadiusSM: 6,
    fontSize: 16,
    colorTextSecondary: '#244436',
    colorTextDescription: '#244436',
    colorTextPlaceholder: '#405849',
    lineHeight: 1.88,
    controlHeight: 38,
    boxShadow: '0 1px 2px rgba(11, 31, 23, 0.04), 0 4px 16px rgba(11, 31, 23, 0.04)',
    boxShadowSecondary: '0 10px 30px rgba(11, 31, 23, 0.08)',
    fontFamily:
      '"Times New Roman", "Field Song UI", "Field Song Full", serif',
  },
  components: {
    Layout: {
      headerBg: 'rgba(255, 255, 255, 0.84)',
      headerHeight: 62,
      siderBg: '#0B1F17',
      bodyBg: '#F5F5EE',
    },
    Card: {
      paddingLG: 22,
      headerFontSize: 16,
      headerHeight: 48,
      borderRadiusLG: 10,
    },
    Table: {
      headerBg: '#F6FAF7',
      headerColor: '#52665C',
      headerSplitColor: 'transparent',
      cellPaddingBlock: 14,
      cellPaddingBlockSM: 10,
      cellPaddingInline: 16,
      cellPaddingInlineSM: 11,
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
