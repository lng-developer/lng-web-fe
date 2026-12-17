import { useCallback, useMemo, useState } from 'react'

const fields = ['orderId', 'sku', 'asin', 'listingId', 'tracking', 'customer', 'vendor'] as const
export type BatchSearchField = (typeof fields)[number]
export type BatchSearch = { field: BatchSearchField; values: string[] }
export type BatchSearchControl = ReturnType<typeof useBatchSearch>

export const BATCH_LIMIT = 1000
export const VALUE_LIMIT = 255

export function parseBatchSearch(text: string) {
  const values = new Set<string>()
  let duplicates = 0
  let invalid = 0
  for (const token of text.split(/[\r\n,;\t]+/)) {
    const value = token.trim()
    if (!value) continue
    if (value.length > VALUE_LIMIT || /\p{Cc}/u.test(value)) invalid++
    else if (values.has(value)) duplicates++
    else values.add(value)
  }
  return { values: Array.from(values), duplicates, invalid }
}

export function useSearchDates(active: boolean) {
  const [dateSelected, setDateSelected] = useState(false)
  if (!active && dateSelected) setDateSelected(false)
  const selectDate = useCallback(() => setDateSelected(true), [])
  const resetDate = useCallback(() => setDateSelected(false), [])
  return { allTime: active && !dateSelected, selectDate, resetDate }
}

export function useBatchSearch({
  search,
  onSearchChange,
  hasDateFilter = true,
  hasAdditionalSearch = false,
  fields: allowedFields = fields,
}: {
  search: string
  onSearchChange: (value: string) => void
  hasDateFilter?: boolean
  hasAdditionalSearch?: boolean
  fields?: readonly BatchSearchField[]
}) {
  const [batch, setBatch] = useState<{ query: BatchSearch; previous: string }>()
  const { allTime, selectDate, resetDate } = useSearchDates(
    hasDateFilter && Boolean(batch || search.trim() || hasAdditionalSearch),
  )
  const clear = useCallback(() => {
    setBatch(undefined)
    resetDate()
  }, [resetDate])
  const params = useMemo(() => (batch ? { batchSearch: batch.query } : {}), [batch])

  return {
    params,
    fields: allowedFields,
    allTime,
    selectDate,
    clear,
    apply(query: BatchSearch) {
      setBatch({ query, previous: batch?.previous ?? search })
      onSearchChange('')
    },
    restore() {
      setBatch(undefined)
      onSearchChange(batch?.previous ?? '')
    },
  }
}
