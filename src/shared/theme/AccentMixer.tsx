import { type PointerEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FastColor } from '@ant-design/fast-color'
import { Input } from 'antd'

import { parseAccent } from './theme'
import styles from './ThemePanel.module.scss'

export function AccentMixer({
  value,
  onChange,
}: {
  value: string
  onChange: (hex: string) => void
}) {
  const { t } = useTranslation()
  const [hsv, setHsv] = useState(() => new FastColor(value).toHsv())
  const [text, setText] = useState(value)
  const parsed = parseAccent(text)
  const invalid = !parsed
  const preview = parsed ?? value
  const hue = 'hsl(' + hsv.h + ' 100% 50%)'

  // Keep drag feedback local until release to avoid re-theming every table on each move.
  function update(next: typeof hsv, commit: boolean) {
    const hex = new FastColor(next).toHexString()
    setHsv(next)
    setText(hex)
    if (commit) onChange(hex)
  }

  function point(event: PointerEvent<HTMLButtonElement>) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const clamp = (n: number) => Math.max(0, Math.min(1, n))
    update(
      {
        ...hsv,
        s: clamp((event.clientX - left) / width),
        v: clamp(1 - (event.clientY - top) / height),
      },
      event.type === 'pointerup',
    )
  }

  return (
    <div className={styles.mixer}>
      <button
        type="button"
        className={styles.plane}
        style={{ backgroundColor: hue }}
        aria-label={t('theme.spectrum')}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          point(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
        }}
        onPointerUp={point}
        onPointerCancel={() => {
          setHsv(new FastColor(value).toHsv())
          setText(value)
        }}
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          const axis = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? 's' : 'v'
          const step = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.01 : 0.01
          update({ ...hsv, [axis]: Math.max(0, Math.min(1, hsv[axis] + step)) }, true)
        }}
      >
        <span style={{ left: hsv.s * 100 + '%', top: (1 - hsv.v) * 100 + '%' }} />
      </button>
      <input
        type="range"
        aria-label={t('theme.hue')}
        className={styles.hue}
        min={0}
        max={359}
        value={hsv.h}
        onChange={(e) =>
          update({ ...hsv, h: e.target.valueAsNumber }, !e.target.matches(':active'))
        }
        onPointerUp={() => onChange(preview)}
        onBlur={() => onChange(preview)}
      />
      <Input
        aria-label="HEX"
        aria-invalid={invalid}
        value={text}
        prefix={<span className={styles.sample} style={{ background: preview }} />}
        suffix="HEX"
        status={invalid ? 'error' : undefined}
        onChange={(e) => {
          const raw = e.target.value
          setText(raw)
          const hex = parseAccent(raw)
          if (hex) {
            setHsv(new FastColor(hex).toHsv())
            onChange(hex)
          }
        }}
      />
      {invalid && (
        <span className={styles.error} role="alert">
          {t('theme.invalidHex')}
        </span>
      )}
    </div>
  )
}
