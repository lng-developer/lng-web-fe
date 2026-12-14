import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BgColorsOutlined } from '@ant-design/icons'
import { Button, Popover, Tooltip } from 'antd'

import { ThemePanel } from './ThemePanel'
import styles from './ThemeSwitch.module.scss'

type ThemeSwitchProps = {
  showTooltip?: boolean
}

export function ThemeSwitch({ showTooltip = true }: ThemeSwitchProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = t('theme.label')

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  const button = (
    <Button
      ref={trigger}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={styles.button}
      icon={<BgColorsOutlined aria-hidden />}
      type="text"
    />
  )

  return (
    <Popover
      placement="bottom"
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      destroyOnHidden
      styles={{ container: { padding: 0, borderRadius: 14 } }}
      content={<ThemePanel onClose={close} />}
    >
      {showTooltip ? <Tooltip title={open ? null : label}>{button}</Tooltip> : button}
    </Popover>
  )
}
