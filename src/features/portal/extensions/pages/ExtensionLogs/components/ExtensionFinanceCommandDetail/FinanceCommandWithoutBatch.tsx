import { FinanceImportStatus } from '@/features/portal/integrations/components/FinanceImportBatchDetail'
import { FeedbackAlert, FormattedDateTime } from '@/shared/ui'
import { Space, Typography } from 'antd'
import { useExtensionFinanceCommandDetail } from './useExtensionFinanceCommandDetail'
import styles from './ExtensionFinanceCommandDetail.module.scss'

type FinanceCommandSummary = ReturnType<typeof useExtensionFinanceCommandDetail>[0]['summary']

export function FinanceCommandWithoutBatch({
  summary,
}: {
  readonly summary: FinanceCommandSummary
}) {
  const { status, result, errorMessage, dates, dateFormat, emptyTitle, lookupFailed, labels } =
    summary

  return (
    <div className={styles.summary}>
      <Space wrap size={12}>
        <FinanceImportStatus status={status} />
        {result ? (
          <>
            <Typography.Text type="secondary">
              {labels.imported}: {result.importedCount}
            </Typography.Text>
            <Typography.Text type="secondary">
              {labels.failed}: {result.failedCount}
            </Typography.Text>
          </>
        ) : null}
      </Space>
      {errorMessage ? (
        <FeedbackAlert type="error" title={labels.errorReason} description={errorMessage} />
      ) : null}
      <dl className={styles.dates}>
        {dates.map(({ key, label, value }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              <FormattedDateTime value={value} format={dateFormat} showRelative={false} />
            </dd>
          </div>
        ))}
      </dl>
      {lookupFailed ? (
        <FeedbackAlert type="error" title={labels.lookupFailed} />
      ) : (
        <Typography.Text type="secondary">{emptyTitle}</Typography.Text>
      )}
    </div>
  )
}
