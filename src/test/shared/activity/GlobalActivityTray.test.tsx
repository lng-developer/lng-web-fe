import { MemoryRouter, useLocation } from 'react-router-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GlobalActivityTray, useActivityStore } from '@/shared/activity'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location-probe">{location.pathname}</div>
}

function renderTray(initialEntry = '/portal/orders') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <GlobalActivityTray />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('GlobalActivityTray', () => {
  beforeEach(() => {
    useActivityStore.getState().resetAll()
  })

  afterEach(() => {
    useActivityStore.getState().resetAll()
  })

  it('renders nothing when there are no tasks', () => {
    const { container } = renderTray()
    expect(container.querySelector('aside')).toBeNull()
  })

  it('renders determinate and indeterminate progress bars, collapses, and clears finished tasks', () => {
    renderTray()

    act(() => {
      useActivityStore.getState().startTask({
        id: 'exp-1',
        kind: 'export',
        title: 'Export PSD Tasks',
        percent: 64,
        detail: '640 KB / 1.0 MB',
      })
      useActivityStore.getState().startTask({
        id: 'exp-2',
        kind: 'export',
        title: 'Export Orders CSV',
        percent: null,
        detail: 'Downloading 200 KB…',
      })
    })

    const progressbars = screen.getAllByRole('progressbar')
    expect(progressbars).toHaveLength(2)
    expect(screen.getByRole('progressbar', { name: 'Export PSD Tasks' })).toHaveAttribute(
      'aria-valuenow',
      '64',
    )
    expect(screen.getByRole('progressbar', { name: 'Export Orders CSV' })).not.toHaveAttribute(
      'aria-valuenow',
    )

    const collapseBtn = screen.getByRole('button', { name: /collapse|thu gọn/i })
    fireEvent.click(collapseBtn)
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0)

    const expandBtn = screen.getByRole('button', { name: /expand|mở rộng/i })
    fireEvent.click(expandBtn)
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)

    act(() => {
      useActivityStore.getState().completeTask('exp-1', 'Downloaded (1.0 MB)', 0)
    })

    fireEvent.click(screen.getByRole('button', { name: /clear|xóa xong/i }))
    expect(screen.getAllByRole('progressbar')).toHaveLength(1)
    expect(screen.getByRole('progressbar', { name: 'Export Orders CSV' })).toBeInTheDocument()
  })

  it('invokes retry callback on failed tasks and navigates via route link', () => {
    const onRetry = vi.fn()
    renderTray('/portal/orders')

    act(() => {
      useActivityStore.getState().startTask({
        id: 'err-1',
        kind: 'export',
        title: 'Export Failed Task',
      })
      useActivityStore.getState().failTask('err-1', 'Server 500', onRetry)

      useActivityStore.getState().startTask({
        id: 'job-1',
        kind: 'import',
        title: 'Import Orders',
        percent: 40,
        routeTo: '/portal/integrations',
      })
    })

    fireEvent.click(screen.getByRole('button', { name: /view details|xem chi tiết/i }))
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/portal/integrations')

    fireEvent.click(screen.getByRole('button', { name: /retry|thử lại/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('progressbar', { name: 'Export Failed Task' })).toBeNull()
  })

  it('allows dismissing running polled tasks and scopes aria-live to header heading', () => {
    const { container } = renderTray()

    act(() => {
      useActivityStore.getState().startTask({
        id: 'polled-1',
        kind: 'batch',
        title: 'Background Sync',
        percent: 20,
        dismissible: true,
      })
    })

    expect(container.querySelector('aside')).not.toHaveAttribute('aria-live')
    const dismissBtn = screen.getByRole('button', { name: /Background Sync/i })
    fireEvent.click(dismissBtn)
    expect(useActivityStore.getState().tasks).toHaveLength(0)
  })
})
