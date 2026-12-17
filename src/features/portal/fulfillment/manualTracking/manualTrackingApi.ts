import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { vendorSubmissionKeys } from '@/features/portal/vendor-submissions/api/vendorSubmissionKeys'
import { TRANSFER_TIMEOUT_MS, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'
import { canUseScopedPermission, canActionAccess } from '@/shared/auth/permissions'
import i18n from '@/shared/i18n/i18n'

import {
  fulfillmentOrdersKey,
  listFulfillmentOrders,
  type FulfillmentOrdersParams,
} from '../api/fulfillmentApi'
import { currentFulfillmentShipments } from '../fulfillmentShipments'
import { parseTrackingRows, parseTrackingText, type TrackingRow } from './spreadsheet'

const path = '/api/shipments/manual-tracking'

export type Candidate = {
  id: string
  provider?: string | null
  externalOrderId: string | null
  vendorExternalOrderId: string | null
  orderItemId: string
  shopId: string
  vendorId: string | null
  vendorName: string | null
  sku: string | null
  trackingNumber: string | null
  updatedAt: string
  status: string
}
export type Match = { issue: string | null; candidates: Candidate[] }

export function useShippingServices(enabled = true) {
  return useQuery({
    queryKey: ['manual-tracking', 'services'],
    queryFn: async () =>
      unwrapResponse<{ services: Record<string, string> }>(await apiClient.get(path + '/options'))
        .services,
    enabled,
  })
}

export async function readTrackingFile(file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error('INVALID_SPREADSHEET')
  if (/\.(csv|tsv)$/i.test(file.name)) return parseTrackingText(await file.text())
  if (!/\.xlsx$/i.test(file.name)) throw new Error('INVALID_SPREADSHEET')
  const data = new FormData()
  data.append('file', file)
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importManualTracking'),
    run: async ({ onUploadProgress }) => {
      const { rows } = unwrapResponse<{ rows: string[][] }>(
        await apiClient.post(path + '/xlsx', data, {
          timeout: TRANSFER_TIMEOUT_MS,
          onUploadProgress,
        }),
      )
      return parseTrackingRows(rows)
    },
  })
}

export async function previewTracking(rows: TrackingRow[], shopId?: string) {
  return unwrapResponse<{ items: Match[] }>(
    await apiClient.post(path + '/preview', { rows, shopId }),
  ).items
}

export function markSubmitted(id: string, vendorExternalOrderId: string, note: string) {
  return apiClient.post('/api/vendor-submissions/' + id + '/mark-submitted', {
    manual: true,
    ...(vendorExternalOrderId && { vendorExternalOrderId }),
    ...(note && { note }),
  })
}

export function saveTracking(
  { id, updatedAt }: { id: string; updatedAt: string },
  {
    carrier,
    vendorShipMethod,
    trackingNumber,
    shipDate,
    note,
  }: Pick<TrackingRow, 'carrier' | 'vendorShipMethod' | 'trackingNumber' | 'shipDate' | 'note'>,
  { replace, reopenConfirmed }: { replace?: boolean; reopenConfirmed?: boolean } = {},
) {
  return apiClient.patch('/api/shipments/' + id + '/manual-tracking', {
    carrier,
    vendorShipMethod,
    trackingNumber,
    expectedUpdatedAt: updatedAt,
    ...(shipDate && { shipDate }),
    ...(note && { note }),
    ...(replace && { replace }),
    ...(reopenConfirmed && { reopenConfirmed }),
  })
}

