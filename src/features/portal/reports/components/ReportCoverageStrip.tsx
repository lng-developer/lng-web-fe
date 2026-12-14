import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Typography } from 'antd'

import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { FormattedDateTime, MetricCard, SectionCard } from '@/shared/ui'

import type { FinanceCoverage } from '../api/reportApi'
import styles from '../pages/ReportWorkspacePage.module.scss'

export function ReportCoverageStrip({
  rows,
  dateBasis = 'ORDERED_AT',
  error,
}: {
  readonly rows?: FinanceCoverage[]
  readonly dateBasis?: 'ORDERED_AT' | 'CALCULATED_AT'
  readonly error?: ReactNode
}) {
  const { t } = useTranslation()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const metrics = (rows || []).flatMap((row) => {
    const currency = row.currency || '—'
    return [
      ['missingSnapshot', row.missingSnapshotCount || 0, 'danger'],
      ['actual', row.actualCount, 'success'],
      ['estimated', row.estimatedCount, 'warning'],
      ['incomplete', row.incompleteCostCount, 'danger'],
      ['missingDate', row.missingDateCount, 'blocked'],
      ['migrationPending', row.migrationPendingCount || 0, 'warning'],
      ['allocatedFees', row.allocatedFeeCount || 0, 'warning'],
    ].map(([label, value, variant]) => ({
      key: `${currency}-${label}`,
      label: `${t(`reports.coverage.${label}`)} · ${currency}`,
      value: Number(value),
      variant: variant as 'success' | 'warning' | 'danger' | 'blocked',
    }))
  })

  return (
    <SectionCard
      title={t('reports.coverage.title')}
      extra={
        <Typography.Text type="secondary">
          {t(`reports.coverage.basis.${dateBasis}`)}
        </Typography.Text>
      }
    >
      {error ?? (
        <>
          {(rows || []).map((row) => (
            <Typography.Paragraph key={row.currency} type="secondary">
              {row.currency} · <FormattedDateTime value={row.latestCalculatedAt} /> · {timeZone}
            </Typography.Paragraph>
          ))}
          <div className={styles.metrics}>
            {metrics.map((metric) => (
              <MetricCard
                key={metric.key}
                label={metric.label}
                value={metric.value}
                variant={metric.variant}
              />
            ))}
          </div>
        </>
      )}
    </SectionCard>
  )
}
