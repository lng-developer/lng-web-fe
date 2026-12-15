import { type Dispatch, type HTMLAttributes, type SetStateAction, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Slider } from 'antd'

import {
  type AvatarAdjustment,
  type AvatarCrop,
  getAvatarCropRect,
  MAX_AVATAR_ZOOM,
  MIN_AVATAR_ZOOM,
  moveAvatarCrop,
} from './avatarCrop'
import styles from './StaffAvatarCrop.module.scss'

const ZOOM_STEP = 10
const KEYBOARD_MOVEMENT: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-0.04, 0],
  ArrowRight: [0.04, 0],
  ArrowUp: [0, -0.04],
  ArrowDown: [0, 0.04],
}

function getPreviewStyle(image: HTMLImageElement, crop: AvatarCrop) {
  const { left, top, width, height } = getAvatarCropRect(image, crop)
  return {
    left: `${left * 100}%`,
    top: `${top * 100}%`,
    width: `${width * 100}%`,
    height: `${height * 100}%`,
  }
}

export function StaffAvatarFrame({
  image,
  crop,
  alt,
  className,
  ...props
}: AvatarAdjustment & HTMLAttributes<HTMLDivElement> & { alt: string }) {
  return (
    <div {...props} className={[styles.frame, className].filter(Boolean).join(' ')}>
      <img alt={alt} src={image.src} draggable={false} style={getPreviewStyle(image, crop)} />
    </div>
  )
}

export function StaffAvatarCrop({
  image,
  crop,
  onChange,
  disabled,
}: AvatarAdjustment & { onChange: Dispatch<SetStateAction<AvatarCrop>>; disabled: boolean }) {
  const { t } = useTranslation()
  const hintId = useId()
  const guide = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; x: number; y: number }>(null)
  const move = (dx: number, dy: number) =>
    onChange((previous) => moveAvatarCrop(image, previous, dx, dy))
  const zoomBy = (amount: number) =>
    onChange((previous) => ({
      ...previous,
      zoom: Math.min(MAX_AVATAR_ZOOM, Math.max(MIN_AVATAR_ZOOM, previous.zoom + amount)),
    }))

  return (
    <div className={styles.editor}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- This two-axis photo editor supports keyboard and pointer movement. */}
      <div
        className={styles.stage}
        role="application"
        aria-label={t('hr.avatarCropArea')}
        aria-describedby={hintId}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0 || drag.current) return
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        }}
        onPointerMove={(event) => {
          const previous = drag.current
          if (disabled || previous?.pointerId !== event.pointerId) return
          const size = guide.current?.getBoundingClientRect().width
          if (!size) return
          move((event.clientX - previous.x) / size, (event.clientY - previous.y) / size)
          drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onKeyDown={(event) => {
          const direction = KEYBOARD_MOVEMENT[event.key]
          if (disabled || !direction) return
          event.preventDefault()
          move(...direction)
        }}
      >
        <div ref={guide} className={styles.guide}>
          <img
            className={styles.photoContext}
            src={image.src}
            alt=""
            draggable={false}
            style={getPreviewStyle(image, crop)}
          />
          <StaffAvatarFrame image={image} crop={crop} alt="" />
        </div>
      </div>
      <div className={styles.zoom} role="group" aria-label={t('hr.avatarZoom')}>
        <Button
          aria-label={t('hr.avatarZoomOut')}
          title={t('hr.avatarZoomOut')}
          type="text"
          icon={<MinusOutlined />}
          disabled={disabled || crop.zoom <= MIN_AVATAR_ZOOM}
          onClick={() => zoomBy(-ZOOM_STEP)}
        />
        <Slider
          ariaLabelForHandle={t('hr.avatarZoom')}
          ariaValueTextFormatterForHandle={(value) => `${value}%`}
          min={MIN_AVATAR_ZOOM}
          max={MAX_AVATAR_ZOOM}
          step={5}
          value={crop.zoom}
          disabled={disabled}
          tooltip={{ formatter: (value) => `${value}%` }}
          onChange={(zoom) => onChange((previous) => ({ ...previous, zoom }))}
        />
        <Button
          aria-label={t('hr.avatarZoomIn')}
          title={t('hr.avatarZoomIn')}
          type="text"
          icon={<PlusOutlined />}
          disabled={disabled || crop.zoom >= MAX_AVATAR_ZOOM}
          onClick={() => zoomBy(ZOOM_STEP)}
        />
      </div>
      <div id={hintId} className={styles.hint}>
        {t('hr.avatarCropHint')}
      </div>
    </div>
  )
}
