import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Modal, Skeleton } from 'antd'

import { FeedbackAlert } from '@/shared/ui'

import { type AvatarAdjustment, INITIAL_AVATAR_CROP } from './avatarCrop'
import { StaffAvatarCrop } from './StaffAvatarCrop'
import styles from './StaffAvatarCrop.module.scss'

export function StaffAvatarPreviewModal({
  open,
  source,
  original,
  saving,
  error,
  onSave,
  onClose,
}: {
  open: boolean
  source?: string | null
  original?: HTMLImageElement
  saving: boolean
  error?: string
  onSave?: (adjustment: AvatarAdjustment) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [crop, setCrop] = useState(INITIAL_AVATAR_CROP)
  const [loaded, setLoaded] = useState<{ source: string; image: HTMLImageElement }>()
  const [loadError, setLoadError] = useState(false)
  const image = original ?? (loaded?.source === source ? loaded?.image : undefined)
  const editing = Boolean(onSave)

  useEffect(() => {
    if (!open || !editing || !source || image) return

    const next = new Image()
    if (/^https?:\/\//i.test(source)) next.crossOrigin = 'anonymous'
    next.onload = () => setLoaded({ source, image: next })
    next.onerror = () => setLoadError(true)
    next.src = source
    return () => {
      next.onload = null
      next.onerror = null
    }
  }, [open, editing, source, image])

  return (
    <Modal
      open={open}
      title={t(editing ? 'hr.avatarEdit' : 'hr.avatarCrop')}
      centered
      width={700}
      closable={!saving}
      keyboard={!saving}
      mask={{ closable: !saving }}
      onCancel={onClose}
      afterClose={() => {
        setCrop(INITIAL_AVATAR_CROP)
        setLoadError(false)
      }}
      footer={
        editing ? (
          <>
            <Button onClick={onClose} disabled={saving}>
              {t('hr.cancel')}
            </Button>
            <Button
              type="primary"
              onClick={() => image && onSave?.({ image, crop })}
              disabled={!image}
              loading={saving}
            >
              {t('hr.avatarSave')}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{t('common.close')}</Button>
        )
      }
    >
      <div className={styles.preview}>
        {error && <FeedbackAlert type="error" title={error} />}
        {editing ? (
          image ? (
            <StaffAvatarCrop image={image} crop={crop} onChange={setCrop} disabled={saving} />
          ) : loadError ? (
            <FeedbackAlert type="error" title={t('hr.avatarUnreadable')} />
          ) : (
            <Skeleton.Avatar size={176} active />
          )
        ) : source ? (
          <img className={styles.previewImage} src={source} alt={t('hr.avatarCrop')} />
        ) : null}
      </div>
    </Modal>
  )
}
