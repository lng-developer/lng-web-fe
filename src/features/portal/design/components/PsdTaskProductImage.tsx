import { PictureOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ZoomableImage } from '@/shared/ui'

import styles from '../pages/PsdTasksPage.module.scss'

export function PsdTaskProductImage({ sources, alt }: { sources: string[]; alt: string }) {
  const { t } = useTranslation()
  const [sourceIndex, setSourceIndex] = useState(0)
  const src = sources[sourceIndex]

  return (
    <div className={styles.imageCell}>
      {src ? (
        <ZoomableImage
          key={src}
          src={src}
          alt={alt}
          width={100}
          height={100}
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
