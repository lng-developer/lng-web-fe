import { useState } from 'react'
import { EditOutlined } from '@ant-design/icons'
import { Button, Form, Input, Spin, Tooltip } from 'antd'
import { useTranslation } from 'react-i18next'

import { useGlobalPermissions } from '@/shared/auth/useAuthStore'
import { DEFAULT_REPORT_TIMEZONE, type ReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { FeedbackAlert, PopupModal } from '@/shared/ui'

import styles from '../FoundationPage.module.scss'
import { MonthlyTargetGauge } from '../OperationsDashboardCharts'
import {
  MONTHLY_TARGET_CURRENCY,
  useMonthlyRevenueTarget,
  type TargetFinance,
} from './useMonthlyRevenueTarget'

type TargetForm = { amount: string }
type TargetEditor = { month: string; title: string }
const TARGET_AMOUNT_INPUT = /^\d*(?:[.,]\d{0,2})?$/

function parseAmountCents(amount: string) {
  const [dollars, cents = ''] = amount.split(/[.,]/)
  return Number(dollars + cents.padEnd(2, '0'))
}

export function MonthlyTargetCard({
  finance,
  dateFrom,
  dateTo,
  dateRangeLabel,
  timeZone = DEFAULT_REPORT_TIMEZONE,
}: {
  finance: TargetFinance
  dateFrom?: string
  dateTo?: string
  dateRangeLabel?: string
  timeZone?: ReportTimeZone
}) {
  const { t, i18n } = useTranslation()
  const permissions = useGlobalPermissions()
  const canRead = permissions.includes('REPORTS:READ')
  const target = useMonthlyRevenueTarget(canRead, finance, dateFrom, dateTo, timeZone)
  const [editor, setEditor] = useState<TargetEditor | null>(null)
  const [form] = Form.useForm<TargetForm>()

  if (!canRead || target.isForbidden) return null

  const title = t('foundation.portalDashboard.monthlyTarget')
  const editLabel =
    target.targetAmount == null
      ? t('foundation.portalDashboard.setMonthlyTarget')
      : t('foundation.portalDashboard.editMonthlyTarget')
  const currency = new Intl.NumberFormat(i18n.language, {
    style: 'currency',
    currency: MONTHLY_TARGET_CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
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
    setEditor({
      month: target.month,
      title:
        target.targetAmount == null
          ? t('foundation.portalDashboard.setMonthlyTarget')
          : t('foundation.portalDashboard.monthlyTargetModalTitle'),
    })
  }

  const saveTarget = ({ amount }: TargetForm) => {
    if (!editor || !target.canEditTarget || target.save.isPending) return
    target.save.mutate(
      { month: editor.month, targetAmount: parseAmountCents(amount) },
      { onSuccess: () => setEditor(null) },
    )
  }

  const lastMonthBadge =
    target.lastMonthDeltaPercent != null
      ? t('foundation.portalDashboard.monthlyTargetLastMonth', {
          change: `${target.lastMonthDeltaPercent > 0 ? '+' : ''}${target.lastMonthDeltaPercent}%`,
        })
      : undefined
  const lastMonthTone: 'up' | 'down' | 'neutral' | undefined =
    target.lastMonthDeltaPercent == null
      ? undefined
      : target.lastMonthDeltaPercent > 0
        ? 'up'
        : target.lastMonthDeltaPercent < 0
          ? 'down'
          : 'neutral'

  const todayFormatted = formatAmount(target.todayAmount)
  const todaySummary =
    target.todayAmount != null
      ? (() => {
          const [before, after = ''] = t('foundation.portalDashboard.monthlyTargetTodaySummary', {
            today: '__TODAY__',
          }).split('__TODAY__')
          return (
            <>
              {before}
              <strong className={styles.targetTrendAmount}>{todayFormatted}</strong>
              {after}
            </>
          )
        })()
      : t('foundation.portalDashboard.monthlyTargetScope', {
          month: formatMonth(target.month),
        })

  return (
    <section aria-label={title} className={styles.asidePanelSection}>
      <div className={styles.asidePanelHeader}>
        <h2 className={styles.asidePanelTitle}>{title}</h2>
        {target.canEditTarget ? (
          <Tooltip title={editLabel}>
            <Button
              size="small"
              type="text"
              icon={<EditOutlined aria-hidden="true" />}
              aria-label={editLabel}
              onClick={openEditor}
            />
          </Tooltip>
        ) : null}
      </div>
      <p className={styles.monthlyTargetSubtitle}>
        {t('foundation.portalDashboard.monthlyTargetScope', {
          month: dateRangeLabel ?? formatMonth(target.month),
        })}
      </p>
      <Spin spinning={target.isLoading}>
        <MonthlyTargetGauge
          percent={target.percent}
          targetAmount={formatAmount(target.targetAmount)}
          revenueAmount={formatAmount(target.revenueAmount)}
          trendBadge={lastMonthBadge}
          trendTone={lastMonthTone}
          trendText={todaySummary}
          targetLabel={t('foundation.portalDashboard.target')}
          revenueLabel={t('foundation.portalDashboard.revenue')}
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
