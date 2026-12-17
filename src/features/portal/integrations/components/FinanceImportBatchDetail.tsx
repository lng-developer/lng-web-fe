import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Input, Progress, Select, Space, Table, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ImportBatch } from '@/features/portal/finance/api/financeApi'
import { formatImportedAmount } from '@/features/portal/finance/components/financeFormatters'
import { SettlementActivityModal } from '@/features/portal/finance/components/SettlementActivityModal'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import {
  CopyableOrderId,
  DateRangePicker,
  DetailDrawer,
  FilterBar,
  FormattedDateTime,
  humanizeCode,
  StatusTag,
  TableTextCell,
} from '@/shared/ui'

import { canWriteFinanceForShop } from '../auth/integrationAccess'
import { useFinanceImportPolling } from '../hooks/useFinanceImportPolling'
import {
  type FinanceImportSourceType,
  useImportedFinanceData,
  useReprocessFinanceImportMutation,
} from '../hooks/useFinanceImports'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'

type FeeSummary = {
  totalAmount?: unknown
  items?: Array<{ type?: unknown; amount?: unknown }>
}

function financeImportStatusTone(status: string) {
  if (status === 'COMPLETED') return 'operational'
  if (status === 'FAILED') return 'critical'
  if (status === 'PARTIAL_FAILED') return 'warning'
  if (status === 'CANCELLED') return 'cancelled'
  return 'pending'
}

export function FinanceImportStatus({ status }: { readonly status: string }) {
  const { t } = useTranslation()
  return (
    <StatusTag status={financeImportStatusTone(status)}>
      {t(`portal.integrations.financeImports.details.statuses.${status}`, {
        defaultValue: humanizeCode(status),
      })}
    </StatusTag>
  )
}

type FinanceImportBatchDetailProps = {
  readonly account: CurrentAccount
  readonly batchId?: string
  readonly initialBatch?: ImportBatch
  readonly candidates?: ImportBatch[]
  readonly expectedShopId?: string
  readonly commandError?: string | null
  readonly noBatchContent?: ReactNode
  readonly loading?: boolean
  readonly sourceType: FinanceImportSourceType
  readonly title: string
  readonly onClose: () => void
}

export function FinanceImportBatchDetail({
  account,
  batchId,
  initialBatch,
  candidates,
  expectedShopId,
  commandError,
  noBatchContent,
  loading,
  sourceType,
  title,
  onClose,
}: FinanceImportBatchDetailProps) {
  const { t } = useTranslation()
  const [selectedCandidate, setSelectedCandidate] = useState<string>()
  const candidate =
    candidates?.length === 1
      ? candidates[0]
      : candidates?.find((batch) => batch.id === selectedCandidate)
  const can = useActionAccess()
  const shopId = expectedShopId ?? initialBatch?.shopId ?? candidate?.shopId
  const canRead = can(
    'FINANCE_IMPORTS:READ',
    true,
    shopId ? { scopeType: 'shop', scopeId: shopId } : undefined,
  )
  const batchQuery = useFinanceImportPolling(
    canRead ? (batchId ?? candidate?.id) : undefined,
    canRead ? (initialBatch ?? candidate) : undefined,
  )
  const batch = canRead ? batchQuery.data : undefined
  const matchesCommand =
    !expectedShopId || (batch?.shopId === expectedShopId && batch.sourceType === sourceType)
  const chooseReportLabel = t('portal.integrations.financeImports.details.chooseReport')
  const compact = Boolean(noBatchContent && !batchId && !candidates?.length)

  return (
    <DetailDrawer
      open
      title={(matchesCommand && batch?.originalFilename) || title}
      width={compact ? 'min(640px, 94vw)' : 'min(1450px, 94vw)'}
      drawerWidth={compact ? 'min(640px, 94vw)' : undefined}
      onClose={onClose}
      loading={loading || batchQuery.isLoading}
      styles={{ body: { overscrollBehavior: 'contain' } }}
    >
      {commandError && !compact ? <Alert type="error" showIcon title={commandError} /> : null}
      {candidates?.length ? (
        <Space orientation="vertical" size={8} className={styles.financeBatchCandidates}>
          <Typography.Text type="secondary">
            {t('portal.integrations.financeImports.details.relatedReports')}
          </Typography.Text>
          {candidates.length > 1 ? (
            <Select
              className={styles.financeBatchSelect}
              popupMatchSelectWidth={false}
              aria-label={chooseReportLabel}
              placeholder={chooseReportLabel}
              value={selectedCandidate}
              onChange={setSelectedCandidate}
              options={candidates.map((report) => ({
                value: report.id,
                label: (
                  <Space size={8}>
                    {report.originalFilename}
                    <FormattedDateTime value={report.createdAt} />
                  </Space>
                ),
              }))}
            />
          ) : null}
        </Space>
      ) : null}
      {batchQuery.isError || (batch && !matchesCommand) ? (
        <Alert
          type="error"
          showIcon
          title={t('portal.integrations.financeImports.details.loadFailed')}
        />
      ) : null}
      {batch && matchesCommand ? (
        <FinanceImportBatchContents
          key={batch.id}
          account={account}
          currentBatch={batch}
          sourceType={sourceType}
          onClose={onClose}
        />
      ) : null}
      {compact && !loading ? noBatchContent : null}
    </DetailDrawer>
  )
}

