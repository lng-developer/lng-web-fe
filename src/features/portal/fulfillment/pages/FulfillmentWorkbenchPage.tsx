import { FulfillmentTrackingRecheck } from '@/features/portal/fulfillment/components/FulfillmentTrackingRecheck'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router-dom'
import { EllipsisOutlined, SettingOutlined } from '@ant-design/icons'
import { Button, Dropdown, Flex, Popover, Space, Tooltip, type TableColumnsType } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  AwaitingPaymentTag,
  TwinklprintPlaceButton,
} from '@/features/portal/vendor-submissions/components/TwinklprintPlaceButton'
import { useOnReportTimeZoneChange, useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { canUseScopedPermission, useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  CopyableTrackingNumber,
  FeedbackAlert,
  FormattedDateTime,
  PageHeader,
  StatusTag,
  useBatchSearch,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import {
  FULFILLMENT_PROGRESS,
  FULFILLMENT_SORTS,
  type FulfillmentOrder,
  type FulfillmentOrdersParams,
} from '../api/fulfillmentApi'
import { FULFILLMENT_SEARCH_LIMIT, FulfillmentFilters } from '../components/FulfillmentFilters'
import { FulfillmentHandoffButton } from '../components/FulfillmentHandoffButton'
import { FulfillmentRecheckButton } from '../components/FulfillmentRecheckButton'
import { FulfillmentTrackingSyncModal } from '../components/FulfillmentTrackingSyncModal'
import {
  canManageManualTracking,
  currentFulfillmentShipments,
  groupFulfillmentShipments,
  trackingProviders,
  usesManualTracking,
} from '../fulfillmentShipments'
import { useFulfillmentOrdersQuery } from '../hooks/useFulfillmentOrdersQuery'
import { ManualOrderActions } from '../manualTracking/ManualOrderActions'
import { ManualTrackingTools } from '../manualTracking/ManualTrackingTools'
import styles from './FulfillmentWorkbenchPage.module.scss'

const MAX_PAGE_SIZE = 100
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_SIZE)
const PAGE_SIZES = PAGE_SIZE_OPTIONS.map(Number)
const DATE_SORT_COLUMNS = {
  lastTrackingCheckedAt: { asc: 'lastTrackingCheckedAt', desc: '-lastTrackingCheckedAt' },
}
const SHOP_LIST_PERMISSIONS = [
  'SHOPS:READ',
  'ORDERS:READ',
  'ORDERS:WRITE',
  'FINANCE:READ',
  'FINANCE:WRITE',
]

function hasPermission(account: CurrentAccount | undefined, permission: string) {
  return (
    canUseScopedPermission(account, permission) ||
    Boolean(account?.scopes.some((scope) => scope.permissions.includes(permission)))
  )
}

function dateParam(value: string | null) {
  return value && dayjs(value).format('YYYY-MM-DD') === value ? value : undefined
}

export function FulfillmentWorkbenchPage({
  account: accountProp,
}: {
  readonly account?: CurrentAccount
}) {
  const { t, i18n } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const { t: common } = useTranslation(undefined, { keyPrefix: 'common' })
  const workspaceAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? workspaceAccount
  const [searchParams, setSearchParams] = useSearchParams()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [trackingSyncOpen, setTrackingSyncOpen] = useState(false)

  const can = useActionAccess()
  const canReadSubmissions = can(
    'VENDOR_SUBMISSIONS:LIST',
    hasPermission(account, 'VENDOR_SUBMISSIONS:READ'),
  )
  const legacySubmissions = hasPermission(account, 'VENDOR_SUBMISSIONS:WRITE')
  const canWriteSubmissions = [
    'VENDOR_SUBMISSIONS:SUBMIT',
    'VENDOR_SUBMISSIONS:RETRY',
    'VENDOR_SUBMISSIONS:PLACE',
    'VENDOR_SUBMISSIONS:MARK_SUBMITTED',
  ].some((code) => can(code, legacySubmissions))
  const canReadShipments = can('SHIPMENTS:LIST', hasPermission(account, 'SHIPMENTS:READ'))
  const legacyShipments = hasPermission(account, 'SHIPMENTS:WRITE')
  const canSync = can('SHIPMENTS:READ_SYNC_CONFIG', legacyShipments, { scopeType: 'global' })
  const canTrack = can('SHIPMENTS:APPLY_MANUAL_TRACKING', legacyShipments)
  const canBulk =
    can('SHIPMENTS:RECHECK', legacyShipments) && can('SHIPMENTS:BULK_RECHECK', legacyShipments)
  const canWriteShipments = canSync || canTrack || canBulk
  const canListShops = SHOP_LIST_PERMISSIONS.some((permission) =>
    hasPermission(account, permission),
  )
  const progressOptions = FULFILLMENT_PROGRESS.filter((progress) =>
    progress === 'SUBMISSION_FAILED' || progress === 'READY'
      ? canReadSubmissions
      : canReadShipments,
  )
  const externalOrderId = (searchParams.get('externalOrderId') ?? '')
    .trim()
    .slice(0, FULFILLMENT_SEARCH_LIMIT)
  const externalOrderIds = searchParams.get('externalOrderIds')?.trim()
  const requestedPage = Number(searchParams.get('page'))
  const requestedLimit = Number(searchParams.get('limit'))
  const progress = progressOptions.find((option) => option === searchParams.get('progress'))
  const requestedShop = searchParams.get('shopId') ?? ''
  const provider = (searchParams.get('provider') ?? '').trim().toUpperCase().slice(0, 100)
  const trackingNumber = canReadShipments
    ? (searchParams.get('trackingNumber') ?? '').trim().slice(0, FULFILLMENT_SEARCH_LIMIT)
    : ''
  const dateFrom = dateParam(searchParams.get('dateFrom'))
  const dateTo = dateParam(searchParams.get('dateTo'))
  const sort =
    FULFILLMENT_SORTS.find((value) => value === searchParams.get('sort')) ??
    '-lastTrackingCheckedAt'
  const [search, setSearch] = useState('')
  function onSearchChange(value: string) {
    setSearch(value.trim())
    updateFilters({ externalOrderId: undefined, externalOrderIds: undefined }, true)
  }
  const batch = useBatchSearch({
    search: search || externalOrderId,
    hasAdditionalSearch: Boolean(externalOrderIds || trackingNumber),
    onSearchChange,
    fields: canReadShipments
      ? undefined
      : ['orderId', 'sku', 'asin', 'listingId', 'customer', 'vendor'],
  })
  const params: FulfillmentOrdersParams = {
    page:
      Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= MAX_PAGE
        ? requestedPage
        : 1,
    limit: PAGE_SIZES.includes(requestedLimit) ? requestedLimit : DEFAULT_PAGE_SIZE,
    ...batch.params,
    ...(search && { search }),
    ...(externalOrderIds ? { externalOrderIds } : externalOrderId && { externalOrderId }),
    ...(progress && { progress }),
    ...(/^[a-f\d]{24}$/i.test(requestedShop) && { shopId: requestedShop }),
    ...(provider && { provider }),
    ...(trackingNumber && { trackingNumber }),
    timeZone,
    ...(!batch.allTime && dateFrom && { dateFrom }),
    ...(!batch.allTime && dateTo && { dateTo }),
    sort,
  }
  const orders = useFulfillmentOrdersQuery(
    params,
    account?.account.id,
    canReadSubmissions || canReadShipments,
  )
  const submissionsVisible = canReadSubmissions && orders.data?.access?.submissions !== false
  const shipmentsVisible = canReadShipments && orders.data?.access?.shipments !== false
  const canViewOrders = submissionsVisible || shipmentsVisible
  const visibleProgressOptions = progressOptions.filter((option) =>
    option === 'SUBMISSION_FAILED' || option === 'READY' ? submissionsVisible : shipmentsVisible,
  )
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const timestampFormat = useMemo(() => {
    const date = i18n.language === 'vi' ? 'DD/MM/YYYY' : 'MMM D, YYYY'
    const relative = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto', style: 'short' })
    return (value: string) => {
      const minutes = Math.trunc((now - Date.parse(value)) / 60_000)
      if (!Number.isFinite(minutes) || minutes < 0 || minutes >= 24 * 60) return date
      const age =
        minutes >= 60
          ? relative.format(-Math.floor(minutes / 60), 'hour')
          : relative.format(-minutes, minutes ? 'minute' : 'second')
      return `${date}[\n${age}]`
    }
  }, [i18n.language, now])

  function updateFilters(filters: Partial<FulfillmentOrdersParams>, replace = false) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete('page')
        for (const [field, value] of Object.entries(filters)) {
          if (value) next.set(field, String(value))
          else next.delete(field)
        }
        return next
      },
      { replace },
    )
  }

  useOnReportTimeZoneChange(() => {
    if (params.page > 1 && (dateFrom || dateTo)) updateFilters({}, true)
  })

  const columns = useMemo<TableColumnsType<FulfillmentOrder>>(() => {
    const result: TableColumnsType<FulfillmentOrder> = [
      {
        key: 'order',
        title: t('columns.order'),
        align: 'left',
        width: 164,
        render: (_, order) => (
          <>
            <CopyableOrderId
              value={order.externalOrderId}
              fallback={t('orderIdUnavailable')}
              strong
            />
            <div className={styles.muted}>{t('items', { count: order.itemCount })}</div>
          </>
        ),
      },
      {
        key: 'vendor',
        title: t('columns.vendor'),
        align: 'left',
        width: 120,
        render: (_, order) => {
          const submissions = submissionsVisible ? order.submissions : []
          const shipments = shipmentsVisible ? currentFulfillmentShipments(order) : []
          const providerLabel = (provider: string | null) =>
            trackingProviders.find(({ value }) => value === provider)?.label || provider || ''
          const bySubmission = new Map<string, { id: string; name: string }>()
          for (const sub of submissions) {
            if (sub.status === 'CANCELLED') continue
            bySubmission.set(sub.id, {
              id: sub.vendorExternalOrderId?.trim() || sub.vendorOrderCode?.trim() || '',
              name: sub.vendorName?.trim() || providerLabel(sub.provider),
            })
          }
          for (const shipment of shipments) {
            const vendor = bySubmission.get(shipment.vendorSubmissionId)
            bySubmission.set(shipment.vendorSubmissionId, {
              id: vendor?.id || shipment.vendorExternalOrderId?.trim() || '',
              name: vendor?.name || providerLabel(shipment.provider),
            })
          }
          const vendors = new Map(
            [...bySubmission.values()]
              .filter(({ id, name }) => id || name)
              .map((vendor) => [JSON.stringify([vendor.id, vendor.name]), vendor]),
          )

          const visibleSubmissionIds = new Set(submissions.map(({ id }) => id))
          const cancelledShipments = shipmentsVisible
            ? order.shipments.filter(
                ({ status, vendorSubmissionId, isCurrent }) =>
                  (status === 'CANCELLED' || isCurrent === false) &&
                  !visibleSubmissionIds.has(vendorSubmissionId),
              )
            : []
          const history = new Set(
            [
              ...submissions
                .filter(({ status }) => status === 'CANCELLED')
                .map(({ vendorName, provider, vendorExternalOrderId }) =>
                  [vendorName || providerLabel(provider), vendorExternalOrderId]
                    .filter(Boolean)
                    .join(' · '),
                ),
              ...cancelledShipments.map(({ provider, vendorExternalOrderId }) =>
                [providerLabel(provider), vendorExternalOrderId].filter(Boolean).join(' · '),
              ),
            ].filter(Boolean),
          )

          return (
            <>
              {vendors.size ? (
                <ul className={styles.trackingNumbers}>
                  {[...vendors].map(([key, { id, name }]) => (
                    <li key={key}>
                      {id && <CopyableOrderId value={id} />}
                      {name && <span className={styles.muted}>{name}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className={styles.muted}>{t('noData')}</span>
              )}
              {history.size > 0 && (
                <Popover
                  trigger="click"
                  title={t('vendorHistory')}
                  content={
                    <ul className={styles.detailList}>
                      {[...history].map((record) => (
                        <li key={record}>{record}</li>
                      ))}
                    </ul>
                  }
                >
                  <Button
                    className={styles.detailTrigger}
                    size="small"
                    type="link"
                    aria-label={t('vendorHistory')}
                  >
                    {t('history')}
                  </Button>
                </Popover>
              )}
            </>
          )
        },
      },
      {
        key: 'handoff',
        title: t('columns.handoff'),
        align: 'left',
        width: 132,
        render: (_, order) => {
          if (!submissionsVisible)
            return <span className={styles.muted}>{t('accessUnavailable')}</span>
          const active = order.submissions.filter(({ status }) => status !== 'CANCELLED')
          if (!active.length) return <span className={styles.muted}>{t('noData')}</span>

          const sent = active.filter(({ status }) => status === 'SUBMITTED').length
          const issues = active.filter(
            ({ status }) => status === 'FAILED' || status === 'NEEDS_REVIEW',
          )
          const errors = [
            ...new Set(
              issues.flatMap(({ failureDetails, failureReason }) =>
                failureDetails?.length
                  ? failureDetails.map(({ field, message, sku }) =>
                      [field ? `${field}: ${message}` : message, sku].filter(Boolean).join(' · '),
                    )
                  : failureReason?.trim()
                    ? [failureReason.trim()]
                    : [],
              ),
            ),
          ]
          const firstError = errors[0]
          const hasMoreErrors = errors.length > 1 || (firstError?.length ?? 0) > 56
          let badge = <StatusTag status="draft">{t('noData')}</StatusTag>
          if (sent === active.length) {
            badge = <StatusTag status="operational">{t('sent')}</StatusTag>
          } else if (issues.length) {
            badge = (
              <StatusTag status="critical">
                {t('handoffIssues', { count: issues.length })}
              </StatusTag>
            )
          } else if (active.some(({ status }) => status === 'SUBMITTING')) {
            badge = <StatusTag status="processing">{t('submitting')}</StatusTag>
          } else if (active.some(({ status }) => status === 'READY')) {
            badge = <StatusTag status="pending">{t('progress.READY')}</StatusTag>
          }
          return (
            <>
              {badge}
              {active.some((item) => item.awaitingPaymentAmount) && <AwaitingPaymentTag />}
              <div className={styles.muted}>{t('sentCount', { sent, total: active.length })}</div>
              {firstError &&
                (hasMoreErrors ? (
                  <>
                    <div className={styles.errorPreview}>{firstError}</div>
                    <Popover
                      trigger="click"
                      title={t('handoffErrorDetails')}
                      content={
                        <ul className={styles.detailList}>
                          {errors.map((error) => (
                            <li key={error}>{error}</li>
                          ))}
                        </ul>
                      }
                    >
                      <Button className={styles.detailTrigger} size="small" type="link">
                        {t('viewHandoffErrors')}
                      </Button>
                    </Popover>
                  </>
                ) : (
                  <div className={styles.handoffError}>{firstError}</div>
                ))}
            </>
          )
        },
      },
      {
        key: 'shipping',
        title: t('columns.shipping'),
        align: 'left',
        width: 126,
        render: (_, order) => {
          if (!shipmentsVisible)
            return <span className={styles.muted}>{t('accessUnavailable')}</span>
          const active = currentFulfillmentShipments(order)
          if (!active.length) return <span className={styles.muted}>{t('noData')}</span>

          const untracked = active.filter(({ trackingNumber }) => !trackingNumber?.trim()).length
          let badge = <StatusTag status="draft">{t('noData')}</StatusTag>
          if (active.every(({ status }) => status === 'DELIVERED')) {
            badge = <StatusTag status="operational">{t('progress.DELIVERED')}</StatusTag>
          } else if (active.some(({ status }) => status === 'EXCEPTION' || status === 'RETURNED')) {
            badge = <StatusTag status="critical">{t('shippingIssue')}</StatusTag>
          } else if (active.some(({ status }) => status === 'TRACKING_PENDING')) {
            const labelOnly = active.every(
              (item) =>
                item.status !== 'TRACKING_PENDING' ||
                (usesManualTracking(item) && item.trackingNumber?.trim()),
            )
            badge = (
              <StatusTag status="pending">
                {t(labelOnly ? 'manual.label' : 'progress.TRACKING_PENDING')}
              </StatusTag>
            )
          } else if (active.some(({ status }) => status === 'SHIPPED')) {
            badge = <StatusTag status="processing">{t('shipped')}</StatusTag>
          }
          return (
            <>
              {badge}
              {untracked ? (
                <div className={styles.muted}>
                  {t('withoutTrackingCount', { count: untracked })}
                </div>
              ) : null}
            </>
          )
        },
      },
      {
        key: 'tracking',
        title: t('columns.tracking'),
        align: 'left',
        width: 285,
        render: (_, order) => {
          if (!shipmentsVisible)
            return <span className={styles.muted}>{t('accessUnavailable')}</span>

          const tracked = currentFulfillmentShipments(order)
            .filter(({ trackingNumber }) => trackingNumber?.trim())
            .map((shipment) => {
              const parsed = shipment.amazonPreview
              const service = [
                parsed ? parsed.carrierCode : shipment.carrier,
                parsed ? parsed.shipMethod : shipment.vendorShipMethod,
              ]
                .filter(Boolean)
                .join(' · ')
              const date = parsed ? parsed.shipDate : shipment.vendorShipDate
              return {
                ...shipment,
                trackingNumber: parsed?.trackingNumber || shipment.trackingNumber?.trim() || '',
                service,
                date,
              }
            })
          if (!tracked.length) return <span className={styles.muted}>{t('noData')}</span>
          return (
            <ul className={styles.trackingNumbers}>
              {groupFulfillmentShipments(tracked).map((group) => (
                <li key={group[0].id}>
                  <Flex align="center" gap={8} wrap>
                    <CopyableTrackingNumber
                      className={styles.trackingCode}
                      value={group[0].trackingNumber}
                    />
                    {[...new Set(group.map(({ date }) => date))].map((date) => {
                      if (!date) return null
                      const estimated = group.every(
                        (item) => item.date !== date || item.amazonPreview?.shipDateEstimated,
                      )
                      return (
                        <time
                          key={date}
                          dateTime={date}
                          className={styles.muted}
                          title={estimated ? t('estimatedShipDate') : t('manual.dateShort')}
                        >
                          {estimated ? `≈ ${date}` : date}
                        </time>
                      )
                    })}
                  </Flex>
                  {[...new Set(group.map(({ service }) => service).filter(Boolean))].map(
                    (service) => (
                      <span key={service} className={styles.muted}>
                        {service}
                      </span>
                    ),
                  )}
                  {group.some((item) => item.awaitingVendorTracking) && (
                    <StatusTag status="processing">{t('manual.awaitingVendor')}</StatusTag>
                  )}
                  {group.some(
                    (item) =>
                      item.trackingChanged &&
                      ['PENDING', 'FAILED'].includes(
                        item.marketplaceConfirmationStatus ?? 'PENDING',
                      ),
                  ) && <StatusTag status="warning">{t('manual.trackingChanged')}</StatusTag>}
                </li>
              ))}
            </ul>
          )
        },
      },
      {
        key: 'lastTrackingCheckedAt',
        dataIndex: 'lastTrackingCheckedAt',
        title: t('columns.lastTrackingCheckedAt'),
        width: 132,
        onHeaderCell: () => ({ className: styles.dateColumn }),
        render: (value: string | null | undefined) =>
          shipmentsVisible ? (
            <FormattedDateTime
              value={value}
              format={value ? timestampFormat(value) : undefined}
              showTooltip
              className={styles.timestamp}
              showRelative={false}
              fallback={t('noData')}
            />
          ) : (
            <span className={styles.muted}>{t('accessUnavailable')}</span>
          ),
      },
    ]

    const canRecheckTracking = canWriteShipments && shipmentsVisible
    const canManageHandoff = canWriteSubmissions && submissionsVisible
    if (canManageHandoff || canRecheckTracking) {
      result.push({
        key: 'actions',
        title: t('columns.actions'),
        width: 112,
        render: (_, order) => {
          const scope = { scopeType: 'shop', scopeId: order.shopId }
          const eligible = (code: string) =>
            canManageHandoff &&
            can(code, canUseScopedPermission(account, 'VENDOR_SUBMISSIONS:WRITE', scope), scope)
          const submissions = canManageHandoff
            ? order.submissions.filter(
                ({ provider, vendorExternalOrderId, manual }) =>
                  !manual &&
                  (provider === 'BURGERPRINTS' || provider === 'BEEFUL') &&
                  !vendorExternalOrderId,
              )
            : []
          const ready = eligible('VENDOR_SUBMISSIONS:SUBMIT')
            ? submissions.find(({ status }) => status === 'READY')
            : undefined
          const failed = eligible('VENDOR_SUBMISSIONS:RETRY')
            ? submissions.find(({ status }) => status === 'FAILED')
            : undefined
          const active = order.submissions.filter(({ status }) => status !== 'CANCELLED')
          const target = active[0]
          const resend =
            eligible('VENDOR_SUBMISSIONS:SUBMIT') &&
            eligible('VENDOR_SUBMISSIONS:RETRY') &&
            order.itemCount === 1 &&
            active.length === 1 &&
            target.status === 'FAILED' &&
            (target.provider === 'MANGOTEE' ||
              target.provider === 'PRINTWAY' ||
              target.provider === 'BEEFUL' ||
              target.provider === 'TWINKLPRINT') &&
            !target.vendorExternalOrderId &&
            !target.vendorOrderCode &&
            !target.submittedAt &&
            !currentFulfillmentShipments(order).length
              ? target
              : undefined
          const submission =
            resend ?? (progress === 'READY' ? (ready ?? failed) : (failed ?? ready))
          const recheck = canRecheckTracking ? (
            <FulfillmentRecheckButton order={order} account={account} />
          ) : null
          const payment =
            eligible('VENDOR_SUBMISSIONS:PLACE') &&
            active.some((item) => item.awaitingPaymentAmount) ? (
              <TwinklprintPlaceButton rows={active} />
            ) : null

          const manualHandoff =
            eligible('VENDOR_SUBMISSIONS:MARK_SUBMITTED') &&
            active.some((item) => item.manual && item.status === 'READY')
          const manualTracking =
            canRecheckTracking &&
            order.shipments.some(canManageManualTracking) &&
            can(
              'SHIPMENTS:APPLY_MANUAL_TRACKING',
              canUseScopedPermission(account, 'SHIPMENTS:WRITE', scope),
              scope,
            )
          const manual = (manualHandoff || manualTracking) && (
            <ManualOrderActions order={order} handoff={manualHandoff} tracking={manualTracking} />
          )
          if (!submission && !payment && !manual) return recheck
          const handoff = submission && (
            <FulfillmentHandoffButton
              key={`${submission.id}:${submission.status}`}
              submission={submission}
              resend={Boolean(resend)}
              onReturnedReady={() => {
                if (progress !== 'SUBMISSION_FAILED') return
                setSearchParams((previous) => {
                  const next = new URLSearchParams(previous)
                  next.set('progress', 'READY')
                  next.delete('page')
                  if (order.externalOrderId) next.set('externalOrderId', order.externalOrderId)
                  return next
                })
              }}
            />
          )
          if (!recheck && !payment && !manual) return handoff
          return (
            <Space size={4} wrap>
              {manual}
              {payment}
              {handoff}
              {recheck}
            </Space>
          )
        },
      })
    }
    return result
  }, [
    account,
    can,
    canWriteShipments,
    canWriteSubmissions,
    progress,
    setSearchParams,
    shipmentsVisible,
    submissionsVisible,
    t,
    timestampFormat,
  ])

  const fulfillmentReturn = { fulfillmentSearch: searchParams.toString() }
  const workbenchActions = [
    ...(submissionsVisible
      ? [
          {
            key: 'handoff',
            label: (
              <Link to="/portal/vendor-submissions" state={fulfillmentReturn}>
                {t('vendorTools')}
              </Link>
            ),
          },
        ]
      : []),
    ...(shipmentsVisible || canWriteShipments
      ? [
          {
            key: 'shipments',
            label: (
              <Link to="/portal/shipments" state={fulfillmentReturn}>
                {t('shipmentTools')}
              </Link>
            ),
          },
        ]
      : []),
  ]
  const pagination = orders.data?.pagination

  return (
    <section className={styles.workbench}>
      {canViewOrders && <WorkspaceRefresh queries={[orders]} />}
      <PageHeader
        title={t('title')}
        actions={
          workbenchActions.length || canWriteShipments ? (
            <Flex gap={8} wrap align="center">
              {account &&
                canTrack &&
                can('SHIPMENTS:PREVIEW_TRACKING', true) &&
                shipmentsVisible &&
                (!params.shopId ||
                  can(
                    'SHIPMENTS:APPLY_MANUAL_TRACKING',
                    canUseScopedPermission(account, 'SHIPMENTS:WRITE', {
                      scopeType: 'shop',
                      scopeId: params.shopId,
                    }),
                    { scopeType: 'shop', scopeId: params.shopId },
                  )) && (
                  <ManualTrackingTools
                    key={account.account.id + ':' + searchParams.toString()}
                    account={account}
                    params={params}
                    canExport={submissionsVisible && can('SHIPMENTS:EXPORT', true)}
                  />
                )}
              {canBulk &&
              can('FULFILLMENT:READ_JOB', true) &&
              shipmentsVisible &&
              params.provider &&
              account ? (
                <FulfillmentTrackingRecheck
                  key={account.account.id + ':' + params.provider}
                  accountId={account.account.id}
                  params={params}
                />
              ) : null}
              {canSync ? (
                <Tooltip title={t('autoTracking')}>
                  <Button
                    aria-label={t('autoTracking')}
                    aria-haspopup="dialog"
                    icon={<SettingOutlined aria-hidden />}
                    onClick={() => setTrackingSyncOpen(true)}
                  />
                </Tooltip>
              ) : null}
              {workbenchActions.length ? (
                <Dropdown menu={{ items: workbenchActions }} trigger={['click']}>
                  <Tooltip title={t('moreActions')}>
                    <Button
                      aria-label={t('moreActions')}
                      aria-haspopup="menu"
                      icon={<EllipsisOutlined aria-hidden />}
                    />
                  </Tooltip>
                </Dropdown>
              ) : null}
            </Flex>
          ) : null
        }
      />
      <CoreDataTable<FulfillmentOrder>
        feedback={{ control: batch, query: orders }}
        className={styles.table}
        fillViewport
        viewportBottomGap={8}
        size="small"
        rowKey="orderId"
        rowClassName={styles.summary}
        toolbar={
          canViewOrders ? (
            <FulfillmentFilters
              params={params}
              progressOptions={visibleProgressOptions}
              canListShops={canListShops}
              batch={batch}
              batchMatched={orders.isPlaceholderData ? undefined : orders.data?.batchMatched}
              onSearchChange={onSearchChange}
              rows={orders.data?.items}
              onChange={updateFilters}
            />
          ) : undefined
        }
        columns={columns}
        serverSorting={{
          enabled: true,
          value: sort,
          columns: DATE_SORT_COLUMNS,
          onChange: (value) =>
            updateFilters({ sort: FULFILLMENT_SORTS.find((sort) => sort === value) }),
        }}
        dataSource={orders.data?.items}
        loading={orders.isLoading}
        emptyText={t('empty')}
        error={
          orders.isError ? (
            <FeedbackAlert
              type="error"
              title={t('unavailable')}
              action={<Button onClick={() => void orders.refetch()}>{common('retry')}</Button>}
            />
          ) : !canViewOrders ? (
            <FeedbackAlert type="info" title={t('accessUnavailable')} />
          ) : undefined
        }
        pagination={
          pagination && !orders.isError && canViewOrders
            ? {
                current: pagination.page,
                pageSize: pagination.limit,
                total: pagination.total,
                onChange: (page, limit) => {
                  setSearchParams((previous) => {
                    const next = new URLSearchParams(previous)
                    next.set('page', String(page))
                    next.set('limit', String(limit))
                    return next
                  })
                },
              }
            : false
        }
        paginationSummary={(total, [from, to]) => t('pagination', { from, to, total })}
      />
      {canSync ? (
        <FulfillmentTrackingSyncModal
          open={trackingSyncOpen}
          onClose={() => setTrackingSyncOpen(false)}
        />
      ) : null}
    </section>
  )
}

export default FulfillmentWorkbenchPage
