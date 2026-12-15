import type { GlobalThemeOverrides, useThemeVars } from 'naive-ui'

export const rayPrimaryColor = {
  primaryColor: '#3b63d9',
  primaryFadeColor: '#486cda',
}

type ThemePalette = Record<'light' | 'dark', GlobalThemeOverrides>

// 深色输入和选择器默认使用透明边框，需显式采用当前风格的控件边界色。
const darkFields = (
  common: NonNullable<GlobalThemeOverrides['common']> & { borderColor: string },
) => ({
  common,
  Input: { border: `1px solid ${common.borderColor}` },
  InternalSelection: { border: `1px solid ${common.borderColor}` },
})

const modernComponents = {
  Card: {
    borderRadius: '18px',
    titleFontSizeMedium: '16px',
    paddingMedium: '20px 24px',
  },
  Menu: { itemHeight: '40px', borderRadius: '10px' },
  Button: { fontWeight: '600' },
  Tag: { borderRadius: '7px' },
} satisfies GlobalThemeOverrides

export const rayThemeOverrides = {
  dark: {
    ...modernComponents,
    ...darkFields({
      borderRadius: '10px',
      fontWeightStrong: '600',
      lineHeight: '1.6',
      heightMedium: '36px',
      heightSmall: '30px',
      bodyColor: '#111722',
      cardColor: '#192230',
      modalColor: '#1e2939',
      popoverColor: '#1e2939',
      actionColor: '#243144',
      textColor1: '#edf2fa',
      textColor2: '#c0ccde',
      textColor3: '#acbbd0',
      placeholderColor: '#acbbd0',
      borderColor: '#72849f',
      dividerColor: '#334258',
      hoverColor: 'rgba(192, 204, 222, 0.08)',
      primaryColor: '#aabaff',
      primaryColorHover: '#c4ceff',
      primaryColorPressed: '#96a9fa',
      primaryColorSuppl: '#aabaff',
      boxShadow1: '0 1px 2px rgb(0 0 0 / 12%), 0 10px 30px rgb(0 0 0 / 15%)',
    }),
    Layout: { siderColor: '#171f2c', headerColor: '#192230' },
  },
  light: {
    ...modernComponents,
    common: {
      borderRadius: '10px',
      fontWeightStrong: '600',
      lineHeight: '1.6',
      heightMedium: '36px',
      heightSmall: '30px',
      bodyColor: '#f5f7fb',
      cardColor: '#ffffff',
      modalColor: '#ffffff',
      popoverColor: '#ffffff',
      actionColor: '#edf2fa',
      textColor1: '#1d2a3e',
      textColor2: '#485b74',
      textColor3: '#58677e',
      placeholderColor: '#58677e',
      borderColor: '#7789a3',
      dividerColor: '#dfe6f0',
      hoverColor: 'rgba(72, 91, 116, 0.06)',
      primaryColor: rayPrimaryColor.primaryColor,
      primaryColorHover: rayPrimaryColor.primaryFadeColor,
      primaryColorPressed: '#2b50be',
      primaryColorSuppl: rayPrimaryColor.primaryColor,
      boxShadow1: '0 1px 2px rgb(25 43 74 / 4%), 0 8px 24px rgb(25 43 74 / 6%)',
    },
    Layout: { siderColor: '#fafbfe', headerColor: '#ffffff' },
  },
} satisfies ThemePalette

const materialComponents = {
  Card: { borderRadius: '20px' },
  Button: {
    fontWeight: '500',
    borderRadiusSmall: '999px',
    borderRadiusMedium: '999px',
    borderRadiusLarge: '999px',
  },
  Menu: { itemHeight: '44px', borderRadius: '24px' },
  Tag: { borderRadius: '8px' },
  DataTable: { borderRadius: '16px' },
} satisfies GlobalThemeOverrides

const plainComponents = {
  Card: { borderRadius: '2px' },
  Menu: { itemHeight: '36px', borderRadius: '2px' },
  Tag: { borderRadius: '2px' },
} satisfies GlobalThemeOverrides

export const themeStyles = ['modern', 'naive', 'material', 'plain'] as const
export type ThemeStyle = (typeof themeStyles)[number]

export const DEFAULT_THEME_STYLE: ThemeStyle = 'modern'

/**
 *
 * @param value 持久化或外部传入的界面风格
 *
 * @description
 * 保留已支持的风格；历史缓存中的缺失或无效值回退到默认风格。
 *
 * @returns 可用于主题预设索引的风格名称。
 */
export const normalizeThemeStyle = (value: unknown): ThemeStyle =>
  themeStyles.find((style) => style === value) ?? DEFAULT_THEME_STYLE

