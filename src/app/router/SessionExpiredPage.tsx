import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { LoginOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { returningToOrders } from '@/shared/auth/sessionResume'
import { FeedbackState } from '@/shared/ui/FeedbackState'

export function SessionExpiredPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <main>
      <FeedbackState
        image="expired"
        code={401}
        label={t('feedbackStates.expired')}
        title={t('feedbackStates.sessionTitle')}
        description={t(
          returningToOrders() ? 'feedbackStates.orderSession' : 'feedbackStates.sessionHint',
        )}
        actions={
          <Button
            type="primary"
            icon={<LoginOutlined />}
            onClick={() => navigate('/login', { replace: true })}
          >
            {t('feedbackStates.login')}
          </Button>
        }
      />
    </main>
  )
}
