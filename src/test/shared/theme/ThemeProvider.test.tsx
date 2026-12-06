import { I18nextProvider } from 'react-i18next'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Modal } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/shared/i18n/i18n'
import { THEME_STORAGE_KEY } from '@/shared/theme/theme'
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
    expect(appearanceButton).toHaveAttribute('aria-pressed', 'false')
    expect(appearanceButton.querySelector('[data-icon="sun"]')).toBeInTheDocument()
    expect(appearanceButton.querySelector('[data-icon="moon"]')).not.toBeInTheDocument()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('persists an explicit appearance', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <ThemeSwitch />
        </ThemeProvider>
      </I18nextProvider>,
    )

    const appearanceButton = screen.getByRole('button', { name: 'Appearance' })

    fireEvent.click(appearanceButton)

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(appearanceButton).toHaveAttribute('aria-pressed', 'true')
    expect(appearanceButton.querySelector('[data-icon="moon"]')).toBeInTheDocument()
    expect(appearanceButton.querySelector('[data-icon="sun"]')).not.toBeInTheDocument()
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
