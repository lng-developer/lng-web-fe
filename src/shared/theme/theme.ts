import { FastColor } from '@ant-design/fast-color'
import { theme, type ThemeConfig } from 'antd'

export type Appearance = 'light' | 'dark' | 'system'
export type ResolvedAppearance = Exclude<Appearance, 'system'>

export const THEME_STORAGE_KEY = 'lng-web-appearance'
export const ACCENT_STORAGE_KEY = 'lng-web-accent'
export const APP_PRIMARY_COLOR = '#2563eb'
export const accentPresets = {
  ocean: APP_PRIMARY_COLOR,
  lavender: '#8b5cf6',
  emerald: '#059669',
  sunset: '#ea580c',
  sakura: '#db2777',
  cyan: '#0891b2',
  graphite: '#475569',
}

export function parseAccent(value: string) {
  return /^#?[0-9a-f]{6}$/i.test(value) ? '#' + value.slice(-6).toLowerCase() : null
}

// Keep white labels readable on solid controls, even for very light custom colors.
function getAccentColors(accent: string, dark: boolean) {
  const source = new FastColor(accent)
  let fill = source
  for (let amount = 5; fill.getLuminance() > 0.18; amount += 5) {
    fill = source.shade(amount)
  }
  if (dark && fill.getLuminance() < 0.05) fill = fill.tint(25)
  let text = fill
  let lightSurfaces: ThemeConfig['token']
  if (dark) {
    for (let amount = 10; text.getLuminance() < 0.46; amount += 10) {
      text = fill.tint(amount)
    }
  } else {
    // Keep text readable on the darker of the two tinted surfaces.
    const hover = fill.tint(84)
    lightSurfaces = {
      colorPrimaryBg: fill.tint(92).toHexString(),
      colorPrimaryBgHover: hover.toHexString(),
      colorPrimaryBorder: fill.tint(68).toHexString(),
      colorPrimaryBorderHover: fill.tint(48).toHexString(),
    }
    const maxLuminance = (hover.getLuminance() + 0.05) / 4.5 - 0.05
    for (let amount = 5; text.getLuminance() > maxLuminance; amount += 5) {
      text = fill.shade(amount)
    }
  }
  return { primary: fill.toHexString(), foreground: text.toHexString(), lightSurfaces }
}

export function resolveAppearance(
  appearance: Appearance,
  systemIsDark: boolean,
): ResolvedAppearance {
  return appearance === 'system' ? (systemIsDark ? 'dark' : 'light') : appearance
}

export function createAppTheme(
  resolved: ResolvedAppearance,
  accent = APP_PRIMARY_COLOR,
): ThemeConfig {
  const isDark = resolved === 'dark'
  const { primary, foreground, lightSurfaces } = getAccentColors(accent, isDark)

  return {
    algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      ...lightSurfaces,
      colorPrimary: primary,
      colorPrimaryText: foreground,
      colorLink: foreground,
      colorInfo: '#0284c7',
      colorSuccess: '#10B981',
      colorWarning: '#F59E0B',
      colorError: '#EF4444',
      colorBgBase: isDark ? '#18191A' : '#FFFFFF',
      colorBgContainer: isDark ? '#242526' : '#FFFFFF',
      colorBgElevated: isDark ? '#242526' : '#FFFFFF',
      colorBgLayout: isDark ? '#18191A' : '#F8FAFC',
      colorFillQuaternary: isDark ? '#3A3B3C' : '#F8FAFC',
      colorText: isDark ? '#E4E6EB' : '#0F172A',
      colorTextSecondary: isDark ? '#B0B3B8' : '#475569',
      colorTextTertiary: isDark ? '#8A8D91' : '#94A3B8',
      colorBorder: isDark ? '#393A3B' : '#CBD5E1',
      colorBorderSecondary: isDark ? '#2F3031' : '#E2E8F0',
      colorSplit: isDark ? '#393A3B' : '#E2E8F0',
      borderRadius: 8,
      borderRadiusLG: 12,
      borderRadiusSM: 6,
      fontSize: 13,
      fontSizeSM: 11,
      fontSizeLG: 15,
      fontSizeXL: 19,
      fontSizeHeading1: 37,
      fontSizeHeading2: 29,
      fontSizeHeading3: 23,
      fontSizeHeading4: 19,
      fontSizeHeading5: 15,
      boxShadow: isDark
        ? '0 1px 3px 0 rgb(0 0 0 / 40%), 0 1px 2px -1px rgb(0 0 0 / 40%)'
        : '0 1px 3px 0 rgb(15 23 42 / 6%), 0 1px 2px -1px rgb(15 23 42 / 4%)',
      boxShadowSecondary: isDark
        ? '0 12px 32px -4px rgb(0 0 0 / 50%), 0 4px 12px -2px rgb(0 0 0 / 30%)'
        : '0 10px 25px -5px rgb(15 23 42 / 8%), 0 8px 10px -6px rgb(15 23 42 / 4%)',
      fontFamily:
        "'Plus Jakarta Sans', 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    },
    components: {
      Button: {
        controlHeight: 36,
        borderRadius: 8,
        fontWeight: 600,
      },
      Card: {
        headerBg: 'transparent',
      },
      Drawer: {
        paddingLG: 20,
      },
      Modal: {
        headerBg: 'transparent',
        footerBg: 'transparent',
      },
      Input: {
        controlHeight: 36,
        borderRadius: 8,
        colorBgContainer: isDark ? '#3A3B3C' : '#FFFFFF',
        colorBorder: isDark ? '#393A3B' : '#CBD5E1',
      },
      Select: {
        controlHeight: 36,
        borderRadius: 8,
        colorBgContainer: isDark ? '#3A3B3C' : '#FFFFFF',
        colorBorder: isDark ? '#393A3B' : '#CBD5E1',
      },
      DatePicker: {
        controlHeight: 36,
        borderRadius: 8,
        colorBgContainer: isDark ? '#3A3B3C' : '#FFFFFF',
        colorBorder: isDark ? '#393A3B' : '#CBD5E1',
      },
      Table: {
        cellPaddingBlock: 10,
        cellPaddingInline: 12,
        headerBg: isDark ? '#242526' : '#FAFBFC',
        headerColor: isDark ? '#E4E6EB' : '#334155',
        rowHoverBg: isDark ? '#2A2B2C' : '#F8FAFC',
        borderColor: isDark ? '#393A3B' : '#CBD5E1',
      },
      Menu: {
        itemBorderRadius: 8,
        itemHeight: 38,
        itemBg: isDark ? '#242526' : '#FFFFFF',
        itemSelectedBg: new FastColor(primary).setA(isDark ? 0.16 : 0.08).toRgbString(),
        itemColor: isDark ? '#E4E6EB' : '#334155',
        itemSelectedColor: foreground,
      },
      Tag: {
        borderRadiusSM: 6,
      },
      Segmented: {
        itemSelectedBg: primary,
        itemSelectedColor: '#FFFFFF',
        itemHoverBg: isDark ? '#3A3B3C' : '#F1F5F9',
        itemHoverColor: isDark ? '#E4E6EB' : '#0F172A',
        itemColor: isDark ? '#B0B3B8' : '#475569',
        trackBg: isDark ? '#242526' : '#F1F5F9',
        trackPadding: 3,
        borderRadius: 8,
        borderRadiusSM: 6,
      },
    },
  }
}
