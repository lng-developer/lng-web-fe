import { useActionAccess } from '@/shared/auth/permissions'
import { useQuery } from '@tanstack/react-query'

import { listCashFlow, type CashFlowQuery } from '../api/financeApi'

export const useCashFlow = (query: CashFlowQuery) => {
  const can = useActionAccess()
  return useQuery({
    enabled: can('CASH_FLOW:READ', true),
    queryKey: ['finance', 'cash-flow', query],
    queryFn: ({ signal }) => listCashFlow(query, signal),
  })
}
