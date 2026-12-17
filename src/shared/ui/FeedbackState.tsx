import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckOutlined, CopyOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button } from 'antd'

import { copyText } from './copyText'
import assets from './feedbackAssets.json'
import styles from './FeedbackState.module.scss'

type Illustration = keyof typeof assets

export function FeedbackImage({
  name,
  compact = false,
}: {
  name: Illustration
  compact?: boolean
}) {
  const [failed, setFailed] = useState<string>()
  const fallback = '/assets/feedback/' + name + '.svg'
  const src = failed === assets[name] ? fallback : assets[name]
  return (
    <img
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      data-testid={name === 'forbidden' ? 'access-denied-image' : undefined}
      className={compact ? styles.thumbnail : styles.art}
      src={src}
      onError={() => {
        if (src !== fallback) setFailed(src)
      }}
    />
  )
}

export function FeedbackState({
  image,
  code,
  label,
  title,
  description,
  children,
  actions,
  inline = false,
}: {
  image: Illustration
  code?: number
  label?: string
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  actions?: ReactNode
  inline?: boolean
}) {
  return (
    <section className={inline ? styles.inline : styles.page} aria-live="polite">
      <div className={styles.layout} data-state={image}>
        <FeedbackImage name={image} />
        <div className={styles.body}>
          {code && (
            <div className={styles.code}>
              <span>{code}</span> · {label}
            </div>
          )}
          <h2>{title}</h2>
          {description && <div className={styles.description}>{description}</div>}
          {children}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      </div>
    </section>
  )
}

export function CopyAction({
  value,
  label,
  iconOnly = false,
}: {
  value: string
  label: string
  iconOnly?: boolean
}) {
  const { t } = useTranslation()
  const [result, setResult] = useState<{ value: string; ok: boolean }>()
  const copied = result?.value === value && result.ok
  return (
    <>
      <Button
        type={iconOnly ? 'text' : 'default'}
        aria-label={label}
        title={label}
        icon={copied ? <CheckOutlined /> : <CopyOutlined />}
        onClick={async () => setResult({ value, ok: await copyText(value) })}
      >
        {iconOnly ? null : label}
      </Button>
      <span role="status">
        {result?.value === value && t(copied ? 'feedbackStates.copied' : 'common.copyFailed')}
      </span>
    </>
  )
}

export function ServerFailure({
  retry,
  requestId,
  back,
  loading,
  inline = false,
  title,
  description,
}: {
  retry: () => void
  requestId?: string
  back?: ReactNode
  loading?: boolean
  inline?: boolean
  title?: string
  description?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <FeedbackState
      image="server"
      inline={inline}
      code={500}
      label={t('feedbackStates.server')}
      title={title ?? t('feedbackStates.serverTitle')}
      description={
        <>
          {description ?? t('feedbackStates.serverHint')} {requestId && t('feedbackStates.helpId')}
        </>
      }
      actions={
        <>
          <Button
            type="primary"
            icon={<ReloadOutlined aria-hidden />}
            onClick={retry}
            loading={loading}
          >
            {t('errors.tryAgain')}
          </Button>
          {back}
        </>
      }
    >
      {requestId && (
        <div className={styles.meta}>
          {t('errors.requestId')} <code>{requestId}</code>
          <CopyAction value={requestId} iconOnly label={t('feedbackStates.copyId')} />
        </div>
      )}
    </FeedbackState>
  )
}
