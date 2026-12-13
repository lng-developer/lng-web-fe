import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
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

  const shops = useActiveShops(globalRead)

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
