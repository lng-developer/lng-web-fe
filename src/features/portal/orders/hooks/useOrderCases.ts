import { useQuery } from '@tanstack/react-query'
import { modalQueryOptions } from '@/shared/query/modalQuery'
import {
  getOrderCase,
  listOrderCases,
  queryOrderCases,
  type OrderCaseFilters,
  type OrderCase,
} from '../api/orderApi'
import { orderKeys } from '../api/orderKeys'

const options = {
  ...modalQueryOptions,
  retry: false,
  refetchOnMount: 'always',
  refetchOnWindowFocus: 'always',
} as const
export function useOrderCases(orderId: string, shopId: string | undefined, page: number) {
  return useQuery({
    ...options,
    queryKey: [...orderKeys.cases(orderId), { shopId, page, limit: 20 }],
    queryFn: () => listOrderCases(orderId, page, 20),
    enabled: Boolean(orderId),
  })
}
export function useCaseDetail(id: string | null) {
  return useQuery({
    ...options,
    queryKey: orderKeys.caseDetail(id ?? ''),
    queryFn: () => getOrderCase(id!),
    enabled: Boolean(id),
  })
}
export function matchesCase(item: OrderCase, orderId: string, shopId?: string) {
  return item.orderId === orderId && (!shopId || !item.shopId || item.shopId === shopId)
}

export function useCaseQueue(filters: OrderCaseFilters) {
  return useQuery({
    ...options,
    queryKey: orderKeys.caseQueue(filters),
    queryFn: () => queryOrderCases(filters),
    enabled: Boolean(filters.shopId),
  })
}
