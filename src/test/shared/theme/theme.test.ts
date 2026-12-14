import { FastColor } from '@ant-design/fast-color'
import { theme } from 'antd'
import { describe, expect, it } from 'vitest'

import { accentPresets, createAppTheme, resolveAppearance } from '@/shared/theme/theme'

describe('theme foundation', () => {
  it('resolves explicit and system appearances', () => {
    expect(resolveAppearance('light', true)).toBe('light')
    expect(resolveAppearance('dark', false)).toBe('dark')
    expect(resolveAppearance('system', true)).toBe('dark')
    expect(resolveAppearance('system', false)).toBe('light')
  })

  it('keeps the LNG primary color in both themes', () => {
    expect(createAppTheme('light').token?.colorPrimary).toBe('#2563eb')
    expect(createAppTheme('dark').token?.colorPrimary).toBe('#2563eb')
  })

  it('shares accents across controls without changing semantic colors', () => {
    const selected = createAppTheme('light', '#1458b8')
    expect(selected.token?.colorPrimary).toBe('#1458b8')
    expect(selected.components?.Segmented?.itemSelectedBg).toBe('#1458b8')
    expect(selected.components?.Menu?.itemSelectedColor).toBe('#1458b8')
    for (const key of ['colorError', 'colorWarning', 'colorSuccess', 'colorInfo'] as const) {
      expect(selected.token?.[key]).toBe(createAppTheme('light').token?.[key])
    }
  })

  it.each(['light', 'dark'] as const)('keeps accent labels readable in %s mode', (mode) => {
    for (const accent of [...Object.values(accentPresets), '#ffffff', '#000000', '#ffff00']) {
      const token = theme.getDesignToken(createAppTheme(mode, accent))
      const solid = new FastColor(token.colorPrimary).getLuminance()
      expect(1.05 / (solid + 0.05)).toBeGreaterThanOrEqual(4.5)
      const text = new FastColor(token.colorPrimaryText).getLuminance()
      for (const bg of [token.colorBgContainer, token.colorPrimaryBg, token.colorPrimaryBgHover]) {
        const surface = new FastColor(bg).getLuminance()
        expect(
          (Math.max(text, surface) + 0.05) / (Math.min(text, surface) + 0.05),
          `${mode} ${accent} on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('uses bright white card surfaces and subtle borders in light mode', () => {
    const light = createAppTheme('light').token

    expect(light?.colorBgBase).toBe('#FFFFFF')
    expect(light?.colorBgContainer).toBe('#FFFFFF')
    expect(light?.colorBgLayout).toBe('#F8FAFC')
    expect(light?.colorBorder).toBe('#CBD5E1')
    expect(light?.colorBorderSecondary).toBe('#E2E8F0')
  })

  it('uses dark borders in dark mode', () => {
    const dark = createAppTheme('dark').token

    expect(dark?.colorBgLayout).toBe('#18191A')
    expect(dark?.colorBgContainer).toBe('#242526')
    expect(dark?.colorBorder).toBe('#393A3B')
    expect(dark?.colorBorderSecondary).toBe('#2F3031')
  })
})
