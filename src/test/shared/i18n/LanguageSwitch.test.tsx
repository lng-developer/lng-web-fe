import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import i18n, { LANGUAGE_STORAGE_KEY, switchLanguage } from '@/shared/i18n/i18n'
import { LanguageSwitch } from '@/shared/i18n/LanguageSwitch'
import languageSwitchStyles from '@/shared/i18n/LanguageSwitch.module.scss'

describe('LanguageSwitch', () => {
  beforeEach(async () => {
    localStorage.clear()
    await switchLanguage('en')
  })

  afterEach(cleanup)

  it('shows the active language in one styled button and toggles to Vietnamese', async () => {
    render(<LanguageSwitch />)

    const languageButton = screen.getByRole('button', { name: 'Language' })
    expect(languageButton).toHaveClass(languageSwitchStyles.button)
    expect(languageButton).toHaveTextContent('EN')
    expect(document.documentElement.lang).toBe('en')

    fireEvent.click(languageButton)

    await waitFor(() => expect(i18n.resolvedLanguage).toBe('vi'))
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('vi')
    expect(screen.getByRole('button', { name: 'Ngôn ngữ' })).toHaveTextContent('VI')
    expect(document.documentElement.lang).toBe('vi')
  })

  it('switchLanguage dynamically loads resource bundle if missing', async () => {
    i18n.removeResourceBundle('vi', 'common')
    expect(i18n.hasResourceBundle('vi', 'common')).toBe(false)

    await switchLanguage('vi')

    expect(i18n.hasResourceBundle('vi', 'common')).toBe(true)
    expect(i18n.resolvedLanguage).toBe('vi')
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('vi')
  })
})
