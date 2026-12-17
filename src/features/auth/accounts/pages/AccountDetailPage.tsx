import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { LockOutlined, ReloadOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { Button, DatePicker, Descriptions, Form, Input, InputNumber, Space, Typography } from 'antd'
import dayjs from 'dayjs'

import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { hasAnyPermission, useActionAccess } from '@/shared/auth/permissions'
import {
  EmployeeAvatar,
  FeedbackAlert,
  FormattedDateTime,
  LoadingState,
  PageHeader,
  SectionCard,
  StatusTag,
} from '@/shared/ui'

import {
  useAccountDetailQuery,
  useUpdateAccountEmailMutation,
  useUpdateAccountOperatingCostMutation,
} from '../hooks'
import styles from './AccountDetailPage.module.scss'

export function AccountDetailPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { accountId = '' } = useParams()
  const [emailForm] = Form.useForm<{ email: string }>()
  const [costForm] = Form.useForm<{ amount: number; startedAt: dayjs.Dayjs | null }>()
  const can = useActionAccess()
  const legacy = hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })
  const canRead = can(
    'ACCOUNTS:READ',
    hasAnyPermission(['AUTH:READ', 'AUTH:WRITE'], { globalOnly: true }),
  )
  const canWrite = can('ACCOUNTS:CHANGE_EMAIL', legacy)
  const readCost = can('ACCOUNTS:READ_OPERATING_COST', true)
  const canCost = can('ACCOUNTS:UPDATE_OPERATING_COST', legacy)
  const { data, error, isLoading, refetch } = useAccountDetailQuery(accountId)
  const emailMutation = useUpdateAccountEmailMutation(accountId)
  const operatingCostMutation = useUpdateAccountOperatingCostMutation(accountId)

  useEffect(() => {
    if (data?.account.email) emailForm.setFieldValue('email', data.account.email)
  }, [data?.account.email, emailForm])
  useEffect(() => {
    if (readCost && data?.account)
      costForm.setFieldsValue({
        amount: (data.account.operatingCostAmount || 0) / 100,
        startedAt: data.account.operatingCostStartedAt
          ? dayjs(data.account.operatingCostStartedAt)
          : null,
      })
  }, [data?.account, costForm, readCost])

  if (!canRead) return <AccessDeniedResult />
  if (isLoading) return <LoadingState variant="page" />

  if (error || !data) {
    return (
      <FeedbackAlert
        type="error"
        title={t('auth.accountDetail.unavailable')}
        action={
          <Button type="link" icon={<ReloadOutlined aria-hidden />} onClick={() => void refetch()}>
            {t('auth.accessExplorer.retry')}
          </Button>
        }
      />
    )
  }

  const { account } = data

  return (
    <section className={styles.page}>
      <PageHeader
        actions={
          <Space className={styles.headerActions} wrap>
            {can('ACCESS_ASSIGNMENTS:READ', true) && (
              <Button
                icon={<SafetyCertificateOutlined aria-hidden />}
                type="primary"
                onClick={() => navigate(`/auth/accounts/${account.id}/access`)}
              >
                {t('auth.accessExplorer.manageAccess')}
              </Button>
            )}
            {['RESET_PASSWORD', 'REVOKE_SESSIONS', 'CHANGE_STATUS', 'ARCHIVE'].some((action) =>
              can('ACCOUNTS:' + action, true),
            ) && (
              <Button
                icon={<LockOutlined aria-hidden />}
                onClick={() => navigate(`/auth/accounts/${account.id}/security`)}
              >
                {t('auth.accountDetail.security')}
              </Button>
            )}
          </Space>
        }
      />

      {/* Profile Hero */}
      <div className={styles.profileHero}>
        <EmployeeAvatar size={56} name={account.email} />
        <div className={styles.profileInfo}>
          <Typography.Text className={styles.profileEmail}>{account.email}</Typography.Text>
          <div className={styles.profileMeta}>
            <StatusTag status={account.status === 'active' ? 'operational' : 'draft'}>
              {account.status ?? t('auth.accessExplorer.unknown')}
            </StatusTag>
          </div>
        </div>
      </div>

      <SectionCard title={t('auth.accountDetail.profile')}>
        <Descriptions
          column={{ xs: 1, sm: 2 }}
          items={[
            { key: 'email', label: t('auth.accountDetail.email'), children: account.email },
            {
              key: 'status',
              label: t('auth.accessExplorer.status'),
              children: account.status ?? t('auth.accessExplorer.unknown'),
            },
          ]}
        />
        <Form
          form={emailForm}
          layout="vertical"
          onFinish={({ email }) => emailMutation.mutate(email)}
          style={{ marginTop: 16 }}
        >
          <Form.Item
            label={t('auth.accountDetail.email')}
            name="email"
            rules={[{ required: true, type: 'email' }]}
          >
            <Input disabled={!canWrite} />
          </Form.Item>
          {canWrite ? (
            <div className={styles.formActions}>
              <Button htmlType="submit" type="primary" loading={emailMutation.isPending}>
                {t('auth.accountDetail.saveEmail')}
              </Button>
            </div>
          ) : null}
        </Form>
      </SectionCard>

      {(readCost || canCost) && (
        <SectionCard title={t('auth.accountDetail.operatingCost', 'Operating cost')}>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
            {t(
              'auth.accountDetail.operatingCostDescription',
              'Daily cost is charged from the start date through the account deactivation date.',
            )}
          </Typography.Paragraph>
          <Form
            form={costForm}
            layout="vertical"
            onFinish={(values) => operatingCostMutation.mutate(values)}
          >
            <div className={styles.costFields}>
              <Form.Item
                label={t('auth.accountDetail.dailyCost', 'Daily cost (USD)')}
                name="amount"
                rules={[{ required: true }]}
              >
                <InputNumber
                  min={0}
                  precision={2}
                  prefix="$"
                  disabled={!canCost}
                  style={{ width: '100%' }}
                />
              </Form.Item>
              <Form.Item label={t('auth.accountDetail.startDate', 'Start date')} name="startedAt">
                <DatePicker disabled={!canCost} style={{ width: '100%' }} />
              </Form.Item>
            </div>
            <Descriptions
              column={1}
              style={{ marginBottom: 12 }}
              items={[
                {
                  key: 'end',
                  label: t('auth.accountDetail.endDate', 'End date'),
                  children: account.deactivatedAt ? (
                    <FormattedDateTime value={account.deactivatedAt} />
                  ) : (
                    t('auth.accountDetail.activeAccount', 'Active account')
                  ),
                },
              ]}
            />
            {canCost ? (
              <div className={styles.formActions}>
                <Button htmlType="submit" type="primary" loading={operatingCostMutation.isPending}>
                  {t('auth.accountDetail.saveOperatingCost', 'Save operating cost')}
                </Button>
              </div>
            ) : null}
          </Form>
        </SectionCard>
      )}
    </section>
  )
}
