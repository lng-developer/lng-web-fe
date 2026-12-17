import { PictureOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useActionAccess } from '@/shared/auth/permissions'
import { ZoomableImage } from '@/shared/ui'

import type { DesignTaskRow } from '../api/designApi'
import styles from './DesignTaskProductImage.module.scss'

export function DesignTaskProductImage({
  task,
  alt,
}: {
  task: DesignTaskRow
  alt?: string | null
}) {
  const can = useActionAccess()
  const canDownload = can('MEDIA:DOWNLOAD', true, { scopeType: 'shop', scopeId: task.shop?.id })
  const candidates = [
    task.image,
    task.imageUrl,
    task.thumbnailAsset?.downloadUrl,
    task.listing?.productImageUrl,
    task.listing?.productImageFallbackUrl,
    task.latestSubmission?.assets?.find((asset) => asset.mimeType?.startsWith('image/'))
      ?.downloadUrl,
  ]
  const sources = [
    ...new Set(
      candidates.filter(
        (url): url is string => !!url && (canDownload || !url.includes('/api/media/assets/')),
      ),
    ),
  ]
  return (
    <ProductImage
      key={sources.join('\n')}
      sources={sources}
      alt={alt}
      fallback={task.listing?.productImageUrl}
    />
  )
}

function ProductImage({
  sources,
  alt,
  fallback,
}: {
  sources: string[]
  alt?: string | null
  fallback?: string | null
}) {
  const { t } = useTranslation()
  const [sourceIndex, setSourceIndex] = useState(0)
  const src = sources[sourceIndex]

  return (
    <div className={styles.imageCell}>
      {src ? (
        <ZoomableImage
          key={src}
          downloadUrl={src}
          fallback={src.startsWith('/') && fallback?.startsWith('https://') ? fallback : undefined}
          alt={alt || t('portal.design.productImage')}
          width={64}
          height={64}
          style={{ objectFit: 'cover' }}
          onError={() => setSourceIndex(sourceIndex + 1)}
        />
      ) : (
        <PictureOutlined
          className={styles.imagePlaceholder}
          aria-label={t('common.imageUnavailable')}
        />
      )}
    </div>
  )
}
