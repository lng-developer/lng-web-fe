import { useState, useMemo, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import {
  App,
  Button,
  Dropdown,
  Input,
  Segmented,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { ShippingSlaCell } from '@/features/portal/components/ShippingSlaCell'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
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
import { copyText } from '@/shared/ui/copyText'

import { TrackingBatchHistory } from './TrackingBatchHistory'
import { updateMarketplaceConfirmation } from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import {
  createAmazonTrackingSubmission,
  createExtensionCommand,
  listExtensionManagementAgents,
  listTrackingOrders,
  previewAmazonTrackingSubmission,
  type ExtensionManagementAgent,
  type TrackingConfirmationStatus,
  type TrackingOrderListRow,
} from '@/features/portal/integrations/api/integrationApi'
import styles from './TrackingUploadPreviewModal.module.scss'

const statusLabels = {
  PENDING: 'statusPending',
  SUBMITTED: 'statusSubmitted',
  CONFIRMED: 'statusConfirmed',
  FAILED: 'statusFailed',
} as const

type TrackingShipment = TrackingOrderListRow['shipments'][number]

function canUploadShipment(shipment: TrackingShipment) {
  return shipment.status === 'PENDING' || shipment.status === 'FAILED'
}

function canSelectShipment({ amazonPreview }: TrackingShipment) {
  return amazonPreview?.isReady !== false || amazonPreview.canConfirmShipDate === true
}

function canSelectRowForUpload(row: TrackingOrderListRow) {
  const candidates = row.shipments.filter(canUploadShipment)
  return candidates.length > 0 && candidates.every(canSelectShipment)
}

function distinctAmazonShipments(row: TrackingOrderListRow) {
  return [
    ...new Map(
      row.shipments.map((shipment) => [
        JSON.stringify(
          shipment.amazonPreview
            ? [shipment.amazonPreview, shipment.status]
            : [shipment.trackingNumber, shipment.carrier, shipment.shippedAt, shipment.status],
        ),
        shipment,
      ]),
    ).values(),
  ]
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
  const [selectedRows, setSelectedRows] = useState<TrackingOrderListRow[]>([])
  const [selectingAll, setSelectingAll] = useState(false)
  const selectionRequest = useRef(0)
  const [selectedAgentIdOverride, setSelectedAgentIdOverride] = useState<string>()
  const [filterMode, setFilterMode] = useState<'PENDING' | 'CONFIRMED' | 'ALL'>('PENDING')
  const [slaSort, setSlaSort] = useState<'shipByDate' | '-shipByDate'>('shipByDate')
  const [search, setSearch] = useState('')
  const [rowStatus, setRowStatus] = useState<TrackingConfirmationStatus>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [view, setView] = useState('orders')
  const [exportedTsv, setExportedTsv] = useState<string>()
  const isEtsy = mode === 'ETSY'
  const previewSort = !isEtsy && filterMode === 'PENDING' ? slaSort : undefined
  const debouncedSearch = useDebouncedValue(search, 300)

  const trackingOrdersQuery = useQuery({
    queryKey: [
      'tracking-orders',
      shopId,
      page,
      pageSize,
      debouncedSearch,
      filterMode,
      rowStatus,
      previewSort,
      mode,
    ],
    queryFn: ({ signal }) =>
      listTrackingOrders(
        {
          shopId,
          page,
          limit: pageSize,
          search: debouncedSearch,
          filter: filterMode,
          status: rowStatus,
          sort: previewSort,
          includeAmazonPreview: !isEtsy || undefined,
        },
        signal,
      ),
    enabled: Boolean(shopId) && view === 'orders',
    staleTime: 20_000,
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

  const allItems = useMemo(
    () => trackingOrdersQuery.data?.items ?? [],
    [trackingOrdersQuery.data?.items],
  )
  const confirmedCount = trackingOrdersQuery.data?.counts?.confirmed ?? 0
  const totalCount = trackingOrdersQuery.data?.counts?.all ?? 0
  const pendingCount = trackingOrdersQuery.data?.counts?.pending ?? 0
  const pageRows = allItems

  const selectedRowKeys = selectedRows.map((row) => row.key)

  const selectedShipments = selectedRows.flatMap((row) => row.shipments)
  const pendingSelection = selectedShipments.filter(canUploadShipment)
  const uploadShipmentIds = pendingSelection.map((row) => row.id)
  const blockedSelectionCount = pendingSelection.filter((row) => !canSelectShipment(row)).length
  const handoffs = pendingSelection.flatMap(({ id, amazonPreview }) =>
    !isEtsy && amazonPreview?.canConfirmShipDate
      ? [
          {
            shipmentId: id,
            trackingNumber: amazonPreview.trackingNumber,
            shipDate: amazonPreview.shipDate,
          },
        ]
      : [],
  )
  const confirmation = handoffs.length ? { confirmedHandoffs: handoffs } : {}
  const readyOrderCount = selectedRows.filter(canSelectRowForUpload).length
  const readyItemCount = uploadShipmentIds.length - blockedSelectionCount

  const clearSelection = () => {
    selectionRequest.current += 1
    setSelectingAll(false)
    setSelectedRows([])
    setExportedTsv(undefined)
  }
  const closePreview = () => {
    selectionRequest.current += 1
    setExportedTsv(undefined)
    onClose()
  }

  const selectAllPending = async () => {
    const request = ++selectionRequest.current
    setSelectingAll(true)
    setExportedTsv(undefined)
    const rows: TrackingOrderListRow[] = []
    const limit = 100
    let total = 0
    let itemCount = 0
    try {
      for (let nextPage = 1; nextPage === 1 || (nextPage - 1) * limit < total; nextPage += 1) {
        const result = await listTrackingOrders({
          shopId,
          page: nextPage,
          limit,
          search: debouncedSearch,
          filter: 'PENDING',
          status: rowStatus,
          includeAmazonPreview: true,
        })
        if (selectionRequest.current !== request) return
        total = result.total
        for (const row of result.items.filter(canSelectRowForUpload)) {
          rows.push(row)
          itemCount += row.shipments.filter(canUploadShipment).length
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

  const validateSelection = async (shipmentIds: string[]) => {
    const result = await previewAmazonTrackingSubmission({
      ...confirmation,
      shopId,
      shipmentIds,
      allowBacklogTrackingFallback: true,
    })
    const rows = result.items.filter(
      (row) =>
        row.isReady &&
        row.marketplaceConfirmationStatus !== 'CONFIRMED' &&
        row.marketplaceConfirmationStatus !== 'SUBMITTED',
    )
    const validIds = new Set(rows.flatMap((row) => row.shipmentIds))
    if (shipmentIds.some((id) => !validIds.has(id))) {
      const issues = [
        ...new Set(result.items.filter((row) => !row.isReady).flatMap((row) => row.issues)),
      ]
      throw new Error(
        issues.length
          ? issues
              .map((issue) =>
                t(`portal.shipments.trackingPreview.issues.${issue}`, {
                  defaultValue: issue,
                }),
              )
              .join(' · ')
          : t('portal.shipments.trackingPreview.selectionUnavailable'),
      )
    }
    return { rows, tsv: result.tsv }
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
        const { rows } = await validateSelection(shipmentIds)
        const items = new Map(
          rows.map((row) => [
            JSON.stringify([
              row.externalOrderId,
              row.trackingNumber,
              row.carrierCode || row.carrier,
            ]),
            {
              orderId: row.externalOrderId,
              trackingNumber: row.trackingNumber,
              carrier: row.carrierCode || row.carrier,
            },
          ]),
        )
        await createExtensionCommand({
          type: 'UPLOAD_TRACKING',
          shopId,
          agentId: effectiveAgentId,
          items: [...items.values()],
        })
      } else {
        await createAmazonTrackingSubmission({
          ...confirmation,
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
      queryClient.invalidateQueries({ queryKey: ['tracking-orders'] })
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

  const exportMutation = useMutation({
    mutationFn: async ({ shipmentIds, request }: { shipmentIds: string[]; request: number }) => {
      const { tsv } = await validateSelection(shipmentIds)
      return { tsv, request }
    },
    onMutate: () => setExportedTsv(undefined),
    onSuccess: ({ tsv, request }) => {
      if (selectionRequest.current !== request) return
      setExportedTsv(tsv)
      const url = URL.createObjectURL(new Blob([tsv], { type: 'text/tab-separated-values' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'amazon-shipping-confirmation.txt'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    onError: (error) =>
      feedback.error(error.message || t('portal.shipments.trackingPreview.previewUnavailable')),
  })

  const copyTsv = async () => {
    if (!exportedTsv) return
    if (await copyText(exportedTsv)) {
      feedback.success(t('portal.shipments.trackingPreview.copySuccess'))
    } else {
      feedback.error(t('portal.shipments.trackingPreview.copyUnavailable'))
    }
  }

  const refreshPreview = () => {
    clearSelection()
    void trackingOrdersQuery.refetch()
  }

  const statusMutation = useMutation({
    mutationFn: async ({
      rows,
      status,
    }: {
      rows: TrackingOrderListRow[]
      status: TrackingConfirmationStatus
    }) => {
      for (const row of rows)
        for (const shipment of row.shipments) {
          await updateMarketplaceConfirmation(shipment.id, {
            status,
            expectedStatus: shipment.status,
          })
        }
    },
    onSuccess: () => feedback.success(t('portal.shipments.trackingPreview.manualStatusSaved')),
    onError: (error) =>
      feedback.apiError(error, t('portal.shipments.trackingPreview.manualStatusError')),
    onSettled: () => {
      clearSelection()
      void queryClient.invalidateQueries({ queryKey: ['tracking-orders'] })
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all })
    },
  })
  const manualStatuses = ['PENDING', 'SUBMITTED', 'CONFIRMED', 'FAILED'] as const
  const amazonPackageColumn = (
    key: string,
    label: string,
    width: number,
    renderShipment: (shipment: TrackingShipment) => ReactNode,
  ): TableColumnsType<TrackingOrderListRow>[number] => ({
    key,
    title: label,
    width,
    render: (_: unknown, row: TrackingOrderListRow) => (
      <div className={styles.amazonPackages}>
        {distinctAmazonShipments(row).map((shipment) => (
          <div key={shipment.id} className={styles.amazonPackage}>
            {renderShipment(shipment)}
          </div>
        ))}
      </div>
    ),
  })
  const columns: TableColumnsType<TrackingOrderListRow> = [
    {
      title: t('portal.shipments.trackingPreview.orderId'),
      dataIndex: 'externalOrderId',
      width: 240,
      render: (value: string, row: TrackingOrderListRow) => (
        <Space orientation="vertical" size={2}>
          {[
            ...new Set(
              isEtsy
                ? [value]
                : row.shipments.map(({ amazonPreview }) => amazonPreview?.externalOrderId || value),
            ),
          ].map((orderId) =>
            orderId ? <CopyableOrderId key={orderId} value={orderId} /> : <span key="">—</span>,
          )}
          {row.shipments.length > 1 && (
            <Tag data-tone="accent">
              {t('portal.shipments.trackingPreview.itemCount', { count: row.shipments.length })}
            </Tag>
          )}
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
            render: (value: string | null) => <ShippingSlaCell value={value} active />,
          } satisfies TableColumnsType<TrackingOrderListRow>[number],
        ]
      : []),
    ...(!isEtsy
      ? [
          amazonPackageColumn(
            'tracking-number',
            t('portal.shipments.trackingPreview.trackingNumber'),
            214,
            (shipment) => {
              const trackingNumber =
                shipment.amazonPreview?.trackingNumber ?? shipment.trackingNumber
              return trackingNumber ? <CopyableTrackingNumber value={trackingNumber} /> : '—'
            },
          ),
          amazonPackageColumn(
            'carrier-code',
            t('portal.shipments.trackingPreview.carrierCode'),
            126,
            ({ amazonPreview }) => amazonPreview?.carrierCode || '—',
          ),
          amazonPackageColumn(
            'ship-date',
            t('portal.shipments.trackingPreview.shipDate'),
            116,
            (shipment) => {
              const shipDate =
                shipment.amazonPreview?.shipDate ||
                (!shipment.amazonPreview && shipment.shippedAt?.slice(0, 10))
              if (shipDate && shipment.amazonPreview?.shipDateEstimated) {
                return (
                  <Tooltip title={t('portal.shipments.trackingPreview.estimatedDateHint')}>
                    <span aria-label={t('portal.shipments.trackingPreview.estimatedDate')}>
                      ≈ {shipDate}
                    </span>
                  </Tooltip>
                )
              }
              return shipDate ? (
                <span title={t('portal.shipments.trackingPreview.shipDate')}>{shipDate}</span>
              ) : (
                '—'
              )
            },
          ),
          amazonPackageColumn(
            'ship-method',
            t('portal.shipments.trackingPreview.shipMethod'),
            184,
            ({ amazonPreview }) => amazonPreview?.shipMethod || '—',
          ),
          amazonPackageColumn(
            'status',
            t('portal.shipments.trackingPreview.status'),
            144,
            (shipment) => {
              if (canUploadShipment(shipment) && shipment.amazonPreview?.canConfirmShipDate) {
                return <Tag color="gold">{t('portal.shipments.trackingPreview.confirmDate')}</Tag>
              }
              if (canUploadShipment(shipment) && shipment.amazonPreview?.isReady === false) {
                const issues = shipment.amazonPreview.issues.map((issue) =>
                  t(`portal.shipments.trackingPreview.issues.${issue}`, { defaultValue: issue }),
                )
                return (
                  <Tooltip title={issues.join(' · ')}>
                    <Tag color="warning">
                      {t('portal.shipments.trackingPreview.statusMissingData')}
                    </Tag>
                  </Tooltip>
                )
              }
              return (
                <Tag>{t('portal.shipments.trackingPreview.' + statusLabels[shipment.status])}</Tag>
              )
            },
          ),
        ]
      : [
          {
            title: t('portal.shipments.trackingPreview.trackingNumber'),
            render: (_: unknown, row: TrackingOrderListRow) => {
              const packages = new Map(
                row.shipments.map((shipment) => [
                  JSON.stringify([
                    shipment.trackingNumber,
                    shipment.carrier,
                    shipment.shippedAt,
                    shipment.status,
                  ]),
                  shipment,
                ]),
              )
              return (
                <Space orientation="vertical" size={4}>
                  {[...packages.values()].map((shipment) => (
                    <Space key={shipment.id} wrap size={[8, 2]}>
                      <CopyableTrackingNumber value={shipment.trackingNumber} />
                      <Tag>
                        {t('portal.shipments.trackingPreview.' + statusLabels[shipment.status])}
                      </Tag>
                      <Typography.Text type="secondary">{shipment.carrier}</Typography.Text>
                      {shipment.shippedAt && (
                        <Typography.Text
                          type="secondary"
                          title={t('portal.shipments.trackingPreview.shipDate')}
                        >
                          {shipment.shippedAt.slice(0, 10)}
                        </Typography.Text>
                      )}
                    </Space>
                  ))}
                </Space>
              )
            },
          } satisfies TableColumnsType<TrackingOrderListRow>[number],
        ]),
  ]
  const withHandoffConfirmation = (action: () => void, okText: string) => {
    if (!handoffs.length) return action()
    const request = selectionRequest.current
    modal.confirm({
      title: t('portal.shipments.trackingPreview.confirmHandoff'),
      content: t('portal.shipments.trackingPreview.handoffMessage', {
        count: handoffs.length,
        dates: [...new Set(handoffs.map((row) => row.shipDate))].sort().join(', '),
      }),
      okText,
      onOk: () => {
        if (request === selectionRequest.current) action()
      },
    })
  }

  const actionsDisabled =
    readyItemCount === 0 ||
    blockedSelectionCount > 0 ||
    readyItemCount > 200 ||
    selectingAll ||
    trackingOrdersQuery.isError ||
    trackingOrdersQuery.isFetching ||
    search !== debouncedSearch ||
    submitMutation.isPending ||
    exportMutation.isPending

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
          {!isEtsy && view === 'orders' ? (
            <Button
              loading={exportMutation.isPending}
              disabled={actionsDisabled}
              onClick={() =>
                withHandoffConfirmation(
                  () =>
                    exportMutation.mutate({
                      shipmentIds: uploadShipmentIds,
                      request: selectionRequest.current,
                    }),
                  t('portal.shipments.trackingPreview.confirmExport'),
                )
              }
            >
              {t('portal.shipments.trackingPreview.exportAmazonTsv')}
            </Button>
          ) : null}
          {!isEtsy && view === 'orders' && exportedTsv ? (
            <Button onClick={() => void copyTsv()}>
              {t('portal.shipments.trackingPreview.copyTsv')}
            </Button>
          ) : null}
          {canSubmit && effectiveAgentId && view === 'orders' ? (
            <Button
              type="primary"
              loading={submitMutation.isPending}
              disabled={actionsDisabled}
              onClick={() =>
                withHandoffConfirmation(
                  () => submitMutation.mutate(uploadShipmentIds),
                  t('portal.shipments.trackingPreview.confirmSubmit'),
                )
              }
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
                timestamp={trackingOrdersQuery.dataUpdatedAt}
                onRefresh={refreshPreview}
                loading={trackingOrdersQuery.isFetching}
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
              options={manualStatuses
                .filter(
                  (status) =>
                    filterMode === 'ALL' ||
                    (filterMode === 'CONFIRMED') === (status === 'CONFIRMED'),
                )
                .map((status) => ({
                  value: status,
                  label: t('portal.shipments.trackingPreview.' + statusLabels[status]),
                }))}
              onChange={(value) => {
                setRowStatus(value)
                clearSelection()
                setPage(1)
              }}
            />
            {!isEtsy &&
            filterMode !== 'CONFIRMED' &&
            rowStatus !== 'CONFIRMED' &&
            rowStatus !== 'SUBMITTED' ? (
              <Space wrap className={styles.selectionActions}>
                <Button
                  loading={selectingAll}
                  disabled={
                    trackingOrdersQuery.isError ||
                    trackingOrdersQuery.isFetching ||
                    search !== debouncedSearch ||
                    !trackingOrdersQuery.data?.total ||
                    submitMutation.isPending ||
                    exportMutation.isPending
                  }
                  onClick={() => void selectAllPending()}
                >
                  {t('portal.shipments.trackingPreview.selectAllPending')}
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
              {selectedRows.length ? (
                <Dropdown
                  menu={{
                    items: manualStatuses.map((status) => ({
                      key: status,
                      label: t(`portal.shipments.trackingPreview.${statusLabels[status]}`),
                      onClick: () =>
                        modal.confirm({
                          title: t('portal.shipments.trackingPreview.manualStatusTitle'),
                          content: t('portal.shipments.trackingPreview.manualStatusConfirm', {
                            count: selectedShipments.length,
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
                  <Button
                    size="small"
                    disabled={
                      statusMutation.isPending ||
                      submitMutation.isPending ||
                      exportMutation.isPending
                    }
                  >
                    {t('portal.shipments.trackingPreview.manualStatusAction')} (
                    {selectedShipments.length})
                  </Button>
                </Dropdown>
              ) : null}
            </Space>
          ) : null}
          {blockedSelectionCount > 0 ? (
            <FeedbackAlert
              type="warning"
              title={t('portal.shipments.trackingPreview.blockedSelection', {
                count: blockedSelectionCount,
              })}
            />
          ) : null}
          <CoreDataTable<TrackingOrderListRow>
            className={styles.table}
            tableLayout="fixed"
            columns={columns}
            onChange={(_, __, sorter, { action }) => {
              if (!previewSort || action !== 'sort' || Array.isArray(sorter)) return
              setSlaSort(sorter.order === 'descend' ? '-shipByDate' : 'shipByDate')
              setPage(1)
            }}
            dataSource={pageRows}
            loading={trackingOrdersQuery.isFetching || search !== debouncedSearch}
            error={
              trackingOrdersQuery.isError ? (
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
              trackingOrdersQuery.isError
                ? false
                : {
                    current: page,
                    pageSize,
                    total: trackingOrdersQuery.data?.total ?? 0,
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
                      selectionRequest.current += 1
                      setExportedTsv(undefined)
                      const checked = new Set(keys)
                      const visibleKeys = new Set(pageRows.map((row) => row.key))
                      setSelectedRows((previous) => [
                        ...previous.filter(
                          (row) => !visibleKeys.has(row.key) && checked.has(row.key),
                        ),
                        ...pageRows.filter(
                          (row) =>
                            checked.has(row.key) && (canEditStatus || canSelectRowForUpload(row)),
                        ),
                      ])
                    },
                    getCheckboxProps: (record) => ({
                      disabled:
                        selectingAll ||
                        submitMutation.isPending ||
                        exportMutation.isPending ||
                        (!canEditStatus && !canSelectRowForUpload(record)),
                    }),
                  }
                : undefined
            }
            scroll={{ x: isEtsy ? 660 : previewSort ? 1190 : 1050, y: 'min(40dvh, 440px)' }}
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
        </div>
      )}
    </PopupModal>
  )
}
