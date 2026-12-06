import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Space, Table, Typography, type TableColumnsType } from 'antd'
import { useTranslation } from 'react-i18next'

import { CopyableOrderId, CopyableTrackingNumber, FeedbackAlert, StatusTag } from '@/shared/ui'

import {
  getAmazonCommandTrackingResult,
  type AmazonCommandTrackingResult,
  type ExtensionCommand,
  type ExtensionTrackingResult,
  type TrackingUploadIssue,
} from '../api/integrationApi'
import { shouldPollExtensionCommands } from '../hooks/extensionCommandPolling'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'

type TrackingRow = Omit<AmazonCommandTrackingResult['rows'][number], 'status' | 'carrier'> & {
  carrier?: string | null
  status:
    | AmazonCommandTrackingResult['rows'][number]['status']
    | ExtensionTrackingResult['etsyStatus']
}

export function ExtensionTrackingResults({ command }: { readonly command: ExtensionCommand }) {
  const { t } = useTranslation()
  const isEtsy =
    command.provider === 'ETSY' || Boolean(command.items?.length || command.trackingResults?.length)
  const isActive = shouldPollExtensionCommands([command])
  const amazon = useQuery({
    queryKey: ['amazon-tracking-batches', 'command', command.id, command.status],
    queryFn: ({ signal }) => getAmazonCommandTrackingResult(command.id, signal),
    enabled: !isEtsy,
    retry: false,
    refetchInterval: (query) =>
      isActive ||
      ['PENDING', 'SUBMITTED', 'WAITING_AMAZON'].includes(query.state.data?.status ?? '')
        ? 5000
        : false,
  })
  const etsyResults = command.trackingResults ?? []
  const rows: TrackingRow[] = isEtsy
    ? etsyResults.length
      ? etsyResults.map(({ etsyStatus, errorMessage, ...row }) => ({
          ...row,
          itemId: null,
          status: etsyStatus,
          issues: errorMessage
            ? [
                {
                  severity: etsyStatus === 'FAILED' ? 'ERROR' : 'WARNING',
                  code: null,
                  message: errorMessage,
                },
              ]
            : [],
        }))
      : (command.items ?? []).map((row) => ({
          ...row,
          itemId: null,
          status: isActive ? 'PENDING' : 'UNREPORTED',
          issues: [],
        }))
    : (amazon.data?.rows ?? [])
  const confirmed = isEtsy
    ? etsyResults.filter((row) => row.etsyStatus === 'VERIFIED').length
    : (amazon.data?.importedCount ?? command.result?.importedCount)
  const failed = isEtsy
    ? etsyResults.filter((row) => row.etsyStatus === 'FAILED').length
    : (amazon.data?.failedCount ?? command.result?.failedCount)
  const renderIssues = (issues: TrackingUploadIssue[]) =>
    issues.map(({ code, message, severity }, index) => (
      <Typography.Text
        key={index}
        type={severity === 'ERROR' ? 'danger' : 'warning'}
        className={styles.trackingIssue}
      >
        {code ? `${code} · ${message}` : message}
      </Typography.Text>
    ))
  const columns: TableColumnsType<TrackingRow> = [
    {
      title: t('portal.shipments.trackingPreview.orderId'),
      width: 210,
      render: (_, row) => (
        <>
          <CopyableOrderId value={row.orderId} />
          {row.itemId ? (
            <Typography.Text type="secondary" className={styles.trackingIssue}>
              {t('portal.shipments.trackingPreview.itemPrefix', { id: row.itemId })}
            </Typography.Text>
          ) : null}
        </>
      ),
    },
    {
      title: t('portal.shipments.trackingPreview.trackingNumber'),
      dataIndex: 'trackingNumber',
      width: 210,
      render: (value: string) => <CopyableTrackingNumber value={value} />,
    },
    {
      title: t('portal.shipments.trackingPreview.carrierCode'),
      dataIndex: 'carrier',
      width: 110,
      render: (value?: string) => value || '—',
    },
    {
      title: t('common.status'),
      width: 150,
      render: (_, { status }) => (
        <StatusTag
          status={
            status === 'CONFIRMED' || status === 'VERIFIED'
              ? 'operational'
              : status === 'FAILED'
                ? 'critical'
                : status === 'UNREPORTED'
                  ? 'draft'
                  : 'pending'
          }
        >
          {t(`extensionCommand.trackingStatuses.${status}`)}
        </StatusTag>
      ),
    },
    {
      title: t('extensionCommand.trackingDetail.issues'),
      render: (_, row) => (row.issues.length ? renderIssues(row.issues) : '—'),
    },
  ]
  return (
    <section className={styles.executionSummary}>
      <Typography.Title level={5} className={styles.executionSummaryTitle}>
        {t('extensionCommand.trackingDetail.title')}
      </Typography.Title>
      {!amazon.isLoading && (amazon.data || etsyResults.length || command.result) ? (
        <Space wrap size={12}>
          {amazon.data?.batchId ? (
            <Typography.Text type="secondary">
              {t('extensionCommand.trackingDetail.batchId', { id: amazon.data.batchId })}
            </Typography.Text>
          ) : null}
          {amazon.data ? (
            <Typography.Text>
              {t('extensionCommand.trackingDetail.rows', { count: amazon.data.rowCount })}
            </Typography.Text>
          ) : null}
          {confirmed != null ? (
            <Typography.Text>
              {t('extensionCommand.trackingDetail.confirmed', { count: confirmed })}
            </Typography.Text>
          ) : null}
          {failed != null ? (
            <Typography.Text type={failed ? 'danger' : undefined}>
              {t('extensionCommand.trackingDetail.failed', { count: failed })}
            </Typography.Text>
          ) : null}
        </Space>
      ) : null}
      {amazon.data?.issues.length ? (
        <Alert
          showIcon
          type={
            amazon.data.issues.some((issue) => issue.severity === 'ERROR') ? 'error' : 'warning'
          }
          title={t('extensionCommand.trackingDetail.batchIssues')}
          description={renderIssues(amazon.data.issues)}
        />
      ) : null}
      {amazon.isError ? (
        <FeedbackAlert
          type="error"
          title={t('trackingBatches.detailError')}
          action={
            <Button onClick={() => void amazon.refetch()}>{t('trackingBatches.retry')}</Button>
          }
        />
      ) : (
        <Table
          columns={columns}
          rowKey="key"
          dataSource={rows.map((row, index) => ({ ...row, key: index }))}
          loading={amazon.isLoading}
          locale={{ emptyText: t('extensionCommand.trackingDetail.empty') }}
          size="small"
          pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
          scroll={{ x: 870 }}
        />
      )}
    </section>
  )
}
