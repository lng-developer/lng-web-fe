import type { OrderCase } from '@/features/portal/orders/api/orderApi'
export const caseA: OrderCase = {
  id: 'case-a',
  shopId: 'shop-1',
  orderExternalId: 'EXTERNAL-1',
  orderId: 'order-1',
  orderItemId: 'item-a',
  sku: 'SKU-A',
  blocking: true,
  status: 'OPEN',
  source: 'SYSTEM',
  caseType: 'ADDRESS',
  reasonCode: 'ADDRESS_INVALID',
  severity: 'HIGH',
  title: 'Address issue',
  description: null,
  allowedActions: ['COMMENT'],
}
export const caseB: OrderCase = {
  ...caseA,
  id: 'case-b',
  orderItemId: 'item-b',
  sku: 'SKU-B',
  blocking: false,
  reasonCode: 'TRACKING_DELAYED',
  caseType: 'SHIPMENT',
  shipmentId: 'shipment-b',
  title: 'Shipment issue',
  productCode: 'MUG-11',
}
export const page = (items: OrderCase[], total = items.length, current = 1) => ({
  items,
  pagination: { total, page: current, limit: 20 },
})
