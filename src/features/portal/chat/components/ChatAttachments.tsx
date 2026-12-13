import { cloneElement, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, PaperClipOutlined } from '@ant-design/icons'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, Image } from 'antd'

import type { ChatMessage } from '@/features/portal/chat/api/chatApi'
import {
  AuthenticatedMediaImage,
  downloadMediaAsset,
  useAuthenticatedMediaUrl,
} from '@/shared/media'

import { isImageAttachment } from './chatViewUtils'
import styles from './ChatAttachments.module.scss'

const previewActionClass = 'ant-image-preview-actions-action'

export function ChatAttachments({ message }: { message: ChatMessage }) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null)
  const { url: previewUrl, loading: previewLoading } = useAuthenticatedMediaUrl(preview?.url)
  const imageLabel = t('chatMedia.imageAttachment')
  const download = useMutation({
    mutationFn: ({ url, name }: { url: string; name: string }) => downloadMediaAsset(url, name),
  })
  const isPreviewDownload = Boolean(preview && download.variables?.url === preview.url)
  const downloadingPreview = isPreviewDownload && download.isPending
  const downloadImageLabel = t('chatMedia.downloadImage')
  const assets = message.assets?.length
    ? message.assets
    : message.assetIds.map((id) => ({
        id,
        originalFilename: null,
        mimeType: null,
        downloadUrl: `/api/media/assets/${id}/download`,
      }))
  if (!assets.length) return null
  return (
    <div className={styles.attachments}>
      {assets.map((asset) => {
        const name = asset.originalFilename || asset.id
        const url = asset.downloadUrl || `/api/media/assets/${asset.id}/download`
        const downloading = download.isPending && download.variables?.url === url
        return isImageAttachment(asset.mimeType) ? (
          <button
            key={asset.id}
            type="button"
            className={styles.imageButton}
            aria-label={t('chatMedia.previewImage')}
            aria-haspopup="dialog"
            onClick={() => setPreview({ url, name })}
          >
            <AuthenticatedMediaImage alt={imageLabel} downloadUrl={url} className={styles.image} />
          </button>
        ) : (
          <Button
            key={asset.id}
            className={styles.download}
            type="link"
            icon={<PaperClipOutlined />}
            loading={downloading}
            onClick={() => download.mutate({ url, name })}
          >
            {name}
          </Button>
        )
      })}
      {preview && previewUrl ? (
        <Image.PreviewGroup
          items={[previewUrl]}
          classNames={{ popup: { actions: styles.previewActions } }}
          preview={{
            open: true,
            alt: imageLabel,
            zIndex: 2147483080,
            onOpenChange: (open) => {
              if (!open) setPreview(null)
            },
            actionsRender: (actions) => (
              <>
                {cloneElement(
                  actions,
                  undefined,
                  (actions.props as { children?: ReactNode }).children,
                  <button
                    type="button"
                    className={
                      downloadingPreview
                        ? `${previewActionClass} ${previewActionClass}-disabled`
                        : previewActionClass
                    }
                    aria-label={downloadImageLabel}
                    title={downloadImageLabel}
                    disabled={downloadingPreview}
                    onClick={() => download.mutate(preview)}
                  >
                    <DownloadOutlined />
                  </button>,
                )}
                {isPreviewDownload && download.isError ? (
                  <Alert type="error" title={t('chatMedia.downloadFailed')} />
                ) : null}
              </>
            ),
          }}
        />
      ) : null}
      {preview && !previewLoading && !previewUrl ? (
        <Alert type="error" title={t('chatMedia.previewFailed')} />
      ) : null}
      {download.isError && (!previewUrl || !isPreviewDownload) ? (
        <Alert type="error" title={t('chatMedia.downloadFailed')} />
      ) : null}
    </div>
  )
}
