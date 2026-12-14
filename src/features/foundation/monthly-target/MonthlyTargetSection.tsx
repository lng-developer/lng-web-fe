import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EditOutlined } from '@ant-design/icons'
import { Button, Form, Input, Spin, Tooltip } from 'antd'

import { useGlobalPermissions } from '@/shared/auth/useAuthStore'
import { FeedbackAlert, PopupModal } from '@/shared/ui'

import styles from '../FoundationPage.module.scss'
import { MonthlyTargetGauge } from '../OperationsDashboardCharts'
import {
  dashboardCurrencyFormatter,
  formatChartNumber,
  formatSalesChannel,
} from '../operationsDashboardFormatters'
import { MONTHLY_TARGET_CURRENCY, useMonthlyRevenueTarget } from './useMonthlyRevenueTarget'

type TargetForm = { amount: string }
type TargetEditor = { month: string; title: string }
const TARGET_AMOUNT_INPUT = /^\d*(?:[.,]\d{0,2})?$/

function parseAmountCents(amount: string) {
  const [dollars, cents = ''] = amount.split(/[.,]/)
  return Number(dollars + cents.padEnd(2, '0'))
}

export function MonthlyTargetSection({ salesChannelCode }: { salesChannelCode?: string }) {
  const { t, i18n } = useTranslation()
  const permissions = useGlobalPermissions()
  const canRead = permissions.includes('REPORTS:READ')
  const target = useMonthlyRevenueTarget(canRead, salesChannelCode)
  const [editor, setEditor] = useState<TargetEditor | null>(null)
  const [form] = Form.useForm<TargetForm>()

  if (!canRead || target.isForbidden) return null

  const title = t('foundation.portalDashboard.monthlyTarget')
  const channelLabel = salesChannelCode
    ? formatSalesChannel(salesChannelCode)
    : t('foundation.portalDashboard.monthlyTargetAllChannels')
  const editLabel =
    target.targetAmount == null
      ? t('foundation.portalDashboard.setMonthlyTarget')
      : t('foundation.portalDashboard.editMonthlyTarget')
  const currency = dashboardCurrencyFormatter(MONTHLY_TARGET_CURRENCY, i18n.language)
  const formatAmount = (cents: number | null) =>
    cents == null ? '—' : currency.format(cents / 100)
  const monthFormat = new Intl.DateTimeFormat(i18n.language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const formatMonth = (month: string) => monthFormat.format(new Date(`${month}-01T00:00:00Z`))

  const openEditor = () => {
    target.save.reset()
    const cents = target.targetAmount == null ? '' : String(target.targetAmount).padStart(3, '0')
    form.setFieldValue('amount', cents ? `${cents.slice(0, -2)}.${cents.slice(-2)}` : '')
    setEditor({ month: target.month, title: editLabel })
  }

  const saveTarget = ({ amount }: TargetForm) => {
    if (!editor || !target.canEditTarget || target.save.isPending) return
    target.save.mutate(
      { month: editor.month, targetAmount: parseAmountCents(amount) },
      { onSuccess: () => setEditor(null) },
    )
  }

  return (
    <section className={styles.monthlyTargetSection} aria-labelledby="dashboard-monthly-target">
      <header className={styles.dashboardSidebarSectionHeader}>
        <h2 id="dashboard-monthly-target">{title}</h2>
        {target.canEditTarget ? (
          <Tooltip title={editLabel}>
            <Button
              size="small"
              aria-label={editLabel}
              icon={<EditOutlined aria-hidden />}
              onClick={openEditor}
            />
          </Tooltip>
        ) : null}
      </header>
      <Spin spinning={target.isLoading}>
        <MonthlyTargetGauge
          percent={target.percent}
          targetAmount={formatAmount(target.targetAmount)}
          revenueAmount={formatAmount(target.revenueAmount)}
          todayAmount={formatAmount(target.todayAmount)}
          targetLabel={t(
            salesChannelCode
              ? 'foundation.portalDashboard.sharedTarget'
              : 'foundation.portalDashboard.target',
          )}
          revenueLabel={t('foundation.portalDashboard.monthlyRevenueAfterFees')}
          todayLabel={t('foundation.portalDashboard.today')}
          trendText={t('foundation.portalDashboard.monthlyTargetScope', {
            month: formatMonth(target.month),
            channel: channelLabel,
          })}
        />
      </Spin>
      {target.hasLoadError && (
        <FeedbackAlert
          type="error"
          title={t('foundation.portalDashboard.monthlyTargetLoadError')}
        />
      )}
      {target.missingSnapshotCount > 0 && (
        <FeedbackAlert
          type="warning"
          title={t('foundation.portalDashboard.monthlyTargetCoverage', {
            count: target.missingSnapshotCount,
            quantity: formatChartNumber(target.missingSnapshotCount, i18n.language),
          })}
        />
      )}
      <PopupModal
        title={editor?.title ?? editLabel}
        open={editor !== null && target.canEditTarget}
        onCancel={() => setEditor(null)}
        onOk={() => form.submit()}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        confirmLoading={target.save.isPending}
        closable={!target.save.isPending}
        mask={{ closable: !target.save.isPending }}
        keyboard={!target.save.isPending}
        cancelButtonProps={{ disabled: target.save.isPending }}
      >
        <Form form={form} layout="vertical" onFinish={saveTarget}>
          <Form.Item
            name="amount"
            label={t('foundation.portalDashboard.monthlyTargetAmount')}
            extra={editor ? formatMonth(editor.month) : undefined}
            normalize={(value, previousValue) =>
              TARGET_AMOUNT_INPUT.test(value) ? value : previousValue
            }
            rules={[
              {
                required: true,
                async validator(_, value: string | undefined) {
                  const cents = parseAmountCents(value ?? '')
                  if (!Number.isSafeInteger(cents) || cents <= 0) {
                    throw new Error(t('foundation.portalDashboard.monthlyTargetInvalid'))
                  }
                },
              },
            ]}
          >
            <Input inputMode="decimal" />
          </Form.Item>
        </Form>
        {target.save.isError && (
          <FeedbackAlert
            type="error"
            title={t('foundation.portalDashboard.monthlyTargetSaveError')}
          />
        )}
      </PopupModal>
    </section>
  )
}
