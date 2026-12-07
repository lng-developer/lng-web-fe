import { useQuery } from '@tanstack/react-query'

import {
  type FulfillmentOrdersParams,
  fulfillmentOrdersKey,
  listFulfillmentOrders,
} from '../api/fulfillmentApi'

export function useFulfillmentOrdersQuery(
  params: FulfillmentOrdersParams,
  accountId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...fulfillmentOrdersKey, accountId, params],
    queryFn: ({ signal }) => listFulfillmentOrders(params, signal),
    enabled,
    retry: false,
    staleTime: 0,
  })
}