function FinanceImportBatchContents({
  account,
  currentBatch,
  sourceType,
  onClose,
}: {
  readonly account: CurrentAccount
  readonly currentBatch: ImportBatch
  readonly sourceType: FinanceImportSourceType
  readonly onClose: () => void
}) {
  const { t } = useTranslation()
  const label = useCallback(
    (key: string) => t(`portal.integrations.financeImports.details.${key}`),
    [t],
  )
  const [detailPage, setDetailPage] = useZonedPage()
  const [detailPageSize, setDetailPageSize] = useState(DEFAULT_PAGE_SIZE)
  const { dates: detailDates, setDates: setDetailDates, timeZone } = useZonedDateRange()
  const [transactionType, setTransactionType] = useState('')
  const [transactionStatus, setTransactionStatus] = useState('')
  const [externalOrderId, setExternalOrderId] = useState('')
  const [linkStatus, setLinkStatus] = useState<string>()
  const [settlementId, setSettlementId] = useState('')
  const [activeSettlement, setActiveSettlement] = useState<{ id: string; number: string | null }>()

  const can = useActionAccess()
  const scope = { scopeType: 'shop', scopeId: currentBatch.shopId }
  const importedData = useImportedFinanceData(
    sourceType,
    currentBatch.id,
    {
      page: detailPage,
      limit: detailPageSize,
      ...detailDates,
      timeZone,
      ...(sourceType === 'TRANSACTIONS'
        ? {
            transactionType: transactionType || undefined,
            transactionStatus: transactionStatus || undefined,
            externalOrderId: externalOrderId || undefined,
            linkStatus,
          }
        : sourceType === 'SETTLEMENTS'
          ? { settlementId: settlementId || undefined }
          : {}),
    },
    can('FINANCE_IMPORTS:READ_' + sourceType, true, scope),
  )
  const reprocess = useReprocessFinanceImportMutation(onClose)

  const resetDetailPage = () => setDetailPage(1)
  const detailColumns = useMemo(() => {
    const canInspectSettlement = can('SETTLEMENTS:READ', true, {
      scopeType: 'shop',
      scopeId: currentBatch.shopId,
    })
    const date = (field: string) =>
      function renderDate(value: unknown, row: Record<string, unknown>) {
        return <FormattedDateTime value={String(row[field] ?? value ?? '')} />
      }
    if (sourceType === 'TRANSACTIONS') {
      return [
        { title: label('posted'), dataIndex: 'postedAt', width: 150, render: date('postedDate') },
        { title: label('type'), dataIndex: 'transactionType', width: 130 },
        { title: label('status'), dataIndex: 'transactionStatus', width: 120 },
        {
          title: label('orderId'),
          dataIndex: 'externalOrderId',
          width: 180,
          render: (id: string | null) => <CopyableOrderId value={id} fallback="—" />,
        },
        {
          title: label('netAmount'),
          width: 130,
          align: 'right' as const,
          render: (_: unknown, row: Record<string, unknown>) =>
            formatImportedAmount(row.amount, String(row.currency || 'USD')),
        },
        {
          title: label('fees'),
          width: 130,
          align: 'right' as const,
          render: (_: unknown, row: Record<string, unknown>) =>
            formatImportedAmount(
              (row.feeSummary as FeeSummary | undefined)?.totalAmount,
              String(row.currency || 'USD'),
            ),
        },
      ]
    }
    if (sourceType === 'SETTLEMENTS') {
      return [
        {
          title: label('depositDate'),
          dataIndex: 'depositAt',
          width: 150,
          render: date('depositDate'),
        },
        {
          title: label('settlementId'),
          dataIndex: 'settlementId',
          width: 260,
          render: (number: string | null, row: Record<string, unknown>) => {
            const id = typeof row.id === 'string' ? row.id : undefined
            return (
              <Space size={4}>
                <TableTextCell value={number} fallback="—" maxWidth={120} />
                <Button
                  type="link"
                  size="small"
                  aria-haspopup="dialog"
                  disabled={!id || !canInspectSettlement}
                  onClick={() => id && setActiveSettlement({ id, number })}
                >
                  {label('viewSettlement')}
                </Button>
              </Space>
            )
          },
        },
        {
          title: label('periodStart'),
          dataIndex: 'periodStartAt',
          width: 150,
          render: date('periodStartDate'),
        },
        {
          title: label('periodEnd'),
          dataIndex: 'periodEndAt',
          width: 150,
          render: date('periodEndDate'),
        },
        {
          title: label('payoutAmount'),
          width: 130,
          align: 'right' as const,
          render: (_: unknown, row: Record<string, unknown>) =>
            formatImportedAmount(
              row.totalAmount ?? row.netSettlementAmount,
              String(row.currency || 'USD'),
            ),
        },
      ]
    }
    return [
      {
        title: label('date'),
        dataIndex: 'reportDate',
        width: 150,
        render: (value: string | null) => <FormattedDateTime value={value?.slice(0, 10)} />,
      },
      {
        title: label('campaign'),
        dataIndex: 'campaignName',
        width: 220,
        render: (name: string | null) => <TableTextCell value={name} maxWidth={200} />,
      },
      {
        title: label('spend'),
        width: 130,
        align: 'right' as const,
        render: (_: unknown, row: Record<string, unknown>) =>
          formatImportedAmount(row.spendAmount, String(row.currency || 'USD')),
      },
    ]
  }, [can, currentBatch.shopId, label, sourceType])

  return (
    <div className={styles.financeBatchContent}>
      <div className={styles.financeBatchSummary}>
        <Space wrap size={[12, 4]}>
          <FinanceImportStatus status={currentBatch.status} />
          <Typography.Text type="secondary">
            {t('portal.integrations.financeImports.details.rows', {
              processed: currentBatch.processedRows,
              valid: currentBatch.validRows,
              errors: currentBatch.errorCount,
            })}
          </Typography.Text>
          {can(
            'FINANCE_IMPORTS:REPROCESS',
            canWriteFinanceForShop(account, currentBatch.shopId ?? null),
            scope,
          ) &&
          (['FAILED', 'PARTIAL_FAILED'].includes(currentBatch.status) ||
            currentBatch.recalculationStatus === 'PARTIAL_FAILED') ? (
            <Button
              size="small"
              loading={reprocess.isPending}
              onClick={() => reprocess.mutate(currentBatch.id)}
            >
              {label('reprocess')}
            </Button>
          ) : null}
        </Space>
        {sourceType === 'TRANSACTIONS' ? (
          <Typography.Text type="secondary">
            {currentBatch.recalculationTotal > 0
              ? t('portal.integrations.financeImports.details.recalculation', {
                  status: t(
                    'portal.integrations.financeImports.details.statuses.' +
                      currentBatch.recalculationStatus,
                    { defaultValue: humanizeCode(currentBatch.recalculationStatus) },
                  ),
                  done: currentBatch.recalculationCompleted,
                  total: currentBatch.recalculationTotal,
                  failed: currentBatch.recalculationFailed,
                })
              : label('noRecalculation')}
          </Typography.Text>
        ) : null}
        {currentBatch.recalculationTotal > 0 ? (
          <Progress
            percent={Math.round(
              ((currentBatch.recalculationCompleted + currentBatch.recalculationFailed) /
                currentBatch.recalculationTotal) *
                100,
            )}
            status={currentBatch.recalculationFailed > 0 ? 'exception' : undefined}
          />
        ) : null}
      </div>

      {sourceType === 'TRANSACTIONS' ? (
        <FilterBar label={label('transactionFilters')}>
          <DateRangePicker
            timeZone={timeZone}
            aria-label={label('postedDateRange')}
            value={detailDates}
            onChange={(nextDates) => {
              setDetailDates(nextDates)
              resetDetailPage()
            }}
          />
          <Input
            className={styles.financeBatchFilter}
            aria-label={label('transactionType')}
            placeholder={label('transactionType')}
            value={transactionType}
            onChange={(event) => {
              setTransactionType(event.target.value)
              resetDetailPage()
            }}
          />
          <Input
            className={styles.financeBatchFilter}
            aria-label={label('transactionStatus')}
            placeholder={label('transactionStatus')}
            value={transactionStatus}
            onChange={(event) => {
              setTransactionStatus(event.target.value)
              resetDetailPage()
            }}
          />
          <Input
            className={styles.financeBatchFilter}
            aria-label={label('orderId')}
            placeholder={label('orderId')}
            value={externalOrderId}
            onChange={(event) => {
              setExternalOrderId(event.target.value)
              resetDetailPage()
            }}
          />
          <Select
            allowClear
            aria-label={label('linkStatus')}
            className={styles.financeBatchFilter}
            options={[
              { label: label('linked'), value: 'LINKED' },
              { label: label('unlinked'), value: 'UNLINKED' },
            ]}
            placeholder={label('linkStatus')}
            value={linkStatus}
            onChange={(nextLinkStatus) => {
              setLinkStatus(nextLinkStatus)
              resetDetailPage()
            }}
          />
        </FilterBar>
      ) : null}
      {sourceType === 'SETTLEMENTS' ? (
        <FilterBar label={label('settlementFilters')}>
          <DateRangePicker
            timeZone={timeZone}
            aria-label={label('depositDateRange')}
            value={detailDates}
            onChange={(nextDates) => {
              setDetailDates(nextDates)
              resetDetailPage()
            }}
          />
          <Input
            className={styles.financeBatchFilter}
            aria-label={label('settlementId')}
            placeholder={label('settlementId')}
            value={settlementId}
            onChange={(event) => {
              setSettlementId(event.target.value)
              resetDetailPage()
            }}
          />
        </FilterBar>
      ) : null}
      {importedData.isError ? <Alert type="error" showIcon title={label('loadFailed')} /> : null}
      <Table
        rowKey="id"
        size="small"
        loading={importedData.isLoading}
        dataSource={importedData.data?.items ?? []}
        columns={detailColumns}
        expandable={
          sourceType === 'TRANSACTIONS'
            ? {
                expandedRowRender: (row: Record<string, unknown>) => {
                  const fees = (row.feeSummary as FeeSummary | undefined)?.items ?? []
                  return fees.length ? (
                    <Space size="middle" wrap>
                      {fees.map((fee) => (
                        <Typography.Text key={String(fee.type)}>
                          {String(fee.type || label('fees')).replaceAll('_', ' ')}:{' '}
                          {formatImportedAmount(fee.amount, String(row.currency || 'USD'))}
                        </Typography.Text>
                      ))}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">{label('noFees')}</Typography.Text>
                  )
                },
              }
            : undefined
        }
        pagination={{
          current: detailPage,
          pageSize: detailPageSize,
          total: importedData.data?.pagination.total,
          hideOnSinglePage: true,
          onChange: (page, limit) => {
            setDetailPage(page)
            setDetailPageSize(limit)
          },
        }}
        scroll={{ x: 800 }}
      />
      {activeSettlement ? (
        <SettlementActivityModal
          key={activeSettlement.id}
          account={account}
          recordId={activeSettlement.id}
          settlementNumber={activeSettlement.number}
          importBatches={[currentBatch]}
          onClose={() => setActiveSettlement(undefined)}
        />
      ) : null}
    </div>
  )
}
