import { useState, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import {
  App,
  Button,
  Dropdown,
  Collapse,
  Input,
  Segmented,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { CopyOutlined, CheckOutlined, FileTextOutlined, SearchOutlined } from '@ant-design/icons'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { ShippingSlaCell } from '@/features/portal/components/ShippingSlaCell'
import {
  CopyableOrderId,
  CopyableTrackingNumber,
  DataFreshness,
  FeedbackAlert,
  FilterBar,
  PopupModal,
  useDebouncedValue,
  useFeedbackToast,
} from '@/shared/ui'

import { TrackingBatchHistory } from './TrackingBatchHistory'
import { updateMarketplaceConfirmation } from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import {
  createAmazonTrackingSubmission,
  createExtensionCommand,
  listExtensionManagementAgents,
  previewAmazonTrackingSubmission,
  type AmazonTrackingPreviewRow,
  type ExtensionManagementAgent,
} from '@/features/portal/integrations/api/integrationApi'
import styles from './TrackingUploadPreviewModal.module.scss'

const rowStatuses = [
  'statusReady',
  'statusMissingData',
  'statusSubmitted',
  'statusFailed',
  'statusConfirmed',
] as const

function canSelectRowForUpload(row: AmazonTrackingPreviewRow) {
  return (
    row.isReady &&
    row.marketplaceConfirmationStatus !== 'CONFIRMED' &&
    row.marketplaceConfirmationStatus !== 'SUBMITTED'
  )
}

export function TrackingUploadPreviewModal({
  shopId,
  agentId,
  onlineAgents,
  canSubmit = true,
  canEditStatus = false,
  mode = 'AMAZON',
  onClose,
}: {
  readonly shopId: string
  readonly agentId?: string
  readonly onlineAgents?: readonly ExtensionManagementAgent[]
  readonly canSubmit?: boolean
  readonly canEditStatus?: boolean
  readonly mode?: 'AMAZON' | 'ETSY'
  readonly onClose: () => void
}) {
  const { t } = useTranslation()
  const feedback = useFeedbackToast()
  const { modal } = App.useApp()
  const queryClient = useQueryClient()
  const [editSelection, setEditSelection] = useState(false)
  const [selectedRows, setSelectedRows] = useState<AmazonTrackingPreviewRow[]>([])
  const [selectingAll, setSelectingAll] = useState(false)
  const selectionRequest = useRef(0)
  const [selectedAgentIdOverride, setSelectedAgentIdOverride] = useState<string>()
  const [filterMode, setFilterMode] = useState<'PENDING' | 'CONFIRMED' | 'ALL'>('PENDING')
  const [slaSort, setSlaSort] = useState<'shipByDate' | '-shipByDate'>('shipByDate')
  const [search, setSearch] = useState('')
  const [rowStatus, setRowStatus] = useState<(typeof rowStatuses)[number]>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [view, setView] = useState('orders')
  const [hasCopiedTsv, setHasCopiedTsv] = useState(false)
  const isEtsy = mode === 'ETSY'
  const previewSort = !isEtsy && filterMode === 'PENDING' ? slaSort : undefined
  const debouncedSearch = useDebouncedValue(search, 300)

  const previewQuery = useQuery({
    queryKey: [
      'amazon-tracking-preview',
      shopId,
      page,
      pageSize,
      debouncedSearch,
      filterMode,
      rowStatus,
      previewSort,
    ],
    queryFn: () =>
      previewAmazonTrackingSubmission({
        shopId,
        allowBacklogTrackingFallback: true,
        page,
        limit: pageSize,
        search: debouncedSearch,
        filter: filterMode,
        rowStatus,
        sort: previewSort,
      }),
    enabled: Boolean(shopId),
    staleTime: 20_000,
    refetchOnMount: 'always',
    retry: false,
  })

  const agentsQuery = useQuery({
    queryKey: ['extension-management-agents'],
    queryFn: listExtensionManagementAgents,
    enabled: onlineAgents === undefined,
    staleTime: 30_000,
  })

  const availableAgents = useMemo(() => {
    return (onlineAgents ?? agentsQuery.data?.items ?? []).filter(
      (agent) =>
        agent.shopId === shopId &&
        agent.status === 'ONLINE' &&
        (agent.provider || 'AMAZON') === mode,
    )
  }, [agentsQuery.data?.items, mode, onlineAgents, shopId])

  const effectiveAgentId = useMemo(() => {
    const preferredAgentId = selectedAgentIdOverride ?? agentId
    if (
      preferredAgentId &&
      (!onlineAgents || availableAgents.some((a) => a.id === preferredAgentId))
    ) {
      return preferredAgentId
    }
    return availableAgents[0]?.id
  }, [selectedAgentIdOverride, agentId, availableAgents, onlineAgents])

  const allItems = useMemo(() => previewQuery.data?.items ?? [], [previewQuery.data?.items])
  const confirmedCount = previewQuery.data?.counts?.confirmed ?? 0
  const totalCount = previewQuery.data?.counts?.all ?? 0
  const pendingCount = previewQuery.data?.counts?.pending ?? 0
  const pageRows = allItems

  const selectedRowKeys = selectedRows.map((row) => row.key)

  const selectedShipmentIds = useMemo(() => {
    return selectedRows.flatMap((r) => r.shipmentIds)
  }, [selectedRows])
  const selectedPreviewQuery = useQuery({
    queryKey: ['amazon-tracking-selected-preview', shopId, selectedShipmentIds],
    queryFn: () =>
      previewAmazonTrackingSubmission({
        shopId,
        shipmentIds: selectedShipmentIds,
        allowBacklogTrackingFallback: true,
      }),
    enabled:
      !editSelection &&
      !isEtsy &&
      selectedShipmentIds.length > 0 &&
      selectedShipmentIds.length <= 200,
    retry: false,
  })
  const selectedPreview = selectedShipmentIds.length ? selectedPreviewQuery.data : undefined

  const readyOrderCount = new Set(selectedRows.map((row) => row.externalOrderId)).size
  const readyItemCount = selectedShipmentIds.length

  const clearSelection = () => {
    selectionRequest.current += 1
    setSelectingAll(false)
    setSelectedRows([])
  }
  const closePreview = () => {
    selectionRequest.current += 1
    onClose()
  }

  const selectAllReady = async () => {
    const request = ++selectionRequest.current
    setSelectingAll(true)
    const rows: AmazonTrackingPreviewRow[] = []
    const limit = 100
    let total = 0
    let itemCount = 0
    try {
      for (let nextPage = 1; nextPage === 1 || (nextPage - 1) * limit < total; nextPage += 1) {
        const result = await previewAmazonTrackingSubmission({
          shopId,
          allowBacklogTrackingFallback: true,
          page: nextPage,
          limit,
          search: debouncedSearch,
          filter: 'PENDING',
          rowStatus,
        })
        if (selectionRequest.current !== request) return
        total = result.total ?? result.items.length
        for (const row of result.items.filter(canSelectRowForUpload)) {
          rows.push(row)
          itemCount += row.shipmentIds.length
        }
        if (itemCount > 200) {
          feedback.warning(t('portal.shipments.trackingPreview.selectionLimit'))
          return
        }
      }
      setSelectedRows(rows)
      if (!rows.length) feedback.info(t('portal.shipments.trackingPreview.noReadySelection'))
    } catch (error) {
      if (selectionRequest.current === request) {
        feedback.apiError(error, t('portal.shipments.trackingPreview.previewUnavailable'))
      }
    } finally {
      if (selectionRequest.current === request) setSelectingAll(false)
    }
  }

  const submitMutation = useMutation({
    mutationFn: async (shipmentIds: string[]) => {
      if (!effectiveAgentId) {
        throw new Error(
          t('portal.shipments.trackingPreview.agentRequired', {
            defaultValue: 'Extension agent is required',
          }),
        )
      }
      if (isEtsy) {
        await createExtensionCommand({
          type: 'UPLOAD_TRACKING',
          shopId,
          agentId: effectiveAgentId,
          items: selectedRows.map((row) => ({
            orderId: row.externalOrderId,
            trackingNumber: row.trackingNumber,
            carrier: row.carrierCode || row.carrier,
          })),
        })
      } else {
        await createAmazonTrackingSubmission({
          shopId,
          agentId: effectiveAgentId,
          shipmentIds,
          allowBacklogTrackingFallback: true,
        })
      }
    },
    onSuccess: () => {
      feedback.success(
        t(
          isEtsy
            ? 'portal.shipments.trackingPreview.etsySubmitSuccess'
            : 'portal.shipments.trackingPreview.submitSuccess',
          { defaultValue: 'Tracking command queued for Etsy Extension.' },
        ),
      )
      queryClient.invalidateQueries({ queryKey: shipmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['amazon-tracking-preview'] })
      queryClient.invalidateQueries({ queryKey: ['amazon-tracking-batches'] })
      queryClient.invalidateQueries({ queryKey: ['extension-commands'] })
      onClose()
    },
    onError: (error: Error) => {
      feedback.error(
        error.message ||
          t(
            isEtsy
              ? 'portal.shipments.trackingPreview.etsySubmitError'
              : 'portal.shipments.trackingPreview.submitError',
            {
              defaultValue: isEtsy
                ? 'Failed to create Etsy tracking command'
                : 'Failed to submit tracking to Amazon',
            },
          ),
      )
    },
  })

  const copyTsv = async () => {
    if (!selectedPreview?.tsv) return
    try {
      await navigator.clipboard.writeText(selectedPreview.tsv)
    } catch {
      feedback.error(t('portal.shipments.trackingPreview.copyUnavailable'))
      return
    }
    setHasCopiedTsv(true)
    feedback.success(
      t('portal.shipments.trackingPreview.copySuccess', {
        defaultValue: 'Amazon TSV feed content copied to clipboard',
      }),
    )
    setTimeout(() => setHasCopiedTsv(false), 2000)
  }

  const refreshPreview = () => {
    clearSelection()
    void previewQuery.refetch()
  }

  const statusMutation = useMutation({
    mutationFn: async ({
      rows,
      status,
    }: {
      rows: AmazonTrackingPreviewRow[]
      status: AmazonTrackingPreviewRow['marketplaceConfirmationStatus']
    }) => {
      for (const row of rows)
        for (const id of row.shipmentIds) {
          await updateMarketplaceConfirmation(id, {
            status,
            expectedStatus: row.marketplaceConfirmationStatus,
          })
        }
    },
    onSuccess: () => feedback.success(t('portal.shipments.trackingPreview.manualStatusSaved')),
    onError: (error) =>
      feedback.apiError(error, t('portal.shipments.trackingPreview.manualStatusError')),
    onSettled: () => {
      clearSelection()
      void queryClient.invalidateQueries({ queryKey: ['amazon-tracking-preview'] })
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all })
    },
  })
  const manualStatuses = ['PENDING', 'SUBMITTED', 'CONFIRMED', 'FAILED'] as const
  const statusLabels = {
    PENDING: 'statusReady',
    SUBMITTED: 'statusSubmitted',
    CONFIRMED: 'statusConfirmed',
    FAILED: 'statusFailed',
  } as const
  const changeStatus = (
    row: AmazonTrackingPreviewRow,
    status: AmazonTrackingPreviewRow['marketplaceConfirmationStatus'],
  ) => {
    modal.confirm({
      title: t('portal.shipments.trackingPreview.manualStatusTitle'),
      content: t('portal.shipments.trackingPreview.manualStatusConfirm', {
        count: row.shipmentIds.length,
        status: t(`portal.shipments.trackingPreview.${statusLabels[status]}`),
      }),
      onOk: () => statusMutation.mutateAsync({ rows: [row], status }).catch(() => undefined),
    })
  }

  const columns: TableColumnsType<AmazonTrackingPreviewRow> = [
    {
      title: (
        <div>
          <div>{t('portal.shipments.trackingPreview.orderId', { defaultValue: 'Order ID' })}</div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            order-id
          </Typography.Text>
        </div>
      ),
      dataIndex: 'externalOrderId',
      width: 220,
      render: (value: string, record: AmazonTrackingPreviewRow) => (
        <Space vertical size={2}>
          <Space wrap size={[6, 2]} align="center">
            <CopyableOrderId value={value} />
            {record.itemCount > 1 ? (
              <Tag color="blue">
                {t('portal.shipments.trackingPreview.itemCount', {
                  count: record.itemCount,
                  defaultValue: `${record.itemCount} items`,
                })}
              </Tag>
            ) : null}
          </Space>
          {record.externalItemId ? (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {t('portal.shipments.trackingPreview.itemPrefix', {
                id: record.externalItemId,
                defaultValue: `Item: ${record.externalItemId}`,
              })}{' '}
              {record.quantity ? `(x${record.quantity})` : ''}
            </Typography.Text>
          ) : null}
        </Space>
      ),
    },
    ...(previewSort
      ? [
          {
            title: t('common.shippingSla.title'),
            dataIndex: 'shipByDate',
            width: 140,
            sorter: true,
            sortDirections: ['ascend', 'descend', 'ascend'],
            sortOrder: previewSort === 'shipByDate' ? 'ascend' : 'descend',
            render: (value: string | null | undefined) => <ShippingSlaCell value={value} active />,
          } satisfies TableColumnsType<AmazonTrackingPreviewRow>[number],
        ]
      : []),
    {
      title: (
        <div>
          <div>{t('portal.shipments.trackingPreview.shipDate', { defaultValue: 'Ship Date' })}</div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            ship-date
          </Typography.Text>
        </div>
      ),
      dataIndex: 'shipDate',
      width: 110,
      render: (value: string, row: AmazonTrackingPreviewRow) => (
        <Space orientation="vertical" size={0}>
          <Typography.Text strong style={{ fontFamily: 'monospace' }}>
            {value || '-'}
          </Typography.Text>
          {row.shipDateEstimated && (
            <Tooltip title={t('portal.shipments.trackingPreview.estimatedDateHint')}>
              <Tag color="gold">{t('portal.shipments.trackingPreview.estimatedDate')}</Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: (
        <div>
          <div>
            {t('portal.shipments.trackingPreview.carrierCode', { defaultValue: 'Carrier Code' })}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            carrier-code
          </Typography.Text>
        </div>
      ),
      dataIndex: 'carrierCode',
      width: 105,
      render: (value: string) => (
        <Tag
          color={
            value === 'USPS'
              ? 'blue'
              : value === 'UPS'
                ? 'gold'
                : value === 'FedEx'
                  ? 'purple'
                  : 'default'
          }
        >
          {value || '-'}
        </Tag>
      ),
    },
    {
      title: (
        <div>
          <div>
            {t('portal.shipments.trackingPreview.carrierName', { defaultValue: 'Carrier Name' })}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            carrier-name
          </Typography.Text>
        </div>
      ),
      dataIndex: 'carrierName',
      width: 110,
      render: (value: string) => value || <Typography.Text type="secondary">-</Typography.Text>,
    },
    {
      title: (
        <div>
          <div>
            {t('portal.shipments.trackingPreview.shipMethod', { defaultValue: 'Shipping Method' })}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            ship-method
          </Typography.Text>
        </div>
      ),
      dataIndex: 'shipMethod',
      width: 175,
      render: (value: string) => <Typography.Text>{value || '-'}</Typography.Text>,
    },
    {
      title: (
        <div>
          <div>
            {t('portal.shipments.trackingPreview.trackingNumber', {
              defaultValue: 'Tracking Number',
            })}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            tracking-number
          </Typography.Text>
        </div>
      ),
      dataIndex: 'trackingNumber',
      width: 220,
      render: (value: string) => <CopyableTrackingNumber value={value} />,
    },
    {
      title: t('portal.shipments.trackingPreview.status', { defaultValue: 'Status' }),
      width: 145,
      render: (_: unknown, record: AmazonTrackingPreviewRow) => {
        if (record.marketplaceConfirmationStatus === 'CONFIRMED') {
          return (
            <Tag color="success">
              {t('portal.shipments.trackingPreview.statusConfirmed', {
                defaultValue: '✓ Confirmed',
              })}
            </Tag>
          )
        }
        if (record.marketplaceConfirmationStatus === 'SUBMITTED') {
          return (
            <Tag color="processing">
              {t('portal.shipments.trackingPreview.statusSubmitted', {
                defaultValue: '⏳ Submitting to Amazon',
              })}
            </Tag>
          )
        }
        if (record.marketplaceConfirmationStatus === 'FAILED') {
          return (
            <Tag color="error">
              {t('portal.shipments.trackingPreview.statusFailed', {
                defaultValue: 'Submission Failed',
              })}
            </Tag>
          )
        }
        if (record.isReady) {
          return (
            <Tag color="cyan">
              {t('portal.shipments.trackingPreview.statusReady', {
                defaultValue: 'Ready to Submit',
              })}
            </Tag>
          )
        }
        const missingLabel = t('portal.shipments.trackingPreview.statusMissingData', {
          defaultValue: 'Missing Data',
        })
        return (
          <Tooltip
            title={
              record.issues
                .map((issue) =>
                  t(`portal.shipments.trackingPreview.issues.${issue}`, { defaultValue: issue }),
                )
                .join(' · ') || missingLabel
            }
          >
            <Tag color="warning">{missingLabel}</Tag>
          </Tooltip>
        )
      },
    },
    ...(!isEtsy && canEditStatus
      ? [
          {
            title: t('portal.shipments.trackingPreview.manualStatusAction'),
            key: 'manualStatus',
            width: 130,
            render: (_: unknown, row: AmazonTrackingPreviewRow) => (
              <Dropdown
                menu={{
                  items: manualStatuses
                    .filter((status) => status !== row.marketplaceConfirmationStatus)
                    .map((status) => ({
                      key: status,
                      label: t(`portal.shipments.trackingPreview.${statusLabels[status]}`),
                      onClick: () => changeStatus(row, status),
                    })),
                }}
                trigger={['click']}
              >
                <Button size="small" disabled={!row.shipmentIds.length || statusMutation.isPending}>
                  {t('portal.shipments.trackingPreview.manualStatusAction')}
                </Button>
              </Dropdown>
            ),
          },
        ]
      : []),
  ]

  return (
    <PopupModal
      centered
      styles={{
        wrapper: { padding: 24 },
        container: { display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 48px)' },
        header: { flexShrink: 0 },
        body: { minWidth: 0, minHeight: 0, maxHeight: 'none', overflowY: 'auto' },
        footer: { flexShrink: 0 },
      }}
      footer={
        <Space wrap>
          <Button onClick={closePreview}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
          {!isEtsy && view === 'orders' && !editSelection ? (
            <Button
              href={
                selectedPreview?.rowCount && !selectedPreviewQuery.isFetching && !selectingAll
                  ? `data:text/tab-separated-values;charset=utf-8,${encodeURIComponent(selectedPreview.tsv)}`
                  : undefined
              }
              download="amazon-shipping-confirmation.txt"
              disabled={
                !selectedPreview?.rowCount ||
                selectingAll ||
                selectedPreviewQuery.isFetching ||
                selectedShipmentIds.length > 200
              }
            >
              {t('portal.shipments.trackingPreview.exportAmazonTsv')}
            </Button>
          ) : null}
          {canSubmit && effectiveAgentId && view === 'orders' && !editSelection ? (
            <Button
              type="primary"
              loading={submitMutation.isPending}
              disabled={
                readyOrderCount === 0 ||
                selectingAll ||
                readyItemCount > 200 ||
                previewQuery.isError ||
                previewQuery.isFetching ||
                selectedPreviewQuery.isError ||
                search !== debouncedSearch
              }
              onClick={() => submitMutation.mutate(selectedShipmentIds)}
            >
              {isEtsy
                ? t('portal.shipments.trackingPreview.submitToEtsy', {
                    count: readyOrderCount,
                    defaultValue: `Create Etsy command for ${readyOrderCount} order(s)`,
                  })
                : readyItemCount > readyOrderCount
                  ? t('portal.shipments.trackingPreview.submitToAmazonWithItems', {
                      orderCount: readyOrderCount,
                      itemCount: readyItemCount,
                      defaultValue: `Submit ${readyOrderCount} orders (${readyItemCount} items) to Amazon`,
                    })
                  : t('portal.shipments.trackingPreview.submitToAmazon', {
                      count: readyOrderCount,
                      defaultValue: `Submit ${readyOrderCount} to Amazon`,
                    })}
            </Button>
          ) : null}
        </Space>
      }
      open
      title={t(
        isEtsy
          ? 'portal.shipments.trackingPreview.etsyTitle'
          : 'portal.shipments.trackingPreview.title',
        {
          defaultValue: isEtsy ? 'Etsy Tracking Upload Preview' : 'Amazon Tracking Upload Preview',
        },
      )}
      width="min(1250px, 94vw)"
      onCancel={closePreview}
    >
      {!isEtsy ? (
        <Tabs
          activeKey={view}
          onChange={setView}
          items={[
            { key: 'orders', label: t('trackingBatches.currentOrders') },
            { key: 'batches', label: t('trackingBatches.title') },
          ]}
        />
      ) : null}
      {view === 'batches' && !isEtsy ? (
        <TrackingBatchHistory key={shopId} shopId={shopId} canEditStatus={canEditStatus} />
      ) : (
        <div className={styles.content}>
          {availableAgents.length > 1 ? (
            <Space wrap>
              <Typography.Text strong>
                {t('portal.shipments.trackingPreview.workerExtension', {
                  defaultValue: 'Worker Extension:',
                })}
              </Typography.Text>
              <Select
                aria-label={t('portal.shipments.trackingPreview.workerExtension')}
                value={effectiveAgentId}
                onChange={setSelectedAgentIdOverride}
                style={{ minWidth: 260 }}
                options={availableAgents.map((a) => ({
                  value: a.id,
                  label: `${a.label || a.clientId} (${t(`common.connectionStatus.${a.status}`)})`,
                }))}
              />
            </Space>
          ) : null}

          {!effectiveAgentId && !agentsQuery.isLoading ? (
            <FeedbackAlert
              type="warning"
              title={t('portal.shipments.trackingPreview.noAgentWarning', {
                defaultValue: 'No connected Extension Worker',
              })}
              description={t('portal.shipments.trackingPreview.noAgentDesc', {
                defaultValue:
                  'No Worker Extension is currently connected for this store (or it is offline). You can only preview the list; an online Worker Extension is required to submit tracking to the marketplace.',
              })}
            />
          ) : null}

          <div className={styles.statusBar}>
            <Segmented
              value={filterMode}
              onChange={(val) => {
                setFilterMode(val as 'PENDING' | 'CONFIRMED' | 'ALL')
                clearSelection()
                setRowStatus(undefined)
                setPage(1)
              }}
              options={[
                {
                  label: t('portal.shipments.trackingPreview.filterPending', {
                    count: pendingCount,
                    defaultValue: `Unconfirmed (${pendingCount})`,
                  }),
                  value: 'PENDING',
                },
                {
                  label: t('portal.shipments.trackingPreview.filterConfirmed', {
                    count: confirmedCount,
                    defaultValue: `Confirmed (${confirmedCount})`,
                  }),
                  value: 'CONFIRMED',
                },
                {
                  label: t('portal.shipments.trackingPreview.filterAll', {
                    count: totalCount,
                    defaultValue: `All (${totalCount})`,
                  }),
                  value: 'ALL',
                },
              ]}
            />
            <Typography.Text type="secondary">
              {isEtsy
                ? t('portal.shipments.trackingPreview.selectedOrdersForEtsy', {
                    count: readyOrderCount,
                    defaultValue: `${readyOrderCount} order(s) selected for Etsy`,
                  })
                : readyItemCount > readyOrderCount
                  ? t('portal.shipments.trackingPreview.selectedOrdersWithItems', {
                      orderCount: readyOrderCount,
                      itemCount: readyItemCount,
                      defaultValue: `${readyOrderCount} orders (${readyItemCount} items) selected to submit to Amazon`,
                    })
                  : t('portal.shipments.trackingPreview.selectedOrders', {
                      count: readyOrderCount,
                      defaultValue: `${readyOrderCount} order(s) selected to submit to Amazon`,
                    })}
            </Typography.Text>
          </div>

          <FilterBar
            label={t('portal.shipments.filters')}
            className={styles.filters}
            actions={
              <DataFreshness
                timestamp={previewQuery.dataUpdatedAt}
                onRefresh={refreshPreview}
                loading={previewQuery.isFetching}
              />
            }
          >
            <Input
              allowClear
              prefix={<SearchOutlined aria-hidden />}
              aria-label={t('portal.shipments.trackingPreview.searchTracking')}
              placeholder={t('portal.shipments.trackingPreview.searchTracking')}
              className={styles.searchControl}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                clearSelection()
                setPage(1)
              }}
            />
            <Select
              aria-label={t('portal.shipments.trackingPreview.status')}
              placeholder={t('portal.shipments.trackingPreview.allStatuses')}
              allowClear
              className={styles.statusControl}
              value={rowStatus}
              options={rowStatuses
                .filter(
                  (status) =>
                    filterMode === 'ALL' ||
                    (filterMode === 'CONFIRMED') === (status === 'statusConfirmed'),
                )
                .map((status) => ({
                  value: status,
                  label: t(`portal.shipments.trackingPreview.${status}`),
                }))}
              onChange={(value) => {
                setRowStatus(value)
                clearSelection()
                setPage(1)
              }}
            />
            {!isEtsy &&
            !editSelection &&
            filterMode !== 'CONFIRMED' &&
            rowStatus !== 'statusConfirmed' ? (
              <Space wrap className={styles.selectionActions}>
                <Button
                  loading={selectingAll}
                  disabled={
                    previewQuery.isError ||
                    previewQuery.isFetching ||
                    search !== debouncedSearch ||
                    !previewQuery.data?.total ||
                    submitMutation.isPending
                  }
                  onClick={() => void selectAllReady()}
                >
                  {t('portal.shipments.trackingPreview.selectAllReady')}
                </Button>
                {readyItemCount > 0 ? (
                  <Button type="link" onClick={clearSelection}>
                    {t('portal.shipments.trackingPreview.clearSelection')}
                  </Button>
                ) : null}
              </Space>
            ) : null}
          </FilterBar>
          {!isEtsy && canEditStatus ? (
            <Space wrap>
              <Button
                size="small"
                onClick={() => {
                  clearSelection()
                  setEditSelection(!editSelection)
                }}
              >
                {t(
                  editSelection
                    ? 'portal.shipments.trackingPreview.manualSelectionDone'
                    : 'portal.shipments.trackingPreview.manualSelection',
                )}
              </Button>
              {editSelection && selectedRows.length ? (
                <Dropdown
                  menu={{
                    items: manualStatuses.map((status) => ({
                      key: status,
                      label: t(`portal.shipments.trackingPreview.${statusLabels[status]}`),
                      onClick: () =>
                        modal.confirm({
                          title: t('portal.shipments.trackingPreview.manualStatusTitle'),
                          content: t('portal.shipments.trackingPreview.manualStatusConfirm', {
                            count: selectedShipmentIds.length,
                            status: t(`portal.shipments.trackingPreview.${statusLabels[status]}`),
                          }),
                          onOk: () =>
                            statusMutation
                              .mutateAsync({ rows: selectedRows, status })
                              .catch(() => undefined),
                        }),
                    })),
                  }}
                  trigger={['click']}
                >
                  <Button size="small" disabled={statusMutation.isPending}>
                    {t('portal.shipments.trackingPreview.manualStatusAction')} (
                    {selectedShipmentIds.length})
                  </Button>
                </Dropdown>
              ) : null}
            </Space>
          ) : null}
          <CoreDataTable<AmazonTrackingPreviewRow>
            className={styles.table}
            tableLayout="fixed"
            columns={columns}
            onChange={(_, __, sorter, { action }) => {
              if (!previewSort || action !== 'sort' || Array.isArray(sorter)) return
              setSlaSort(sorter.order === 'descend' ? '-shipByDate' : 'shipByDate')
              setPage(1)
            }}
            dataSource={pageRows}
            loading={previewQuery.isFetching || search !== debouncedSearch}
            error={
              previewQuery.isError ? (
                <FeedbackAlert
                  type="error"
                  title={t('portal.shipments.trackingPreview.previewUnavailable')}
                  action={
                    <Button type="link" onClick={refreshPreview}>
                      {t('common.retry')}
                    </Button>
                  }
                />
              ) : undefined
            }
            emptyText={t('common.noMatchingResults')}
            pagination={
              previewQuery.isError
                ? false
                : {
                    current: page,
                    pageSize,
                    total: previewQuery.data?.total ?? 0,
                    pageSizeOptions: [20, 50, 100],
                    onChange: (nextPage, nextSize) => {
                      setPage(nextPage)
                      setPageSize(nextSize)
                      if (isEtsy) clearSelection()
                    },
                  }
            }
            rowKey="key"
            rowSelection={
              !isEtsy || (canSubmit && effectiveAgentId)
                ? {
                    selectedRowKeys,
                    preserveSelectedRowKeys: !isEtsy,
                    onChange: (keys) => {
                      const checked = new Set(keys)
                      const visibleKeys = new Set(pageRows.map((row) => row.key))
                      setSelectedRows((previous) => [
                        ...previous.filter(
                          (row) => !visibleKeys.has(row.key) && checked.has(row.key),
                        ),
                        ...pageRows.filter(
                          (row) =>
                            checked.has(row.key) && (editSelection || canSelectRowForUpload(row)),
                        ),
                      ])
                    },
                    getCheckboxProps: (record) => ({
                      disabled:
                        selectingAll ||
                        submitMutation.isPending ||
                        (!editSelection && !canSelectRowForUpload(record)),
                    }),
                  }
                : undefined
            }
            scroll={{ x: previewSort ? 1260 : 1120, y: 'min(40dvh, 440px)' }}
          />
          {readyOrderCount > 0 ? (
            <Typography.Text type="secondary">
              {t(
                isEtsy
                  ? 'portal.shipments.trackingPreview.selectionPageHint'
                  : 'portal.shipments.trackingPreview.selectionFilterHint',
              )}
            </Typography.Text>
          ) : null}
          {readyItemCount > 200 ? (
            <FeedbackAlert
              type="warning"
              title={t('portal.shipments.trackingPreview.selectionLimit')}
            />
          ) : null}
          {selectedPreviewQuery.isError ? (
            <FeedbackAlert
              type="error"
              title={t('portal.shipments.trackingPreview.previewUnavailable')}
              action={
                <Button type="link" onClick={() => void selectedPreviewQuery.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : null}

          {!isEtsy ? (
            <Collapse
              ghost
              className={styles.feed}
              items={[
                {
                  key: 'tsv-feed',
                  label: (
                    <Space>
                      <FileTextOutlined />
                      <Typography.Text strong>
                        {t('portal.shipments.trackingPreview.tsvFeedPreviewTitle', {
                          count: selectedPreview?.rowCount || 0,
                          defaultValue: `Amazon Feed Preview (TSV Preview - ${selectedPreview?.rowCount || 0} rows)`,
                        })}
                      </Typography.Text>
                    </Space>
                  ),
                  extra: selectedPreview?.tsv ? (
                    <Button
                      size="small"
                      icon={hasCopiedTsv ? <CheckOutlined /> : <CopyOutlined />}
                      onClick={(e) => {
                        e.stopPropagation()
                        void copyTsv()
                      }}
                    >
                      {hasCopiedTsv
                        ? t('portal.shipments.trackingPreview.copiedTsv', {
                            defaultValue: 'Copied',
                          })
                        : t('portal.shipments.trackingPreview.copyTsv', {
                            defaultValue: 'Copy TSV',
                          })}
                    </Button>
                  ) : null,
                  children: (
                    <pre className={styles.tsv}>
                      {selectedPreview?.tsv || t('portal.shipments.trackingPreview.tsvEmpty')}
                    </pre>
                  ),
                },
              ]}
            />
          ) : null}
        </div>
      )}
    </PopupModal>
  )
}