export const themeStyleOverrides: Record<ThemeStyle, ThemePalette> = {
  naive: {
    light: {
      common: {
        primaryColor: '#137743',
        primaryColorHover: '#16824a',
        primaryColorPressed: '#0f6538',
        primaryColorSuppl: '#137743',
        placeholderColor: '#676b70',
        borderColor: '#878a90',
      },
    },
    dark: darkFields({ borderColor: '#858991', placeholderColor: '#adb1b8' }),
  },
  modern: rayThemeOverrides,
  material: {
    light: {
      ...materialComponents,
      common: {
        primaryColor: '#655292',
        primaryColorHover: '#755fa4',
        primaryColorPressed: '#514178',
        primaryColorSuppl: '#655292',
        borderRadius: '12px',
        heightMedium: '40px',
        bodyColor: '#f5f1fa',
        cardColor: '#fffaff',
        actionColor: '#efe8f7',
        popoverColor: '#fffaff',
        modalColor: '#fffaff',
        textColor1: '#201a29',
        textColor2: '#433a50',
        textColor3: '#61566c',
        placeholderColor: '#61566c',
        borderColor: '#8c8199',
        dividerColor: '#e1d8ea',
        boxShadow1: '0 2px 6px rgb(46 31 65 / 14%)',
      },
      Layout: { siderColor: '#fffaff', headerColor: '#fffaff' },
    },
    dark: {
      ...materialComponents,
      ...darkFields({
        primaryColor: '#d6bbff',
        primaryColorHover: '#e4d1ff',
        primaryColorPressed: '#bf9ff1',
        primaryColorSuppl: '#d6bbff',
        borderRadius: '12px',
        heightMedium: '40px',
        bodyColor: '#16121c',
        cardColor: '#241e2c',
        actionColor: '#302838',
        popoverColor: '#2b2433',
        modalColor: '#2b2433',
        textColor1: '#f1e7fa',
        textColor2: '#ded0e8',
        textColor3: '#b9a9c4',
        placeholderColor: '#b9a9c4',
        borderColor: '#867791',
        dividerColor: '#473c52',
        boxShadow1: '0 2px 8px rgb(0 0 0 / 16%)',
      }),
      Layout: { siderColor: '#241e2c', headerColor: '#241e2c' },
    },
  },
  plain: {
    light: {
      ...plainComponents,
      common: {
        primaryColor: '#454545',
        primaryColorHover: '#555555',
        primaryColorPressed: '#292929',
        primaryColorSuppl: '#454545',
        borderRadius: '2px',
        bodyColor: '#f5f5f5',
        actionColor: '#eeeeee',
        placeholderColor: '#686868',
        borderColor: '#858585',
        boxShadow1: 'none',
        boxShadow2: 'none',
        boxShadow3: 'none',
      },
    },
    dark: {
      ...plainComponents,
      ...darkFields({
        primaryColor: '#d5d5d5',
        primaryColorHover: '#ededed',
        primaryColorPressed: '#bdbdbd',
        primaryColorSuppl: '#d5d5d5',
        borderRadius: '2px',
        bodyColor: '#161616',
        cardColor: '#202020',
        popoverColor: '#252525',
        modalColor: '#252525',
        actionColor: '#2b2b2b',
        placeholderColor: '#b1b1b1',
        borderColor: '#888888',
        boxShadow1: 'none',
        boxShadow2: 'none',
        boxShadow3: 'none',
      }),
      Layout: { siderColor: '#202020', headerColor: '#202020' },
    },
  },
}

/**
 *
 * @param vars 当前 Naive UI 主题变量
 * @param overrides 当前风格和用户主色的合并配置
 *
 * @description
 * 将组件主题映射为页面语义变量。页面阴影只采用显式预设，避免继承浮层阴影。
 *
 * @returns 供主题容器写入的 CSS 自定义属性。
 */
export const createRayThemeStyle = (
  vars: ReturnType<typeof useThemeVars>['value'],
  overrides: GlobalThemeOverrides,
): Record<string, string> => ({
  '--r-token-primary': vars.primaryColor,
  '--r-token-primary-text':
    typeof overrides.Button?.textColorTextPrimary === 'string'
      ? overrides.Button.textColorTextPrimary
      : vars.primaryColor,
  '--r-token-primary-hover': vars.primaryColorHover,
  '--r-token-canvas': vars.bodyColor,
  '--r-token-surface': vars.cardColor,
  '--r-token-surface-muted': vars.actionColor,
  '--r-token-surface-hover': `color-mix(in srgb, ${vars.textColor1} 9%, ${vars.cardColor})`,
  '--r-token-divider': vars.dividerColor,
  '--r-token-border': vars.borderColor,
  '--r-token-text': vars.textColor1,
  '--r-token-text-secondary': vars.textColor2,
  // 组件库的弱文本不一定满足正文对比度，页面说明文字回退到次级文本色。
  '--r-token-text-muted': overrides.common?.textColor3 ?? vars.textColor2,
  // 页面卡片不能直接继承组件库用于浮层的高强度阴影。
  '--r-token-shadow': overrides.common?.boxShadow1 ?? 'none',
  '--r-token-radius':
    typeof overrides.Card?.borderRadius === 'string'
      ? overrides.Card.borderRadius
      : vars.borderRadius,
  '--r-token-control-radius': vars.borderRadius,
})
