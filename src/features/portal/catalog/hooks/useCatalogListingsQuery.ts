import { useMemo } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { useActionAccess } from '@/shared/auth/permissions'
import { useDebouncedValue } from '@/shared/ui'

import {
  type CatalogListParams,
  type CatalogSummaryParams,
  getListingOptions,
  getListingSummary,
  listListingRows,
} from '../api/catalogApi'
import { catalogKeys } from '../api/catalogKeys'

export interface UseCatalogListingsQueryParams {
  page: number
  pageSize: number
  search: string
  shopId?: string
  salesChannelCode?: string
  qcStatus?: string
  psdState?: 'missing' | 'ready'
  sort?: string
}

export function useCatalogListingsQuery({
  page,
  pageSize,
  search,
  shopId,
  salesChannelCode,
  qcStatus,
  psdState,
  sort,
}: UseCatalogListingsQueryParams) {
  const debouncedSearch = useDebouncedValue(search, 250)

  const params = useMemo<CatalogListParams>(
    () => ({
      page,
      limit: pageSize,
      search: debouncedSearch || undefined,
      shopId,
      salesChannelCode,
      qcStatus,
      psdState,
      sort,
    }),
    [page, pageSize, debouncedSearch, shopId, salesChannelCode, qcStatus, psdState, sort],
  )

  const summaryParams = useMemo<CatalogSummaryParams>(
    () => ({
      search: params.search,
      shopId,
      salesChannelCode,
    }),
    [params.search, shopId, salesChannelCode],
  )

  const can = useActionAccess()
  const options = useQuery({
    enabled: can('LISTINGS:LOOKUP', true),
    queryKey: catalogKeys.options(),
    queryFn: getListingOptions,
    retry: false,
  })

  const listings = useQuery({
    queryKey: [...catalogKeys.list(params), 'table'],
    queryFn: () => listListingRows(params),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const summary = useQuery({
    enabled: can('LISTINGS:READ_SUMMARY', true),
    queryKey: catalogKeys.summary(summaryParams),
    queryFn: () => getListingSummary(summaryParams),
    retry: false,
  })

  return {
    debouncedSearch,
    params,
    summaryParams,
    options,
    listings,
    summary,
  }
}
