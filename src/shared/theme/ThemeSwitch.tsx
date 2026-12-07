import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { MoonOutlined, SunOutlined } from '@ant-design/icons'
import { Button, Tooltip } from 'antd'

import { useThemePreference } from './themeContext'
import styles from './ThemeSwitch.module.scss'

type ThemeSwitchProps = {
  showTooltip?: boolean
}

export function ThemeSwitch({ showTooltip = true }: ThemeSwitchProps) {
  const { t } = useTranslation()
  const { resolved, setAppearance } = useThemePreference()
  const isDark = resolved === 'dark'

  const toggleAppearance = () => {
    const nextAppearance = isDark ? 'light' : 'dark'
    if (
      !document.startViewTransition ||
      !window.CSS?.supports('selector(:active-view-transition-type(appearance))') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setAppearance(nextAppearance)
      return
    }

    document.startViewTransition({
      types: ['appearance'],
      update: () => flushSync(() => setAppearance(nextAppearance)),
    })
  }

  const button = (
    <Button
      aria-label={t('theme.label', { defaultValue: 'Appearance' })}
      aria-pressed={isDark}
      className={styles.button}
      icon={isDark ? <MoonOutlined aria-hidden /> : <SunOutlined aria-hidden />}
      type="text"
      onClick={toggleAppearance}
    />
  )

  return showTooltip ? (
    <Tooltip title={t('theme.label', { defaultValue: 'Appearance' })}>{button}</Tooltip>
  ) : (
    button
  )
}
