import type { Shipment } from '@/features/portal/shipments/api/shipmentApi'

import type { FulfillmentOrder } from './api/fulfillmentApi'

export const trackingProviders = [
  { value: 'LNG_GROUP', label: 'LNG Group' },
  { value: 'MERCHIZE', label: 'Merchize' },
  { value: 'PRINTWAY', label: 'Printway' },
  { value: 'LENFUL', label: 'Lenful' },
  { value: 'MERCHFOX', label: 'MerchFox' },
  { value: 'MANGOTEE', label: 'MangoTee' },
  { value: 'TWINKLPRINT', label: 'TwinklPrint' },
  { value: 'BEEFUL', label: 'BeeFul' },
  { value: 'BURGERPRINTS', label: 'BurgerPrints' },
]

const recheckableStatuses = new Set(['TRACKING_PENDING', 'SHIPPED', 'EXCEPTION'])

export function usesManualTracking(
  shipment: Pick<Shipment, 'provider' | 'awaitingVendorTracking'>,
) {
  return shipment.provider === 'MANUAL' || shipment.awaitingVendorTracking === true
}

export function isVendorRecheckLocked(
  shipment: Pick<Shipment, 'provider' | 'awaitingVendorTracking' | 'marketplaceConfirmationStatus'>,
) {
  return (
    shipment.provider === 'MANUAL' ||
    (shipment.awaitingVendorTracking && shipment.marketplaceConfirmationStatus === 'SUBMITTED')
  )
}

export function canRecheckShipment(shipment: FulfillmentOrder['shipments'][number]) {
  return (
    shipment.vendorSubmissionId &&
    !isVendorRecheckLocked(shipment) &&
    recheckableStatuses.has(shipment.status) &&
    trackingProviders.some(({ value }) => value === shipment.provider)
  )
}

export function canManageManualTracking(shipment: FulfillmentOrder['shipments'][number]) {
  if (!shipment.updatedAt || shipment.marketplaceConfirmationStatus === 'SUBMITTED') return false
  if (usesManualTracking(shipment)) {
    return shipment.status === 'TRACKING_PENDING' || shipment.status === 'SHIPPED'
  }
  return (
    shipment.status === 'TRACKING_PENDING' &&
    !shipment.trackingNumber &&
    !!shipment.vendorExternalOrderId?.trim() &&
    shipment.marketplaceConfirmationStatus !== 'CONFIRMED' &&
    !!canRecheckShipment(shipment)
  )
}

export function currentFulfillmentShipments({ shipments, submissions }: FulfillmentOrder) {
  const cancelledSubmissions = new Set(
    submissions.filter(({ status }) => status === 'CANCELLED').map(({ id }) => id),
  )
  return shipments.filter(
    ({ status, vendorSubmissionId, isCurrent }) =>
      status !== 'CANCELLED' &&
      isCurrent !== false &&
      !cancelledSubmissions.has(vendorSubmissionId),
  )
}

export function groupFulfillmentShipments<
  T extends Pick<Shipment, 'trackingNumber' | 'provider' | 'status'>,
>(shipments: readonly T[]) {
  const groups: T[][] = []
  const byTracking = new Map<string, T[]>()

  for (const shipment of shipments) {
    const tracking = shipment.trackingNumber?.trim()
    if (!tracking) {
      groups.push([shipment])
      continue
    }

    const key = JSON.stringify([shipment.provider, tracking, shipment.status === 'CANCELLED'])
    const existing = byTracking.get(key)
    if (existing) {
      existing.push(shipment)
    } else {
      const group = [shipment]
      byTracking.set(key, group)
      groups.push(group)
    }
  }

  return groups
}
