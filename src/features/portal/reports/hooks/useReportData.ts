import { useActionAccess } from '@/shared/auth/permissions'
import { useMutation, useQuery } from '@tanstack/react-query'

import {
  exportReportCsv,
  getReportFilterOptions,
  listAdsDaily,
  listAdsSellerDaily,
  listChannelPerformance,
  listFinanceBySeller,
  listFinanceByTeam,
  listFinanceCoverage,
  listFinanceDaily,
  listFinanceSellerDaily,
  type ReportFilters,
} from '../api/reportApi'

export type TabKey =
  | 'overview'
  | 'sales'
  | 'operations'
  | 'order-cost'
  | 'finance-daily'
  | 'ads-employee'
  | 'sales-profit'
export type ProfitabilityView = 'summary' | 'daily'

export interface UseReportDataParams {
  filters: ReportFilters
  activeTab: TabKey
  profitabilityView: ProfitabilityView
  operationalScope: boolean
}

export function useReportCsv(filters: ReportFilters) {
  return useMutation({
    mutationFn: () => exportReportCsv(filters),
    onSuccess: (result) => {
      const url = URL.createObjectURL(result)
      const link = document.createElement('a')
      link.href = url
      link.download = 'reports.csv'
      link.click()
      URL.revokeObjectURL(url)
    },
  })
}

export const useReportData = ({
  filters,
  activeTab,
  profitabilityView,
  operationalScope,
}: UseReportDataParams) => {
  const can = useActionAccess()
  const options = useQuery({
    enabled: can('REPORTS:LIST_FILTERS', true),
    queryKey: ['reports', 'filter-options'],
    queryFn: ({ signal }) => getReportFilterOptions(signal),
  })

  const sellers = useQuery({
    queryKey: ['reports', 'sellers', filters],
    queryFn: ({ signal }) => listFinanceBySeller(filters, signal),
    enabled:
      can('REPORTS:READ_SELLER', true) &&
      activeTab === 'overview' &&
      profitabilityView === 'summary',
  })

  const coverage = useQuery({
    queryKey: ['reports', 'coverage', filters],
    queryFn: ({ signal }) => listFinanceCoverage(filters, signal),
    enabled: can('REPORTS:READ_COVERAGE', true) && activeTab === 'overview',
  })

  const financeDaily = useQuery({
    queryKey: ['reports', 'finance-daily', filters],
    queryFn: ({ signal }) => listFinanceDaily(filters, signal),
    enabled: activeTab === 'finance-daily' && can('REPORTS:READ_DAILY', false),
  })

  const sellerDaily = useQuery({
    queryKey: ['reports', 'seller-daily', filters],
    queryFn: ({ signal }) => listFinanceSellerDaily(filters, signal),
    enabled:
      can('REPORTS:READ_SELLER_DAILY', true) &&
      ((activeTab === 'overview' && profitabilityView === 'daily') || activeTab === 'sales-profit'),
  })

  const adsSellerDaily = useQuery({
    queryKey: ['reports', 'ads-seller-daily', filters],
    queryFn: ({ signal }) => listAdsSellerDaily(filters, signal),
    enabled: can('REPORTS:READ_ADS_SELLER_DAILY', true) && activeTab === 'ads-employee',
  })

  const teams = useQuery({
    queryKey: ['reports', 'teams', filters],
    queryFn: ({ signal }) => listFinanceByTeam(filters, signal),
    enabled: can('REPORTS:READ_TEAM', true) && activeTab === 'operations',
  })

  const channels = useQuery({
    queryKey: ['reports', 'channels', filters],
    queryFn: ({ signal }) => listChannelPerformance(filters, signal),
    enabled: can('REPORTS:READ_ADS_CHANNEL', true) && activeTab === 'sales' && operationalScope,
  })

  const adsDaily = useQuery({
    queryKey: ['reports', 'ads-daily', filters],
    queryFn: ({ signal }) => listAdsDaily(filters, signal),
    enabled: can('REPORTS:READ_ADS_DAILY', true) && activeTab === 'sales' && operationalScope,
  })

  const exportCsv = useReportCsv(filters)

  return {
    options,
    sellers,
    coverage,
    financeDaily,
    sellerDaily,
    adsSellerDaily,
    teams,
    channels,
    adsDaily,
    exportCsv,
  }
}
