import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import {
  DownloadOutlined,
  EyeOutlined,
  SendOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { App, Button, Descriptions, Input, Modal, Select, Space, Timeline, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { FulfillmentBackLink } from '@/features/portal/fulfillment/components/FulfillmentBackLink'
import {
  AwaitingPaymentTag,
  TwinklprintPlaceButton,
} from '@/features/portal/vendor-submissions/components/TwinklprintPlaceButton'
import { VendorOrderIdentity } from '@/features/portal/vendor-submissions/components/VendorOrderIdentity'
import {
  canUseScopedPermission,
  canAccessTogether,
  useActionAccess,
} from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  DetailModal,
  CopyableSku,
  DataFreshness,
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  StatusTag,
  TableTextCell,
  SearchInput,
  useBatchSearch,
  useFeedbackToast,
  useResourceSelection,
} from '@/shared/ui'

import type {
  VendorSubmission,
  VendorSubmissionParams,
  VendorSubmissionStatus,
} from '../api/vendorSubmissionApi'
import {
  useExportVendorSubmissionsCsvMutation,
  useVendorSubmissionActionMutation,
  useVendorSubmissionDetailQuery,
  useVendorSubmissionPayloadQuery,
  useVendorSubmissionsQuery,
  useVendorSubmissionSummaryQuery,
} from '../hooks'
import styles from './VendorSubmissionWorkbenchPage.module.scss'

const STATUSES: VendorSubmissionStatus[] = [
  'READY',
  'SUBMITTING',
  'NEEDS_REVIEW',
  'FAILED',
  'SUBMITTED',
  'CANCELLED',
]

function tone(status: VendorSubmissionStatus) {
  if (status === 'SUBMITTED') return 'operational'
  if (status === 'READY') return 'ready'
  if (status === 'SUBMITTING') return 'processing'
  if (status === 'FAILED') return 'critical'
  if (status === 'NEEDS_REVIEW') return 'warning'
  if (status === 'CANCELLED') return 'cancelled'
  return 'pending'
}

function formatVendorMoney(amount: number | null | undefined, currency: string | null | undefined) {
  if (amount === null || amount === undefined) return '-'
  return `${(amount / 100).toFixed(2)} ${currency || 'USD'}`
}

export function VendorSubmissionWorkbenchPage({
  account: accountProp,
}: {
  readonly account?: CurrentAccount
}) {
  const { t } = useTranslation()
  const loadedAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? loadedAccount
  const { modal } = App.useApp()
  const toast = useFeedbackToast()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [status, setStatus] = useState<VendorSubmissionStatus>()
  const [search, setSearch] = useState('')
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }
  const batch = useBatchSearch({ search, onSearchChange })
  const { allTime, params: batchParams } = batch
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const [selectedId, setSelectedId] = useResourceSelection()
  const [reconcileRow, setReconcileRow] = useState<VendorSubmission>()
  const [vendorExternalOrderId, setVendorExternalOrderId] = useState('')
  const [payloadId, setPayloadId] = useState<string>()
  const [operationalAction, setOperationalAction] = useState<{
    kind: 'fail' | 'cancel'
    row: VendorSubmission
  }>()
  const [reason, setReason] = useState('')

  const authAccount = useCurrentAccount()
  const can = useActionAccess()
  const canWrite = useCallback(
    (row: VendorSubmission, action: string) => {
      const scope = { scopeType: 'shop', scopeId: row.shopId }
      return can(action, canUseScopedPermission(account, 'VENDOR_SUBMISSIONS:WRITE', scope), scope)
    },
    [account, can],
  )

  const summaryFilters = useMemo(
    () => ({ search: search || undefined, ...batchParams, ...(!allTime && dates) }),
    [search, batchParams, allTime, dates],
  )
  const params: VendorSubmissionParams = useMemo(
    () => ({ page, limit: pageSize, status, ...summaryFilters }),
    [page, pageSize, status, summaryFilters],
  )

  const submissions = useVendorSubmissionsQuery(params)
  const summary = useVendorSubmissionSummaryQuery(summaryFilters)
  const payload = useVendorSubmissionPayloadQuery(payloadId)
  const detail = useVendorSubmissionDetailQuery(selectedId)

  const action = useVendorSubmissionActionMutation({
    onSuccess: () => {
      toast('success', t('portal.vendorSubmissions.updated'))
    },
    onError: (error) => {
      toast(
        'error',
        error instanceof Error ? error.message : t('portal.vendorSubmissions.actionFailed'),
      )
    },
  })

  const exportCsv = useExportVendorSubmissionsCsvMutation()

  const handleRun = useCallback(
    async (kind: 'submit' | 'retry' | 'found' | 'missing', row: VendorSubmission) => {
      if (kind === 'found') {
        setReconcileRow(row)
        setVendorExternalOrderId('')
        return
      }
      modal.confirm({
        title:
          kind === 'submit'
            ? t('portal.vendorSubmissions.confirmSubmit')
            : t('portal.vendorSubmissions.confirmReconcile'),
        content: (
          <>
            <div>
              {[
                row.externalOrderId,
                row.vendorName || row.provider,
                row.sku || row.costCenterCode,
                row.shopId,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {kind === 'submit' && row.provider === 'BEEFUL' && (
              <div>{t('portal.fulfillment.handoffActions.beefulProduction')}</div>
            )}
            {kind === 'missing' && t('portal.vendorSubmissions.remoteMissingHelp')}
          </>
        ),
        okText: t('portal.vendorSubmissions.confirm'),
        onOk: () =>
          action.mutateAsync({
            kind,
            row,
            retryReason: t('portal.vendorSubmissions.reasons.payloadCorrected'),
            remoteMissingReason: t('portal.vendorSubmissions.reasons.remoteMissing'),
          }),
      })
    },
    [action, modal, t],
  )

  const handleCloseDrawer = useCallback(() => {
    setSelectedId(undefined)
  }, [setSelectedId])

  const handleClosePayloadModal = useCallback(() => {
    setPayloadId(undefined)
  }, [])

  const handleCloseOperationalModal = useCallback(() => {
    setOperationalAction(undefined)
  }, [])

  const handleConfirmOperationalAction = useCallback(async () => {
    if (!operationalAction) return
    await action.mutateAsync({
      kind: operationalAction.kind,
      row: operationalAction.row,
      externalId: reason.trim(),
    })
    setOperationalAction(undefined)
  }, [action, operationalAction, reason])

  const handleCloseReconcileModal = useCallback(() => {
    setReconcileRow(undefined)
  }, [])

  const handleConfirmReconcile = useCallback(async () => {
    if (!reconcileRow) return
    await action.mutateAsync({
      kind: 'found',
      row: reconcileRow,
      externalId: vendorExternalOrderId.trim(),
      remoteFoundReason: t('portal.vendorSubmissions.reasons.remoteFound'),
    })
    setReconcileRow(undefined)
  }, [action, reconcileRow, vendorExternalOrderId, t])

  const columns: TableColumnsType<VendorSubmission> = useMemo(
    () => [
      {
        title: t('portal.vendorSubmissions.columns.order'),
        dataIndex: 'externalOrderId',
        width: 176,
        render: (value) => <CopyableOrderId value={value} />,
      },
      {
        title: t('portal.vendorSubmissions.columns.product'),
        width: 180,
        render: (_, row) =>
          row.sku ? (
            <CopyableSku strong value={row.sku} />
          ) : (
            <TableTextCell strong value={row.costCenterCode} fallback="-" />
          ),
      },
      {
        title: t('portal.vendorSubmissions.columns.vendor'),
        width: 172,
        render: (_, row) => (
          <TableTextCell value={`${row.vendorName || '-'} / ${row.provider || '-'}`} />
        ),
      },
      {
        title: t('portal.vendorSubmissions.columns.status'),
        dataIndex: 'status',
        width: 128,
        render: (_, row) =>
          row.awaitingPaymentAmount ? (
            <AwaitingPaymentTag amount={row.awaitingPaymentAmount} />
          ) : (
            <StatusTag status={tone(row.status)}>
              {t(`portal.vendorSubmissions.statuses.${row.status}`)}
            </StatusTag>
          ),
      },
      {
        title: t('portal.vendorSubmissions.columns.attempts'),
        dataIndex: 'submitAttemptCount',
        width: 90,
      },
      {
        title: t('portal.vendorSubmissions.columns.failure'),
        dataIndex: 'failureReason',
        width: 240,
        render: (_, row) => (
          <TableTextCell
            value={row.failureReason}
            fallback="—"
            expandable={Boolean(row.failureReason && row.failureReason.length > 36)}
          />
        ),
      },
      {
        title: t('portal.vendorSubmissions.columns.action'),
        key: 'action',
        width: 260,
        render: (_, row) =>
          [
            'VENDOR_SUBMISSIONS:PLACE',
            'VENDOR_SUBMISSIONS:SUBMIT',
            'VENDOR_SUBMISSIONS:RETRY',
            'VENDOR_SUBMISSIONS:RECONCILE',
          ].some((code) => canWrite(row, code)) ? (
            <Space wrap>
              {canWrite(row, 'VENDOR_SUBMISSIONS:PLACE') && row.awaitingPaymentAmount && (
                <TwinklprintPlaceButton rows={[row]} />
              )}
              {canWrite(row, 'VENDOR_SUBMISSIONS:SUBMIT') && row.status === 'READY' ? (
                <Button
                  size="small"
                  icon={<SendOutlined aria-hidden />}
                  onClick={(event) => {
                    event.stopPropagation()
                    handleRun('submit', row)
                  }}
                >
                  {t('portal.vendorSubmissions.actions.submit')}
                </Button>
              ) : null}
              {canWrite(row, 'VENDOR_SUBMISSIONS:RETRY') && row.status === 'FAILED' ? (
                <Button
                  size="small"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleRun('retry', row)
                  }}
                >
                  {t('portal.vendorSubmissions.actions.returnReady')}
                </Button>
              ) : null}
              {canWrite(row, 'VENDOR_SUBMISSIONS:RECONCILE') && row.status === 'NEEDS_REVIEW' ? (
                <>
                  <Button
                    size="small"
                    onClick={(event) => {
                      event.stopPropagation()
                      handleRun('found', row)
                    }}
                  >
                    {t('portal.vendorSubmissions.actions.remoteFound')}
                  </Button>
                  <Button
                    size="small"
                    onClick={(event) => {
                      event.stopPropagation()
                      handleRun('missing', row)
                    }}
                  >
                    {t('portal.vendorSubmissions.actions.remoteMissing')}
                  </Button>
                </>
              ) : null}
            </Space>
          ) : null,
      },
    ],
    [canWrite, handleRun, t],
  )

  const timelineItems = useMemo(
    () =>
      (detail.data?.statusHistory ?? [])
        .slice()
        .reverse()
        .map((entry) => ({
          content: (
            <>
              <strong>{t(`portal.vendorSubmissions.statuses.${entry.status}`)}</strong>
              <br />
              {entry.reason || ''}
              {entry.at ? (
                <div style={{ marginTop: 2 }}>
                  <FormattedDateTime value={entry.at} />
                </div>
              ) : null}
            </>
          ),
        })),
    [detail.data?.statusHistory, t],
  )

  const orderSummary = useMemo(() => {
    if (summary.data && summary.data.total > 0) {
      return summary.data
    }
    const rows = submissions.data?.items ?? []
    if (rows.length === 0) return summary.data
    // The summary counts orders, but actions must target a single submission.
    const orders = new Map<string, Set<VendorSubmissionStatus>>()
    for (const row of rows) {
      const key = row.externalOrderId ? JSON.stringify([row.shopId, row.externalOrderId]) : row.id
      const statuses = orders.get(key) ?? new Set<VendorSubmissionStatus>()
      statuses.add(row.status)
      orders.set(key, statuses)
    }
    const groups = Array.from(orders.values())
    return {
      total: groups.length,
      ready: groups.filter((statuses) => statuses.has('READY')).length,
      submitted: groups.filter((statuses) => statuses.has('SUBMITTED')).length,
      failed: groups.filter((statuses) => statuses.has('FAILED')).length,
      cancelled: groups.filter((statuses) => statuses.size === 1 && statuses.has('CANCELLED'))
        .length,
    }
  }, [submissions.data?.items, summary.data])

  return (
    <section className={styles.page}>
      <WorkspaceRefresh queries={[submissions, summary]} />
      <FulfillmentBackLink />
      {submissions.error ? (
        <FeedbackAlert type="error" title={t('portal.vendorSubmissions.unavailable')} />
      ) : null}
      <div className={styles.metrics}>
        {(['total', 'ready', 'submitted', 'failed', 'cancelled'] as const).map((key) => (
          <MetricCard
            key={key}
            label={t(`portal.vendorSubmissions.metrics.${key}`)}
            value={orderSummary?.[key] ?? 0}
            loading={summary.isLoading}
          />
        ))}
      </div>
      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: submissions }}
          fillViewport
          tableLayout="fixed"
          scroll={{ x: 1_100 }}
          rowKey="id"
          columns={columns}
          dataSource={submissions.data?.items ?? []}
          loading={submissions.isLoading}
          onRow={(row) => ({
            onClick: () => {
              if (can('VENDOR_SUBMISSIONS:READ', true, { scopeType: 'shop', scopeId: row.shopId }))
                setSelectedId(row.id)
            },
          })}
          pagination={{
            current: page,
            pageSize,
            total: submissions.data?.pagination.total,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPage)
              setPageSize(nextPageSize)
            },
          }}
          toolbar={
            <FilterBar
              label={t('portal.vendorSubmissions.filters')}
              contentClassName={styles.filters}
              actions={<DataFreshness timestamp={submissions.dataUpdatedAt} />}
            >
              <SearchInput
                batch={batch}
                batchMatched={
                  submissions.isPlaceholderData ? undefined : submissions.data?.batchMatched
                }
                aria-label={t('batchSearch.placeholder')}
                placeholder={t('batchSearch.placeholder')}
                value={search}
                onSearchChange={onSearchChange}
                delay={300}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.vendorSubmissions.allStatuses')}
                options={STATUSES.map((value) => ({
                  value,
                  label: t(`portal.vendorSubmissions.statuses.${value}`),
                }))}
                value={status}
                onChange={(value) => {
                  setStatus(value)
                  setPage(1)
                }}
              />
              <DateRangePicker
                timeZone={timeZone}
                value={allTime ? {} : dates}
                onChange={(value) => {
                  batch.selectDate()
                  setDates(value)
                  setPage(1)
                }}
              />
              {canAccessTogether(
                authAccount,
                ['VENDOR_SUBMISSIONS:LIST', 'VENDOR_SUBMISSIONS:EXPORT'],
                true,
              ) ? (
                <Button
                  icon={<DownloadOutlined />}
                  loading={exportCsv.isPending}
                  onClick={() => exportCsv.mutate(params)}
                >
                  {t('portal.vendorSubmissions.exportCsv')}
                </Button>
              ) : null}
            </FilterBar>
          }
        />
      </div>
      <DetailModal
        destroyOnClose
        width="min(1360px, 92vw)"
        drawerWidth="min(860px, 65vw)"
        open={Boolean(selectedId)}
        title={t('portal.vendorSubmissions.detail')}
        onClose={handleCloseDrawer}
        loading={detail.isLoading}
        footer={
          detail.data ? (
            <Space>
              <Button
                disabled={
                  !can('VENDOR_SUBMISSIONS:PREVIEW_PAYLOAD', true, {
                    scopeType: 'shop',
                    scopeId: detail.data.shopId,
                  })
                }
                icon={<EyeOutlined />}
                onClick={() => setPayloadId(detail.data!.id)}
              >
                {t('portal.vendorSubmissions.actions.previewPayload')}
              </Button>
              {detail.data.awaitingPaymentAmount &&
                canWrite(detail.data, 'VENDOR_SUBMISSIONS:PLACE') && (
                  <TwinklprintPlaceButton rows={[detail.data]} />
                )}
              {canWrite(detail.data, 'VENDOR_SUBMISSIONS:MARK_FAILED') &&
              ['READY', 'SUBMITTED'].includes(detail.data.status) ? (
                <Button
                  danger
                  icon={<WarningOutlined />}
                  onClick={() => {
                    setReason('')
                    setOperationalAction({ kind: 'fail', row: detail.data! })
                  }}
                >
                  {t('portal.vendorSubmissions.actions.markFailed')}
                </Button>
              ) : null}
              {canWrite(detail.data, 'VENDOR_SUBMISSIONS:CANCEL') &&
              ['DRAFT', 'READY', 'FAILED'].includes(detail.data.status) ? (
                <Button
                  icon={<StopOutlined />}
                  onClick={() => {
                    setReason('')
                    setOperationalAction({ kind: 'cancel', row: detail.data! })
                  }}
                >
                  {t('portal.vendorSubmissions.actions.cancel')}
                </Button>
              ) : null}
            </Space>
          ) : null
        }
      >
        {detail.isError ? (
          <FeedbackAlert type="error" title={t('notifications.resourceUnavailable')} />
        ) : null}
        {detail.data ? (
          <div className={styles.detail}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                marginBottom: 20,
                padding: '12px 16px',
                background: 'var(--ant-color-fill-quaternary)',
                borderRadius: 8,
              }}
            >
              <StatusTag status={tone(detail.data.status)}>
                {t(`portal.vendorSubmissions.statuses.${detail.data.status}`)}
              </StatusTag>
              {detail.data.awaitingPaymentAmount && (
                <AwaitingPaymentTag amount={detail.data.awaitingPaymentAmount} />
              )}
              <CopyableOrderId strong value={detail.data.externalOrderId} />
            </div>

            {detail.data.awaitingPaymentAmount ? (
              <FeedbackAlert type="warning" title={t('portal.vendorSubmissions.awaitingPayment')} />
            ) : detail.data.provider === 'TWINKLPRINT' &&
              detail.data.status === 'SUBMITTED' &&
              detail.data.submittedResponse?.placed === false &&
              detail.data.vendorCost?.totalAmount == null ? (
              <FeedbackAlert
                type="warning"
                title={t('portal.vendorSubmissions.twinklprintConfirmation')}
              />
            ) : null}

            <Descriptions
              column={2}
              bordered
              size="small"
              style={{ marginBottom: 20 }}
              items={[
                {
                  key: 'order',
                  label: t('portal.vendorSubmissions.externalOrderId'),
                  children: <CopyableOrderId value={detail.data.externalOrderId} />,
                },
                {
                  key: 'vendorOrder',
                  label: t(
                    detail.data.provider === 'MERCHIZE'
                      ? 'portal.vendorSubmissions.vendorOrderCode'
                      : 'portal.vendorSubmissions.vendorOrderId',
                  ),
                  children:
                    detail.data.provider === 'MERCHIZE' ? (
                      <CopyableOrderId
                        value={detail.data.vendorOrderCode}
                        fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                      />
                    ) : (
                      <VendorOrderIdentity order={detail.data} />
                    ),
                },
                ...(detail.data.provider === 'MERCHIZE'
                  ? [
                      {
                        key: 'vendorReference',
                        label: t('portal.vendorSubmissions.vendorOrderReference'),
                        children: (
                          <CopyableOrderId
                            value={detail.data.vendorOrderReference}
                            fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                          />
                        ),
                      },
                      {
                        key: 'vendorTechnicalId',
                        label: t('portal.vendorSubmissions.vendorTechnicalId'),
                        children: (
                          <CopyableOrderId
                            value={detail.data.vendorExternalOrderId}
                            fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                          />
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'provider',
                  label: t('portal.vendorSubmissions.vendorProvider'),
                  children: `${detail.data.vendorName || '-'} / ${detail.data.provider || '-'}`,
                },
                {
                  key: 'attempts',
                  label: t('portal.vendorSubmissions.submitAttempts'),
                  children: detail.data.submitAttemptCount,
                },
                ...(detail.data.vendorCost
                  ? [
                      {
                        key: 'vendorBaseCost',
                        label: 'Vendor base cost',
                        children: formatVendorMoney(
                          detail.data.vendorCost.vendorBaseCostAmount,
                          detail.data.vendorCost.currency,
                        ),
                      },
                      {
                        key: 'systemBaseCost',
                        label: 'System base cost (+$1)',
                        children: formatVendorMoney(
                          detail.data.vendorCost.baseCostAmount,
                          detail.data.vendorCost.currency,
                        ),
                      },
                      {
                        key: 'vendorShipping',
                        label: 'Vendor shipping',
                        children: formatVendorMoney(
                          detail.data.vendorCost.shippingAmount,
                          detail.data.vendorCost.currency,
                        ),
                      },
                      {
                        key: 'vendorTotal',
                        label: 'Vendor total',
                        children: formatVendorMoney(
                          detail.data.vendorCost.totalAmount,
                          detail.data.vendorCost.currency,
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'failure',
                  label: t('portal.vendorSubmissions.columns.failure'),
                  span: 2,
                  children: (
                    <span className={styles.failure}>{detail.data.failureReason || '-'}</span>
                  ),
                },
              ]}
            />

            <Typography.Text strong style={{ display: 'block', marginBottom: 12, fontSize: 13 }}>
              Status History
            </Typography.Text>
            <Timeline items={timelineItems} />
          </div>
        ) : null}
      </DetailModal>
      <Modal
        open={Boolean(payloadId)}
        width={760}
        footer={null}
        title={t('portal.vendorSubmissions.payloadPreview')}
        onCancel={handleClosePayloadModal}
      >
        {payload.isError ? (
          <FeedbackAlert type="error" title={t('portal.vendorSubmissions.payloadUnavailable')} />
        ) : (
          <pre className={styles.payload}>{JSON.stringify(payload.data ?? {}, null, 2)}</pre>
        )}
      </Modal>
      <Modal
        open={Boolean(operationalAction)}
        title={t(`portal.vendorSubmissions.actions.${operationalAction?.kind || 'cancel'}`)}
        okButtonProps={{
          danger: true,
          disabled: operationalAction?.kind === 'fail' && !reason.trim(),
        }}
        confirmLoading={action.isPending}
        onCancel={handleCloseOperationalModal}
        onOk={handleConfirmOperationalAction}
      >
        <Input.TextArea
          rows={4}
          value={reason}
          placeholder={t('portal.vendorSubmissions.reason')}
          onChange={(event) => setReason(event.target.value)}
        />
      </Modal>
      <Modal
        title={t('portal.vendorSubmissions.remoteOrderTitle')}
        open={Boolean(reconcileRow)}
        okText={t('portal.vendorSubmissions.markSubmitted')}
        okButtonProps={{ disabled: !vendorExternalOrderId.trim() }}
        confirmLoading={action.isPending}
        onCancel={handleCloseReconcileModal}
        onOk={handleConfirmReconcile}
      >
        <Input
          aria-label={t('portal.vendorSubmissions.vendorOrderId')}
          placeholder={t('portal.vendorSubmissions.vendorOrderId')}
          value={vendorExternalOrderId}
          onChange={(event) => setVendorExternalOrderId(event.target.value)}
        />
      </Modal>
    </section>
  )
}

export default VendorSubmissionWorkbenchPage
