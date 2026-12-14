import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeftOutlined, CheckOutlined, CloseOutlined, UndoOutlined } from '@ant-design/icons'
import { Button } from 'antd'

import { AccentMixer } from './AccentMixer'
import { accentPresets, APP_PRIMARY_COLOR, type Appearance } from './theme'
import { useThemePreference } from './themeContext'
import styles from './ThemePanel.module.scss'

export function ThemePanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { appearance, resolved, accent, setAppearance, setAccent } = useThemePreference()
  const [mixing, setMixing] = useState(false)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    panel.current
      ?.querySelector<HTMLButtonElement>(
        mixing ? 'button[aria-keyshortcuts]' : 'button[aria-pressed=true]',
      )
      ?.focus({ preventScroll: true })
  }, [mixing])
  const presets = Object.entries(accentPresets)
  const selected = presets.find(([, color]) => color === accent)?.[0] ?? 'custom'

  function chooseAppearance(next: Appearance) {
    if (
      next === resolved ||
      !document.startViewTransition ||
      !window.CSS?.supports('selector(:active-view-transition-type(appearance))') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setAppearance(next)
      return
    }
    document.startViewTransition({
      types: ['appearance'],
      update: () => flushSync(() => setAppearance(next)),
    })
  }

  return (
    <section
      ref={panel}
      role="dialog"
      aria-label={t('theme.label')}
      className={styles.panel}
      onKeyDownCapture={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div className={styles.heading}>
        {t('theme.label')}
        <Button
          type="text"
          size="small"
          aria-label={t('common.close')}
          icon={<CloseOutlined aria-hidden />}
          onClick={onClose}
        />
      </div>
      <div className={styles.modes} role="group" aria-label={t('theme.label')}>
        {(['light', 'dark', 'system'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={mode === appearance}
            onClick={() => chooseAppearance(mode)}
          >
            <span className={styles.preview} aria-hidden>
              {mode !== 'dark' && <span className={styles.light} />}
              {mode !== 'light' && <span className={styles.dark} />}
            </span>
            {t('theme.' + mode)}
          </button>
        ))}
      </div>
      <div>
        <div className={styles.caption}>
          {mixing ? (
            <Button
              type="text"
              size="small"
              icon={<ArrowLeftOutlined aria-hidden />}
              onClick={() => setMixing(false)}
            >
              {t('theme.accent')}
            </Button>
          ) : (
            t('theme.accent')
          )}
          <span aria-live="polite">{mixing ? accent.toUpperCase() : t('theme.' + selected)}</span>
        </div>
        {mixing ? (
          <AccentMixer value={accent} onChange={setAccent} />
        ) : (
          <div className={styles.colors} role="group" aria-label={t('theme.accent')}>
            {[...presets, ['custom', '']].map(([name, color]) => (
              <button
                key={name}
                type="button"
                aria-pressed={selected === name}
                onClick={() => (color ? setAccent(color) : setMixing(true))}
              >
                <span className={styles.swatch} aria-hidden style={{ color: color || undefined }} />
                {t('theme.' + name)}
                {selected === name && <CheckOutlined aria-hidden />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={styles.footer}>
        <Button
          type="text"
          icon={<UndoOutlined aria-hidden />}
          onClick={() => {
            setAccent(APP_PRIMARY_COLOR)
            setAppearance('light')
            setMixing(false)
          }}
        >
          {t('theme.reset')}
        </Button>
        <Button type="primary" onClick={onClose}>
          {t('common.done')}
        </Button>
      </div>
    </section>
  )
}
