import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InfoCircleOutlined } from '@ant-design/icons'
import { Button, Modal } from 'antd'
import { useInRouterContext, Link } from 'react-router-dom'

import { CopyAction, FeedbackState } from '@/shared/ui/FeedbackState'
import styles from '@/shared/ui/FeedbackState.module.scss'
import { useCurrentAccount } from './useAuthStore'
import { hasAnyPermission } from './permissions'

export interface AccessDeniedResultProps {
  title?: string
  subTitle?: string
  backPath?: string
  showTag?: boolean
}

export function AccessDeniedResult({
  title,
  subTitle,
  backPath,
  showTag = true,
}: AccessDeniedResultProps = {}) {
  const { t } = useTranslation()
  const account = useCurrentAccount()
  const inRouter = useInRouterContext()
  const [open, setOpen] = useState(false)
  const orders =
    !backPath &&
    window.location.pathname !== '/portal/orders' &&
    hasAnyPermission(['ORDERS:READ', 'ORDERS:WRITE'])
  const path = backPath ?? (orders ? '/portal/orders' : '/portal/dashboard')
  const message = t('feedbackStates.message', {
    account: account?.email ?? '—',
    path: window.location.pathname,
  })
  const home = t(orders ? 'feedbackStates.backOrders' : 'forbidden.backHome')
  return (
    <FeedbackState
      image="forbidden"
      code={showTag ? 403 : undefined}
      label={t('forbidden.code')}
      title={title || t('forbidden.title')}
      description={subTitle || t('forbidden.subtitle')}
      actions={
        <>
          <Button type="primary" icon={<InfoCircleOutlined />} onClick={() => setOpen(true)}>
            {t('feedbackStates.access')}
          </Button>
          {inRouter ? (
            <Link to={path} data-testid="access-denied-dashboard-btn">
              {home}
            </Link>
          ) : (
            <Button href={path}>{home}</Button>
          )}
        </>
      }
    >
      {account?.email && (
        <div className={styles.meta}>
          {t('feedbackStates.signedIn')} <strong>{account.email}</strong>
        </div>
      )}
      <Modal
        open={open}
        title={t('feedbackStates.access')}
        onCancel={() => setOpen(false)}
        footer={<CopyAction label={t('feedbackStates.copyMessage')} value={message} />}
      >
        {t('feedbackStates.sendHint')}
        <div className={styles.message}>{message}</div>
      </Modal>
    </FeedbackState>
  )
}
