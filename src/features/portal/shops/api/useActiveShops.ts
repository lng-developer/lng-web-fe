import { useQuery } from '@tanstack/react-query'

import { listAllActiveShops } from './loadActiveShops'
import { shopKeys } from './shopKeys'

export function useActiveShops(enabled = true) {
  return useQuery({
    queryKey: shopKeys.allActive(),
    queryFn: listAllActiveShops,
    staleTime: 5 * 60_000,
    retry: false,
    enabled,
    select: (data) => (enabled ? data : undefined),
  })
}
