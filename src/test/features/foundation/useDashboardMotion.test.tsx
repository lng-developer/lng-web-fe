import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('counts from the last painted amount, respects missing values and stops on reduced motion', async () => {
  vi.useFakeTimers()
  const media = Object.assign(window.matchMedia(''), { matches: true })
  const change = new EventTarget()
  media.addEventListener = change.addEventListener.bind(change)
  media.removeEventListener = change.removeEventListener.bind(change)
  vi.spyOn(window, 'matchMedia').mockReturnValue(media)
  const { useDashboardNumber } = await import('@/features/foundation/useDashboardMotion')
  const { result, rerender, unmount } = renderHook((n: number | null) => useDashboardNumber(n), {
    initialProps: 100 as number | null,
  })
  const advance = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  expect(result.current).toBe(0)
  advance(240)
  expect(result.current).toBeGreaterThan(0)
  expect(result.current).toBeLessThan(100)
  advance(300)
  expect(result.current).toBe(100)
  rerender(-12.34)
  expect(result.current).toBe(100)
  advance(270)
  expect(result.current).toBe(-12.34)
  rerender(null)
  expect(result.current).toBeNull()
  rerender(0)
  expect(result.current).toBe(0)
  rerender(200)
  advance(60)
  const painted = result.current
  rerender(300)
  expect(result.current).toBe(painted)
  act(() => {
    media.matches = false
    change.dispatchEvent(new Event('change'))
  })
  expect(result.current).toBe(300)
  rerender(-3)
  expect(result.current).toBe(-3)
  act(() => {
    media.matches = true
    change.dispatchEvent(new Event('change'))
  })
  expect(result.current).toBe(-3)
  unmount()
})
