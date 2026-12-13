import { I18nextProvider } from 'react-i18next'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Modal } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/shared/i18n/i18n'
import { ACCENT_STORAGE_KEY, THEME_STORAGE_KEY } from '@/shared/theme/theme'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { PopupModal } from '@/shared/ui'
import { ThemeSwitch } from '@/shared/theme/ThemeSwitch'
import themeSwitchStyles from '@/shared/theme/ThemeSwitch.module.scss'

describe('ThemeProvider', () => {
  beforeEach(async () => {
    localStorage.clear()
    await i18n.changeLanguage('en')
  })

  afterEach(cleanup)

  it('defaults to light appearance', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <ThemeSwitch />
        </ThemeProvider>
      </I18nextProvider>,
    )

    const appearanceButton = screen.getByRole('button', { name: 'Appearance' })

    expect(appearanceButton).toHaveClass(themeSwitchStyles.button)
    expect(appearanceButton).toHaveAttribute('aria-expanded', 'false')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  function openPicker() {
    const view = render(
      <ThemeProvider>
        <ThemeSwitch />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Appearance' }))
    return view
  }

  it('keeps the previous appearance and restores the accent after remount', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    localStorage.setItem(ACCENT_STORAGE_KEY, 'invalid')
    const view = openPicker()
    expect(screen.getByRole('button', { name: 'Ocean' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Emerald' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#059669')
    fireEvent.click(screen.getByRole('button', { name: 'System' }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    view.unmount()
    openPicker()
    expect(screen.getByRole('button', { name: 'Emerald' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#2563eb')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('only applies complete HEX values and supports the mixer and keyboard dismissal', () => {
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
    const hue = screen.getByRole('slider', { name: 'Hue' })
    fireEvent.blur(hue)
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#2563eb')
    const input = screen.getByRole('textbox', { name: 'HEX' })
    fireEvent.change(input, { target: { value: 'GG1234' } })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#2563eb')
    fireEvent.change(input, { target: { value: '#FF0000' } })
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#ff0000')
    fireEvent.change(hue, { target: { value: '120' } })
    fireEvent.pointerUp(hue)
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#00ff00')
    const plane = screen.getByRole('button', { name: 'Saturation and brightness' })
    vi.spyOn(plane, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100))
    fireEvent.pointerUp(plane, { clientX: 100, clientY: 0 })
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('#80ff80')
    fireEvent.keyDown(hue, { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Appearance' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('uses the same controls without a tooltip on the Vietnamese sign-in page', async () => {
    await i18n.changeLanguage('vi')
    render(
      <ThemeProvider>
        <ThemeSwitch showTooltip={false} />
      </ThemeProvider>,
    )
    const trigger = screen.getByRole('button', { name: 'Giao diện' })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn' }))
    const plane = screen.getByRole('button', { name: 'Độ bão hòa và độ sáng' })
    expect(plane).toHaveFocus()
    fireEvent.keyDown(plane, { key: 'ArrowLeft' })
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).not.toBe('#2563eb')
    fireEvent.click(screen.getByRole('button', { name: 'Màu chủ đạo' }))
    expect(screen.getByRole('button', { name: 'Tùy chọn' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }))
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([false, true])('respects reduced motion when switching themes (%s)', (reducedMotion) => {
    const snapshotTheme = vi.fn()
    const transition = vi.fn(({ update, types }: StartViewTransitionOptions) => {
      update?.()
      snapshotTheme(
        document.documentElement.dataset.theme,
        document.documentElement.style.colorScheme,
        types,
      )
    })
    const originalTransition = Object.getOwnPropertyDescriptor(document, 'startViewTransition')
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: transition,
    })
    vi.stubGlobal('CSS', { supports: () => true })
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: reducedMotion && media === '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))

    try {
      render(
        <ThemeProvider>
          <ThemeSwitch />
        </ThemeProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Appearance' }))
      fireEvent.click(screen.getByRole('button', { name: 'Dark' }))

      expect(document.documentElement.dataset.theme).toBe('dark')
      if (reducedMotion) {
        expect(transition).not.toHaveBeenCalled()
      } else {
        expect(snapshotTheme).toHaveBeenCalledWith('dark', 'dark', ['appearance'])
      }
    } finally {
      cleanup()
      if (originalTransition)
        Object.defineProperty(document, 'startViewTransition', originalTransition)
      else Reflect.deleteProperty(document, 'startViewTransition')
      vi.unstubAllGlobals()
    }
  })

  it('places application modals near the top by default', () => {
    render(
      <ThemeProvider>
        <Modal open title="Application modal" />
      </ThemeProvider>,
    )

    expect(screen.getByRole('dialog').closest('.ant-modal-wrap')).not.toHaveClass(
      'ant-modal-centered',
    )
    expect(screen.getByRole('dialog').closest('.ant-modal')).toHaveStyle({ top: '6vh' })
    expect(screen.getByRole('dialog').querySelector('.ant-modal-body')).toHaveStyle({
      maxHeight: 'calc(94dvh - 160px)',
      overflowY: 'auto',
    })
  })

  it('places shared popup modals near the top', async () => {
    render(
      <ThemeProvider>
        <PopupModal open title="Shared popup" onCancel={() => undefined} />
      </ThemeProvider>,
    )

    const dialog = await screen.findByRole('dialog')
    expect(dialog.closest('.ant-modal-wrap')).not.toHaveClass('ant-modal-centered')
    expect(dialog.closest('.ant-modal')).toHaveStyle({ top: '6vh' })
    expect(dialog.querySelector('.ant-modal-body')).toHaveStyle({
      maxHeight: 'calc(94dvh - 160px)',
      overflowY: 'auto',
    })
  })
})
