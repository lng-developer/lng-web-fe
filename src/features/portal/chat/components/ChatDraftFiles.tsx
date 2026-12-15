import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseOutlined, PaperClipOutlined } from '@ant-design/icons'
import { Alert, Button } from 'antd'
import { MAX_CHAT_FILES, type useChatDraft } from './useChatDraft'
import styles from './ChatMessageActions.module.scss'

function ImagePreview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!image.current) return
    const url = URL.createObjectURL(file)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={image} alt={file.name} draggable={false} />
}

export function ChatDraftFiles({ draft }: { draft: ReturnType<typeof useChatDraft> }) {
  const { t } = useTranslation()
  const { files, failed, pending, remove } = draft
  return (
    <>
      {failed && (
        <Alert
          type="error"
          title={t('chatMedia.sendFailed')}
          description={draft.text !== failed.text ? failed.text : undefined}
        />
      )}
      {files.length > MAX_CHAT_FILES && (
        <Alert type="warning" title={t('chatMedia.fileLimit', { count: MAX_CHAT_FILES })} />
      )}
      {files.length > 0 && (
        <div className={styles.fileList}>
          {files.map(({ uid, file }) => {
            const image = file.type.startsWith('image/')
            return (
              <div key={uid} className={image ? styles.imageChip : styles.fileChip}>
                {image ? (
                  <ImagePreview file={file} />
                ) : (
                  <>
                    <PaperClipOutlined />
                    <span className="min-w-0 flex-1 truncate" title={file.name}>
                      {file.name}
                    </span>
                  </>
                )}
                <Button
                  type="text"
                  size="small"
                  shape="circle"
                  icon={<CloseOutlined />}
                  aria-label={t('chatMedia.removeAttachment', { name: file.name })}
                  disabled={pending}
                  onClick={() => remove(uid)}
                />
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
