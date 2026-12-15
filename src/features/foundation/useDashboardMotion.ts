import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
function subscribe(listener: () => void) {
  motion.addEventListener('change', listener)
  return () => motion.removeEventListener('change', listener)
}
export function useDashboardMotion() {
  return useSyncExternalStore(subscribe, () => motion.matches)
}

// Keep the last painted amount, even if another result arrives mid-transition.
export function useDashboardNumber(value: number | null) {
  const animate = useDashboardMotion()
  const [display, setDisplay] = useState<number | null>(animate && value != null ? 0 : value)
  const current = useRef(display)
  const initialized = useRef(false)
  // Missing data and reduced motion are hard cuts. Never resume a stale frame.
  if ((!animate || value == null) && display !== value) setDisplay(value)
  if (animate && value != null && display == null) setDisplay(0)
  useLayoutEffect(() => {
    const start = current.current ?? 0
    const duration = initialized.current ? 250 : 500
    if (!animate || value == null || start === value) {
      current.current = value
      initialized.current = value != null
      return
    }
    const end = value
    const since = performance.now()
    let frame: number
    function tick(now: number) {
      initialized.current = true
      const progress = Math.max(0, Math.min(1, (now - since) / duration))
      current.current = progress === 1 ? end : start + (end - start) * (1 - (1 - progress) ** 3)
      setDisplay(current.current)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [animate, value])
  return display
}