export function useManualWrites(correction?: { orderId: string; orderItemId: string }) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (writes: { id: string; save: () => Promise<unknown> }[]) => {
      if (!writes.length) return new Map<string, string>()
      return trackActivity<Map<string, string>>({
        kind: 'batch',
        title: i18n.t('activity.saveManualTrackingBatch', { count: writes.length }),
        detail: i18n.t('activity.progressItems', { done: 0, total: writes.length }),
        doneDetail: (failures) =>
          i18n.t('activity.progressItems', {
            done: writes.length - failures.size,
            total: writes.length,
          }),
        run: async ({ setProgress }) => {
          const failures = new Map<string, string>()
          let completed = 0
          for (const { id, save } of writes) {
            try {
              await save()
            } catch (error) {
              failures.set(id, error instanceof Error ? error.message : '')
            }
            completed += 1
            setProgress(
              Math.round((completed / writes.length) * 100),
              i18n.t('activity.progressItems', { done: completed, total: writes.length }),
            )
          }
          return failures
        },
      })
    },
    onSuccess: async (failures) => {
      if (!correction || failures.size) return
      const { orderId, orderItemId } = correction
      await Promise.all(
        [orderKeys.timeline(orderId), orderKeys.timeline(orderId, orderItemId)].map((queryKey) =>
          client.invalidateQueries({ queryKey, refetchType: 'all' }),
        ),
      )
    },
    onSettled: () =>
      Promise.all(
        [fulfillmentOrdersKey, shipmentKeys.all, vendorSubmissionKeys.all, ['tracking-orders']].map(
          (queryKey) => client.invalidateQueries({ queryKey }),
        ),
      ),
  })
}

export async function pendingByVendor(params: FulfillmentOrdersParams, account: CurrentAccount) {
  return trackActivity({
    kind: 'export',
    title: i18n.t('activity.exportFulfillmentTracking'),
    run: async ({ setProgress }) => {
      const groups = new Map<string, { name: string; rows: TrackingRow[] }>()
      const seen = new Set<string>()
      for (let page = 1; ; page++) {
        const { items, pagination, access } = await listFulfillmentOrders(
          { ...params, page, limit: 100, progress: params.progress ?? 'TRACKING_PENDING' },
          undefined,
          true,
        )
        if (access?.shipments === false || access?.submissions === false) break
        for (const order of items) {
          if (
            !canActionAccess(
              account,
              'SHIPMENTS:APPLY_MANUAL_TRACKING',
              canUseScopedPermission(account, 'SHIPMENTS:WRITE', {
                scopeType: 'shop',
                scopeId: order.shopId,
              }),
              { scopeType: 'shop', scopeId: order.shopId },
            )
          )
            continue
          for (const ship of currentFulfillmentShipments(order)) {
            if (
              (params.provider && ship.provider !== params.provider) ||
              ship.status !== 'TRACKING_PENDING' ||
              ship.trackingNumber?.trim() ||
              seen.has(ship.id) ||
              ['SUBMITTED', 'CONFIRMED'].includes(ship.marketplaceConfirmationStatus ?? '')
            )
              continue
            const sub = order.submissions.find((item) => item.id === ship.vendorSubmissionId)
            if (
              sub?.status !== 'SUBMITTED' ||
              (sub.provider ?? 'MANUAL') !== ship.provider ||
              (ship.provider !== 'MANUAL' && !ship.vendorExternalOrderId?.trim()) ||
              (!order.externalOrderId && !ship.vendorExternalOrderId)
            )
              continue
            if (!sub.vendorId && (!ship.provider || ship.provider === 'MANUAL')) continue
            const name = sub.vendorName?.trim() || ship.provider || sub.vendorId
            if (!name) continue
            const vendor = sub.vendorId || `${ship.provider}:${name}`
            seen.add(ship.id)
            const group = groups.get(vendor) ?? { name, rows: [] }
            group.rows.push({
              externalOrderId: order.externalOrderId ?? '',
              vendorExternalOrderId: ship.vendorExternalOrderId ?? '',
              carrier: '',
              vendorShipMethod: '',
              trackingNumber: '',
              shipDate: '',
            })
            groups.set(vendor, group)
          }
        }
        if (pagination.total > 0) {
          const scanned = Math.min(page * pagination.limit, pagination.total)
          setProgress(
            Math.min(99, Math.round((scanned / pagination.total) * 100)),
            i18n.t('activity.progressItems', { done: scanned, total: pagination.total }),
          )
        }
        if (!items.length || page * pagination.limit >= pagination.total) break
      }
      return groups
    },
  })
}
