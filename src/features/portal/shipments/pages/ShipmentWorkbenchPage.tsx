import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { PendingVendorRecheck } from '@/features/portal/fulfillment/components/PendingVendorRecheck'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import { DownloadOutlined, EditOutlined, SettingOutlined, SyncOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import {
  Button,
  Descriptions,
  Input,
  Modal,
  Popover,
  Select,
  Space,
  Tag,
  Timeline,
  Typography,
} from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { FulfillmentBackLink } from '@/features/portal/fulfillment/components/FulfillmentBackLink'
import {
  isVendorRecheckLocked,
  usesManualTracking,
} from '@/features/portal/fulfillment/fulfillmentShipments'
import { VendorOrderIdentity } from '@/features/portal/vendor-submissions/components/VendorOrderIdentity'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  CopyableTrackingNumber,
  DetailModal,
  DataFreshness,
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  PopupModal,
  SearchInput,
  StatusTag,
  TableTextCell,
  useBatchSearch,
  useFeedbackToast,
  useResourceSelection,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import {
  MANUAL_TRACKING_ALLOCATION_REQUIRED,
  type Shipment,
  type ShipmentParams,
  type ShipmentStatus,
} from '../api/shipmentApi'
import { TrackingSyncCard } from '../components/TrackingSyncCard'
import {
  useBatchRecheckShipmentsMutation,
  useExportShipmentsCsvMutation,
  useRecheckShipmentMutation,
  useShipmentDetailQuery,
  useShipmentLogsQuery,
  useShipmentsQuery,
  useShipmentSummaryQuery,
  useTrackingSyncConfigQuery,
  useUpdateTrackingSyncConfigMutation,
  useUpdateShipmentStatusMutation,
  useUpdateShipmentTrackingMutation,
  useRunTrackingSyncNowMutation,
} from '../hooks'
import styles from './ShipmentWorkbenchPage.module.scss'

const STATUSES: ShipmentStatus[] = [
  'TRACKING_PENDING',
  'SHIPPED',
  'DELIVERED',
  'EXCEPTION',
  'RETURNED',
  'CANCELLED',
]

type ManualStatus = Exclude<ShipmentStatus, 'TRACKING_PENDING' | 'SHIPPED'>
const manualTransitions: Record<ShipmentStatus, ManualStatus[]> = {
  TRACKING_PENDING: ['CANCELLED'],
  SHIPPED: ['DELIVERED', 'EXCEPTION', 'RETURNED', 'CANCELLED'],
  EXCEPTION: ['RETURNED', 'CANCELLED'],
  RETURNED: [],
  CANCELLED: [],
  DELIVERED: [],
}

const PROVIDERS = [
  'LNG_GROUP',
  'MANGOTEE',
  'MERCHIZE',
  'LENFUL',
  'PRINTWAY',
  'MERCHFOX',
  'BEEFUL',
  'BURGERPRINTS',
  'TWINKLPRINT',
  'MANUAL',
]

const CARRIERS = ['USPS', 'UPS', 'FEDEX', 'DHL']

type ShipmentRow = Shipment & { bundledShipments: Shipment[]; historicalShipments: Shipment[] }

function tone(status: ShipmentStatus) {
  if (status === 'DELIVERED') return 'operational'
  if (status === 'SHIPPED') return 'processing'
  if (status === 'TRACKING_PENDING') return 'pending'
  if (status === 'EXCEPTION' || status === 'RETURNED') return 'critical'
  return 'cancelled'
}

export function ShipmentWorkbenchPage({
  account: accountProp,
}: {
  readonly account?: CurrentAccount
}) {
  const { t } = useTranslation()
  const loadedAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? loadedAccount
  const toast = useFeedbackToast()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [shopId, setShopId] = useState<string>()
  const [provider, setProvider] = useState<string>()
  const [filterCarrier, setFilterCarrier] = useState<string>()
  const [status, setStatus] = useState<ShipmentStatus>()
  const [search, setSearch] = useState('')
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
    setSelectedRowKeys([])
  }
  const batch = useBatchSearch({ search, onSearchChange })
  const { allTime, params: batchParams } = batch
  const [trackingSyncOpen, setTrackingSyncOpen] = useState(false)
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [selectedId, setSelectedId] = useResourceSelection()
  const authAccount = useCurrentAccount()
  const can = useActionAccess()
  const canListShops = can('SHOPS:LIST', true) || can('SHOPS:LOOKUP', false)
  const shops = useQuery({
    enabled: canListShops,
    queryKey: shopKeys.list({ page: 1, limit: 100 }),
    queryFn: () => listShops({ page: 1, limit: 100 }),
  })
  const shopOptions = useMemo(
    () =>
      (canListShops ? (shops.data?.items ?? []) : []).map((shop) => ({
        value: shop.id,
        label: shop.name,
      })),
    [canListShops, shops.data?.items],
  )

  const permissions = useMemo(
    () =>
      account
        ? [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)]
        : [],
    [account],
  )
  const canWrite = permissions.includes('SHIPMENTS:WRITE')
  const canSync = can('SHIPMENTS:READ_SYNC_CONFIG', canWrite, { scopeType: 'global' })
  const filterScope = shopId ? { scopeType: 'shop', scopeId: shopId } : undefined
  const canRecheck = can('SHIPMENTS:RECHECK', canWrite, filterScope)
  const canBulk = can('SHIPMENTS:BULK_RECHECK', canWrite, filterScope)

  const filters = useMemo(
    () => ({
      shopId,
      status,
      provider,
      carrier: filterCarrier,
      search: search || undefined,
      ...batchParams,
      ...(!allTime && dates),
    }),
    [shopId, status, provider, filterCarrier, search, batchParams, allTime, dates],
  )

  const params: ShipmentParams = useMemo(
    () => ({ ...filters, page, limit: pageSize }),
    [filters, page, pageSize],
  )

  const shipments = useShipmentsQuery(params)
  const summary = useShipmentSummaryQuery(filters)
  const trackingSyncConfig = useTrackingSyncConfigQuery({ enabled: canSync })

  const recheck = useRecheckShipmentMutation({
    onSuccess: (result) => {
      if (result.reason === MANUAL_TRACKING_ALLOCATION_REQUIRED) {
        toast.warning(t('portal.fulfillment.recheckManualTitle'))
        return
      }
      toast('success', t('portal.shipments.recheckComplete'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.recheckFailed'))
    },
  })

  const batchRecheck = useBatchRecheckShipmentsMutation({
    onSuccess: ({ failed, checked }) => {
      if (failed > 0) {
        const message = t('portal.shipments.recheckFailures', { failed, checked })
        if (failed === checked) toast('error', message)
        else toast.warning(message)
        return
      }
      toast('success', t('portal.shipments.recheckComplete'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.recheckFailed'))
    },
  })

  const exportCsv = useExportShipmentsCsvMutation()
  const updateTrackingSyncConfig = useUpdateTrackingSyncConfigMutation({
    onSuccess: () => toast('success', t('portal.shipments.trackingSync.saved')),
    onError: (error) =>
      toast(
        'error',
        error instanceof Error ? error.message : t('portal.shipments.trackingSync.saveFailed'),
      ),
  })
  const runTrackingSyncNow = useRunTrackingSyncNowMutation({
    onSuccess: () => toast('success', t('portal.shipments.trackingSync.runComplete')),
    onError: (error) =>
      toast(
        'error',
        error instanceof Error ? error.message : t('portal.shipments.trackingSync.runFailed'),
      ),
  })

  const { mutate: recheckShipment, isPending: rechecking } = recheck

  const rows = useMemo(() => {
    const items = shipments.data?.items ?? []
    const map = new Map<string, ShipmentRow>()
    for (const ship of items) {
      const key = ship.orderId || `${ship.shopId}:${ship.externalOrderId || ship.id}`
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          ...ship,
          bundledShipments: [ship],
          historicalShipments: [],
        })
      } else {
        existing.bundledShipments.push(ship)
      }
    }
    // shortcut: grouping uses the current API page; complete order history needs server-side grouping.
    return Array.from(map.values()).map((row) => {
      if (row.bundledShipments.length === 1) return row
      const activeItemIds = new Set(
        row.bundledShipments
          .filter((ship) => ship.status !== 'CANCELLED')
          .map((ship) => ship.orderItemId),
      )
      const historicalShipments: Shipment[] = []
      const bundledShipments: Shipment[] = []
      for (const ship of row.bundledShipments) {
        const replaced = ship.status === 'CANCELLED' && activeItemIds.has(ship.orderItemId)
        const group = replaced ? historicalShipments : bundledShipments
        group.push(ship)
      }
      return { ...bundledShipments[0], bundledShipments, historicalShipments }
    })
  }, [shipments.data?.items])

  const columns: TableColumnsType<ShipmentRow> = useMemo(
    () => [
      {
        title: t('portal.shipments.columns.order'),
        dataIndex: 'externalOrderId',
        width: 176,
        render: (value, row) => {
          const itemCount = new Set(row.bundledShipments.map((ship) => ship.orderItemId || ship.id))
            .size
          const orderId = <CopyableOrderId value={value} />
          if (itemCount === 1 && !row.historicalShipments.length) return orderId
          return (
            <Space size={6} wrap align="center">
              {orderId}
              {itemCount > 1 ? (
                <Tag data-tone="accent" style={{ marginInlineEnd: 0, fontWeight: 500 }}>
                  {t('portal.shipments.trackingPreview.itemCount', { count: itemCount })}
                </Tag>
              ) : null}
              {row.historicalShipments.length ? (
                <Popover
                  trigger="click"
                  title={t('portal.shipments.cancelledHistory')}
                  content={
                    <Space orientation="vertical" size={4}>
                      {row.historicalShipments.map((ship) => (
                        <Space key={ship.id}>
                          <Button
                            type="link"
                            size="small"
                            disabled={
                              !can('SHIPMENTS:READ', true, {
                                scopeType: 'shop',
                                scopeId: ship.shopId,
                              })
                            }
                            onClick={() => setSelectedId(ship.id)}
                          >
                            {ship.provider || '-'} · {t(`portal.shipments.statuses.${ship.status}`)}
                          </Button>
                          <FormattedDateTime value={ship.updatedAt} />
                        </Space>
                      ))}
                    </Space>
                  }
                >
                  <Button size="small" type="link" onClick={(event) => event.stopPropagation()}>
                    {t('portal.shipments.historyCount', { count: row.historicalShipments.length })}
                  </Button>
                </Popover>
              ) : null}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.vendorOrder'),
        dataIndex: 'vendorExternalOrderId',
        width: 172,
        render: (_, row) => {
          if (row.bundledShipments.length === 1) return <VendorOrderIdentity order={row} />
          const vendorOrders = Array.from(
            new Map(
              row.bundledShipments.map((shipment) => [
                JSON.stringify([
                  shipment.provider,
                  shipment.vendorOrderCode,
                  shipment.vendorOrderReference,
                  shipment.vendorExternalOrderId,
                ]),
                shipment,
              ]),
            ).values(),
          )
          return (
            <Space orientation="vertical" size={2}>
              {vendorOrders.map((shipment) => (
                <VendorOrderIdentity key={shipment.id} order={shipment} />
              ))}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.provider'),
        dataIndex: 'provider',
        width: 120,
        render: (_, row) => {
          const providers = [...new Set(row.bundledShipments.map((ship) => ship.provider))]
          if (providers.length === 1) return <TableTextCell value={providers[0]} fallback="-" />
          return (
            <Space orientation="vertical" size={2}>
              {providers.map((value) => (
                <TableTextCell key={value || '-'} value={value} fallback="-" />
              ))}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.tracking'),
        width: 220,
        render: (_, row) => {
          const seen = new Set<Shipment['trackingNumber']>()
          const uniqueTrackings = row.bundledShipments.filter(({ trackingNumber }) => {
            if (seen.has(trackingNumber)) return false
            seen.add(trackingNumber)
            return true
          })
          return (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}
            >
              {uniqueTrackings.map((s, idx) => (
                <div
                  key={s.id || s.trackingNumber || idx}
                  style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <CopyableTrackingNumber value={s.trackingNumber} />
                  <TableTextCell secondary value={s.carrier} fallback="-" />
                </div>
              ))}
            </div>
          )
        },
      },
      {
        title: t('portal.shipments.columns.status'),
        dataIndex: 'status',
        width: 150,
        render: (_, row) => {
          const badges = [...new Set(row.bundledShipments.map((ship) => ship.status))].map(
            (value) => (
              <StatusTag key={value} status={tone(value)}>
                {t(`portal.shipments.statuses.${value}`)}
              </StatusTag>
            ),
          )
          return badges.length === 1 ? (
            badges[0]
          ) : (
            <Space size={4} wrap>
              {badges}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.shipDate'),
        dataIndex: 'shippedAt',
        width: 140,
        render: (value: string | null, row) => (
          <Space vertical size={2}>
            <FormattedDateTime
              value={
                usesManualTracking(row) ? row.vendorShipDate || value : value || row.vendorShipDate
              }
            />
            {!value && row.vendorShipDate ? (
              <Typography.Text type="secondary">
                {t('portal.shipments.vendorReportedShipDate')}
              </Typography.Text>
            ) : null}
          </Space>
        ),
      },
      {
        title: t('portal.shipments.columns.updated'),
        dataIndex: 'updatedAt',
        width: 150,
        render: (value) => <FormattedDateTime value={value} />,
      },
      {
        title: t('portal.shipments.columns.action'),
        width: 110,
        render: (_, row) => {
          const all = row.bundledShipments.filter(
            (ship) =>
              !isVendorRecheckLocked(ship) &&
              can('SHIPMENTS:RECHECK', canWrite, { scopeType: 'shop', scopeId: ship.shopId }),
          )
          return all.length ? (
            <Button
              size="small"
              icon={<SyncOutlined />}
              loading={rechecking}
              onClick={(event) => {
                event.stopPropagation()
                all.forEach((ship) => recheckShipment(ship.id))
              }}
            >
              {t('portal.shipments.recheck')}
            </Button>
          ) : null
        },
      },
    ],
    [can, canWrite, recheckShipment, rechecking, setSelectedId, t],
  )

  const counts = summary.data
  const metrics = [
    ['total', counts?.total],
    ['trackingPending', counts?.trackingPending],
    ['shipped', counts?.shipped],
    ['delivered', counts?.delivered],
    ['exception', counts?.exception],
  ] as const

  return (
    <section className={styles.page}>
      <WorkspaceRefresh queries={[shipments, summary]} />
      <FulfillmentBackLink />
      {summary.isError ? (
        <FeedbackAlert
          type="error"
          title={t('portal.shipments.summaryUnavailable')}
          action={
            <Button type="link" onClick={() => void summary.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : null}
      <div className={styles.metrics}>
        {!summary.isError &&
          metrics.map(([key, value]) => (
            <MetricCard
              key={key}
              label={t(`portal.shipments.metrics.${key}`)}
              value={value ?? '—'}
              loading={summary.isLoading}
            />
          ))}
      </div>
      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: shipments }}
          fillViewport
          tableLayout="fixed"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={shipments.isLoading}
          error={
            shipments.isError ? (
              <FeedbackAlert
                type="error"
                title={t('portal.shipments.unavailable')}
                action={
                  <Button type="link" onClick={() => void shipments.refetch()}>
                    {t('common.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
            preserveSelectedRowKeys: true,
          }}
          onRow={(row) => ({
            onClick: (event) => {
              const target = event.target as HTMLElement | null
              if (target?.closest('.ant-checkbox-wrapper') || target?.closest('.ant-btn')) {
                return
              }
              if (can('SHIPMENTS:READ', true, { scopeType: 'shop', scopeId: row.shopId }))
                setSelectedId(row.id)
            },
          })}
          pagination={
            shipments.isError
              ? false
              : {
                  current: params.page,
                  pageSize: params.limit,
                  total: shipments.data?.pagination.total,
                  showSizeChanger: true,
                  onChange: (nextPage, nextPageSize) => {
                    setPage(nextPage)
                    setPageSize(nextPageSize)
                  },
                }
          }
          paginationSummary={(total, [from, to]) =>
            t('portal.shipments.showingShipments', { from, to, total })
          }
          scroll={{ x: 1_288 }}
          toolbar={
            <FilterBar
              label={t('portal.shipments.filters')}
              className={styles.filterBar}
              contentClassName={styles.filters}
              actions={<DataFreshness timestamp={shipments.dataUpdatedAt} />}
            >
              <SearchInput
                batch={batch}
                batchMatched={
                  shipments.isPlaceholderData ? undefined : shipments.data?.batchMatched
                }
                aria-label={t('batchSearch.placeholder')}
                placeholder={t('batchSearch.placeholder')}
                value={search}
                onSearchChange={onSearchChange}
                className={styles.searchControl}
              />
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                className={styles.filterControl}
                placeholder={t('portal.shipments.allShops')}
                options={shopOptions}
                value={params.shopId}
                loading={shops.isLoading}
                onChange={(value) => {
                  setShopId(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allProviders')}
                options={PROVIDERS.map((value) => ({
                  value,
                  label: value,
                }))}
                value={params.provider}
                onChange={(value) => {
                  setProvider(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allStatuses')}
                options={STATUSES.map((value) => ({
                  value,
                  label: t(`portal.shipments.statuses.${value}`),
                }))}
                value={params.status}
                onChange={(value) => {
                  setStatus(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allCarriers')}
                options={CARRIERS.map((value) => ({
                  value,
                  label: value,
                }))}
                value={params.carrier}
                onChange={(value) => {
                  setFilterCarrier(value)
                  setPage(1)
                }}
              />
              <div className={styles.dateControl}>
                <DateRangePicker
                  timeZone={timeZone}
                  value={allTime ? {} : dates}
                  onChange={(value) => {
                    batch.selectDate()
                    setDates(value)
                    setPage(1)
                  }}
                />
              </div>
              {canAccessTogether(
                authAccount,
                ['SHIPMENTS:LIST', 'SHIPMENTS:EXPORT'],
                true,
                filterScope,
              ) ? (
                <Button
                  icon={<DownloadOutlined />}
                  loading={exportCsv.isPending}
                  onClick={() => exportCsv.mutate(params)}
                >
                  {t('portal.shipments.exportCsv')}
                </Button>
              ) : null}
              {canSync ? (
                <Button
                  aria-haspopup="dialog"
                  icon={<SettingOutlined aria-hidden />}
                  onClick={() => setTrackingSyncOpen(true)}
                >
                  {t('portal.shipments.trackingSync.title')}
                </Button>
              ) : null}
              {canBulk && canRecheck && params.provider ? (
                <PendingVendorRecheck account={account} params={params} />
              ) : canBulk && can('SHIPMENTS:RECHECK_VENDOR', canWrite, filterScope) ? (
                <Button
                  icon={<SyncOutlined />}
                  loading={batchRecheck.isPending}
                  onClick={() =>
                    batchRecheck.mutate({
                      provider: params.provider || undefined,
                      shopId: params.shopId || undefined,
                      limit: trackingSyncConfig.data?.batchSize || 25,
                      perVendor: !params.provider,
                    })
                  }
                >
                  {t('portal.shipments.recheckSubmitted')}
                </Button>
              ) : null}
            </FilterBar>
          }
        />
      </div>
      {canSync ? (
        <PopupModal
          open={trackingSyncOpen}
          onCancel={() => setTrackingSyncOpen(false)}
          title={t('portal.shipments.trackingSync.title')}
          footer={null}
          width={920}
          destroyOnHidden
        >
          <TrackingSyncCard
            showTitle={false}
            config={trackingSyncConfig.data}
            loading={trackingSyncConfig.isLoading}
            saving={updateTrackingSyncConfig.isPending}
            running={runTrackingSyncNow.isPending}
            onChange={(input) => updateTrackingSyncConfig.mutate(input)}
            onRunNow={() => runTrackingSyncNow.mutate()}
          />
        </PopupModal>
      ) : null}
      <ShipmentDetails selectedId={selectedId} canWrite={canWrite} selectShipment={setSelectedId} />
    </section>
  )
}

function ShipmentDetails({
  selectedId,
  canWrite,
  selectShipment,
}: {
  selectedId?: string
  canWrite: boolean
  selectShipment: (id?: string) => void
}) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const [editMode, setEditMode] = useState<'tracking' | 'status'>('tracking')
  const [editOpen, setEditOpen] = useState(false)
  const [carrier, setCarrier] = useState('')
  const [newTrackingNumber, setNewTrackingNumber] = useState('')
  const [trackingUrl, setTrackingUrl] = useState('')
  const [nextStatus, setNextStatus] = useState<ManualStatus>()
  const [note, setNote] = useState('')

  const detail = useShipmentDetailQuery(selectedId)
  const can = useActionAccess()
  const scope = { scopeType: 'shop', scopeId: detail.data?.shopId }
  const canReadLogs = can('SHIPMENTS:READ_WEBHOOK_LOGS', canWrite, scope)
  const transitions = detail.data ? manualTransitions[detail.data.status] : []
  const canUpdateTracking =
    detail.data &&
    (detail.data.status === 'TRACKING_PENDING' || detail.data.status === 'SHIPPED') &&
    !usesManualTracking(detail.data) &&
    can('SHIPMENTS:UPDATE_TRACKING', canWrite, scope)
  const canUpdateStatus = transitions.length > 0 && can('SHIPMENTS:UPDATE_STATUS', canWrite, scope)
  const logs = useShipmentLogsQuery(canReadLogs ? detail.data?.vendorSubmissionId : undefined)

  const closeEditor = () => setEditOpen(false)
  const editCallbacks = {
    onSuccess: () => {
      closeEditor()
      toast('success', t('portal.shipments.updated'))
    },
    onError: (error: unknown) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.updateFailed'))
    },
  }
  const updateTracking = useUpdateShipmentTrackingMutation(editCallbacks)
  const updateStatus = useUpdateShipmentStatusMutation(editCallbacks)

  const openEditor = (mode: typeof editMode) => {
    const shipment = detail.data
    if (!shipment) return
    if (mode === 'tracking') {
      setCarrier(shipment.carrier || '')
      setNewTrackingNumber(shipment.trackingNumber || '')
      setTrackingUrl(shipment.trackingUrl || '')
    } else {
      setNextStatus(shipment.status === 'SHIPPED' ? 'DELIVERED' : undefined)
    }
    setNote(shipment.note || '')
    setEditMode(mode)
    setEditOpen(true)
  }

  const saveShipmentEdit = () => {
    if (!selectedId) return
    const cleanedNote = note.trim() || null
    if (editMode === 'tracking') {
      if (!canUpdateTracking) return
      updateTracking.mutate({
        id: selectedId,
        input: {
          carrier: carrier.trim(),
          trackingNumber: newTrackingNumber.trim(),
          trackingUrl: trackingUrl.trim() || null,
          note: cleanedNote,
        },
      })
    } else if (canUpdateStatus && nextStatus && transitions.includes(nextStatus)) {
      updateStatus.mutate({ id: selectedId, input: { status: nextStatus, note: cleanedNote } })
    }
  }

  const editingTracking = editMode === 'tracking'

  return (
    <>
      <DetailModal
        destroyOnClose
        width="min(1280px, 92vw)"
        drawerWidth="min(800px, 60vw)"
        open={Boolean(selectedId)}
        title={t('portal.shipments.detail')}
        onClose={() => selectShipment(undefined)}
        loading={detail.isLoading}
        footer={
          (canUpdateTracking || canUpdateStatus) && detail.data ? (
            <Space>
              {canUpdateTracking && (
                <Button icon={<EditOutlined />} onClick={() => openEditor('tracking')}>
                  {t('portal.shipments.editTracking')}
                </Button>
              )}
              {canUpdateStatus ? (
                <Button onClick={() => openEditor('status')}>
                  {t('portal.shipments.changeStatus')}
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
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                {
                  key: 'status',
                  label: t('portal.shipments.columns.status'),
                  children: (
                    <StatusTag status={tone(detail.data.status)}>
                      {t(`portal.shipments.statuses.${detail.data.status}`)}
                    </StatusTag>
                  ),
                },
                {
                  key: 'shipDate',
                  label: t('portal.shipments.columns.shipDate'),
                  children: (
                    <Space vertical size={2}>
                      <FormattedDateTime
                        value={
                          usesManualTracking(detail.data)
                            ? detail.data.vendorShipDate || detail.data.shippedAt
                            : detail.data.shippedAt || detail.data.vendorShipDate
                        }
                      />
                      {!detail.data.shippedAt && detail.data.vendorShipDate ? (
                        <Typography.Text type="secondary">
                          {t('portal.shipments.vendorReportedShipDate')}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  ),
                },
                {
                  key: 'order',
                  label: t('portal.shipments.columns.order'),
                  children: <CopyableOrderId value={detail.data.externalOrderId} />,
                },
                {
                  key: 'vendor',
                  label: t('portal.shipments.columns.vendorOrder'),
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
                  key: 'tracking',
                  label: t('portal.shipments.columns.tracking'),
                  children: (
                    <Space orientation="vertical" size={0}>
                      <CopyableTrackingNumber value={detail.data.trackingNumber} />
                      <Typography.Text type="secondary">
                        {detail.data.carrier || '-'}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  key: 'note',
                  label: t('portal.shipments.note'),
                  children: detail.data.note || '-',
                },
              ]}
            />
            {canReadLogs ? (
              <>
                <Typography.Title level={5}>
                  {t('portal.shipments.webhookHistory')}
                </Typography.Title>
                {logs.error ? (
                  <FeedbackAlert type="error" title={t('portal.shipments.logsUnavailable')} />
                ) : null}
                <Timeline
                  items={[
                    ...(logs.data?.items ?? []).map((entry) => ({
                      color:
                        entry.outcome === 'SUCCESS'
                          ? 'green'
                          : entry.outcome === 'ERROR'
                            ? 'red'
                            : 'orange',
                      content: (
                        <>
                          <strong>
                            {entry.provider} · {entry.outcome}
                          </strong>
                          <br />
                          <span className={styles.breakable}>{entry.message || '-'}</span>
                          <br />
                          <FormattedDateTime value={entry.createdAt} />
                        </>
                      ),
                    })),
                    ...(logs.isLoading
                      ? [{ content: t('portal.shipments.loadingLogs'), loading: true }]
                      : []),
                  ]}
                />
              </>
            ) : null}
          </div>
        ) : null}
      </DetailModal>
      <Modal
        open={editOpen}
        title={t(
          editingTracking ? 'portal.shipments.editTracking' : 'portal.shipments.changeStatus',
        )}
        confirmLoading={editingTracking ? updateTracking.isPending : updateStatus.isPending}
        okButtonProps={{
          disabled: editingTracking
            ? !canUpdateTracking || !carrier.trim() || !newTrackingNumber.trim()
            : !canUpdateStatus || !nextStatus || !transitions.includes(nextStatus),
        }}
        onCancel={closeEditor}
        onOk={saveShipmentEdit}
      >
        <Space orientation="vertical" className={styles.modalFields}>
          {editingTracking ? (
            <>
              <Input
                value={carrier}
                placeholder={t('portal.shipments.carrier')}
                onChange={(event) => setCarrier(event.target.value)}
              />
              <Input
                value={newTrackingNumber}
                placeholder={t('portal.shipments.trackingNumber')}
                onChange={(event) => setNewTrackingNumber(event.target.value)}
              />
              <Input
                value={trackingUrl}
                placeholder={t('portal.shipments.trackingUrl')}
                onChange={(event) => setTrackingUrl(event.target.value)}
              />
            </>
          ) : (
            <Select
              className={styles.fullWidth}
              value={nextStatus}
              options={transitions.map((value) => ({
                value,
                label: t(`portal.shipments.statuses.${value}`),
              }))}
              onChange={setNextStatus}
            />
          )}
          <Input.TextArea
            value={note}
            placeholder={t('portal.shipments.note')}
            onChange={(event) => setNote(event.target.value)}
          />
        </Space>
      </Modal>
    </>
  )
}

export default ShipmentWorkbenchPage
