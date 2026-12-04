import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import {
  listFinanceFilterOptions,
  listFinanceSnapshots,
  type FinanceParams,
} from '../api/financeApi'
import { financeKeys } from '../api/financeKeys'

export const useFinanceWorkspace = (globalRead: boolean, queryParams: FinanceParams) => {
  const snapshots = useQuery({
    queryKey: financeKeys.snapshots(queryParams),
    queryFn: ({ signal }) => listFinanceSnapshots(queryParams, signal),
    retry: false,
  })

  const filterOptions = useQuery({
    queryKey: financeKeys.filterOptions(),
    queryFn: listFinanceFilterOptions,
    retry: false,
  })

  const shopParams = useMemo(() => ({ page: 1, limit: 100, status: 'ACTIVE' as const }), [])
  const shops = useQuery({
    queryKey: shopKeys.list(shopParams),
    queryFn: () => listShops(shopParams),
    enabled: globalRead,
    retry: false,
  })

  const shopNameById = useMemo(
    () => new Map((shops.data?.items || []).map((shop) => [shop.id, shop.name])),
    [shops.data?.items],
  )

  return {
    snapshots,
    filterOptions,
    shops,
    shopNameById,
  }
}
