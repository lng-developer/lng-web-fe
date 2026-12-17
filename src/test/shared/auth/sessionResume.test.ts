import { afterEach, expect, it, vi } from 'vitest'
import {
  registerOrderSearch,
  sessionReturn,
  rememberSession,
  forgetSessionReturn,
  returningToOrders,
} from '@/shared/auth/sessionResume'

afterEach(() => {
  forgetSessionReturn()
  vi.useRealTimers()
})
it('restores the current orders query only for its account, without a token or batch in the URL', () => {
  const snapshot = {
    search: '',
    dateSelected: true,
    batch: { query: { field: 'orderId' as const, values: ['private'] }, previous: 'old' },
  }
  const unregister = registerOrderSearch(() => snapshot)
  rememberSession('a', { pathname: '/portal/orders', search: '?tab=SHIPPED&shopId=1' })
  unregister()
  expect(returningToOrders()).toBe(true)
  expect(sessionReturn('b')).toBeUndefined()
  expect(sessionReturn('a')).toMatchObject({
    path: '/portal/orders?tab=SHIPPED&shopId=1',
    orders: snapshot,
  })
  vi.useFakeTimers()
  vi.advanceTimersByTime(16 * 60_000)
  expect(sessionReturn('a')).toBeUndefined()
})
it('ignores public and external locations', () => {
  for (const pathname of [
    '/login',
    '//other.example',
    'https://other.example',
    '/reset-password',
  ]) {
    rememberSession('a', { pathname, search: '?secret=x' })
    expect(sessionReturn('a')).toBeUndefined()
  }
})
