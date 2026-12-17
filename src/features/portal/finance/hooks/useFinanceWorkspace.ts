import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useActionAccess } from '@/shared/auth/permissions'
import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
import {
  listFinanceFilterOptions,
  listFinanceSnapshots,
  type FinanceParams,
} from '../api/financeApi'
import { financeKeys } from '../api/financeKeys'

export const useFinanceWorkspace = (globalRead: boolean, queryParams: FinanceParams) => {
  const can = useActionAccess()
  const snapshots = useQuery({
    enabled: can('FINANCE_SNAPSHOTS:LIST', true),
    queryKey: financeKeys.snapshots(queryParams),
    queryFn: ({ signal }) => listFinanceSnapshots(queryParams, signal),
    retry: false,
  })

  const filterOptions = useQuery({
    enabled: can('FINANCE:LIST_FILTERS', true),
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
