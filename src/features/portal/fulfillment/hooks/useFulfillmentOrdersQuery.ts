import { useQuery, useQueryClient } from '@tanstack/react-query'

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
  const client = useQueryClient()
  const queryKey = [...fulfillmentOrdersKey, accountId, params] as const
  return useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      listFulfillmentOrders(params, signal, client.getQueryState(queryKey)?.isInvalidated),
    enabled,
    retry: false,
    staleTime: 0,
  })
}
