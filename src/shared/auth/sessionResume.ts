import type { BatchSearch } from '@/shared/ui/useBatchSearch'

export type OrderSearchSnapshot = {
  search: string
  batch?: { query: BatchSearch; previous: string }
  dateSelected: boolean
}

// Keep pasted identifiers in this document only, never in the URL or browser storage.
let readOrders: (() => OrderSearchSnapshot) | undefined
let pending:
  | { accountId: string; path: string; orders?: OrderSearchSnapshot; expires: number }
  | undefined

export function registerOrderSearch(read: () => OrderSearchSnapshot) {
  readOrders = read
  return () => {
    if (readOrders === read) readOrders = undefined
  }
}

export function rememberSession(
  accountId: string,
  location: Pick<Location, 'pathname' | 'search'>,
) {
  const { pathname, search } = location
  if (!/^\/(portal|system|auth|organization|hr)\//.test(pathname)) return
  pending = {
    accountId,
    path: pathname + search,
    orders: pathname === '/portal/orders' ? readOrders?.() : undefined,
    expires: Date.now() + 15 * 60_000,
  }
}

export function sessionReturn(accountId?: string) {
  if (!pending || pending.expires <= Date.now() || pending.accountId !== accountId) return
  return pending
}

export function forgetSessionReturn() {
  pending = undefined
}
export function returningToOrders() {
  return Boolean(pending?.orders && pending.expires > Date.now())
}
