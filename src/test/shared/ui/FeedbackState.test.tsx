import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { SessionExpiredPage } from '@/app/router/SessionExpiredPage'
import { ApiError } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'
import { SearchInput } from '@/shared/ui/SearchInput'
import { TableFeedback } from '@/shared/ui/TableFeedback'
import { useBatchSearch } from '@/shared/ui/useBatchSearch'
import { copyText } from '@/shared/ui/copyText'
import assets from '@/shared/ui/feedbackAssets.json'

vi.mock('@/shared/ui/copyText', () => ({ copyText: vi.fn(async () => true) }))
const refetch = vi.fn()
function Demo({
  filtered = false,
  error,
  loading = false,
}: {
  filtered?: boolean
  error?: Error
  loading?: boolean
}) {
  const [search, setSearch] = useState('A123')
  const [filter, setFilter] = useState(filtered)
  const control = useBatchSearch({ search, onSearchChange: setSearch })
  return (
    <App>
      <SearchInput
        aria-label="Find"
        delay={0}
        value={search}
        onSearchChange={setSearch}
        batch={control}
      />
      <TableFeedback
        control={control}
        query={{ refetch, error, isFetching: loading, data: { batchMatched: [] } }}
        filters={filter ? [{ label: 'Shipped', remove: () => setFilter(false) }] : []}
        removeFilters={() => setFilter(false)}
      >
        empty
      </TableFeedback>
    </App>
  )
}
beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})
afterEach(cleanup)
it('keeps the query when removing filters, focuses the editor and uses a local asset if the CDN fails', () => {
  const { container } = render(<Demo filtered />)
  expect(container.querySelector('img')).toHaveAttribute('src', assets.filters)
  fireEvent.click(screen.getByRole('button', { name: 'Remove Shipped' }))
  expect(screen.getByText(/No results for/)).toBeVisible()
  const image = container.querySelector('img')!
  fireEvent.error(image)
  expect(image).toHaveAttribute('src', '/assets/feedback/search.svg')
  fireEvent.click(screen.getByText('Edit search'))
  expect(screen.getByLabelText('Find')).toHaveFocus()
  expect(screen.getByLabelText('Find')).toHaveValue('A123')
  fireEvent.click(screen.getByText('Clear search'))
  expect(screen.getByText('empty')).toBeInTheDocument()
})
it('edits and copies all missing values including those beyond the preview', async () => {
  render(<Demo />)
  fireEvent.paste(screen.getByLabelText('Find'), { clipboardData: { getData: () => 'A;B;C;D;A' } })
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
  expect(screen.getByText('+ 1 more')).toBeVisible()
  fireEvent.click(screen.getByText('Copy missing values'))
  await waitFor(() => expect(copyText).toHaveBeenCalledWith('A\nB\nC\nD'))
  fireEvent.click(screen.getByText('Edit batch search'))
  expect(await screen.findByLabelText('Search values')).toHaveValue('A\nB\nC\nD')
})
it('distinguishes loading, server failure and forbidden from empty results', async () => {
  const { rerender } = render(<Demo loading />)
  expect(screen.queryByText(/No results/)).toBeNull()
  rerender(<Demo error={new ApiError('hidden', { status: 500, requestId: 'req-123' })} />)
  fireEvent.click(screen.getByText('Try again'))
  expect(refetch).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Copy request ID' }))
  await waitFor(() => expect(copyText).toHaveBeenCalledWith('req-123'))
  rerender(<Demo error={new ApiError('hidden', { status: 403 })} />)
  fireEvent.click(screen.getByText('Get access details'))
  expect(await screen.findByRole('dialog')).toHaveTextContent('403')
  expect(screen.queryByText(/No results/)).toBeNull()
})
it('offers real sign-in navigation for an expired session in Vietnamese', async () => {
  await i18n.changeLanguage('vi')
  render(
    <MemoryRouter initialEntries={['/401']}>
      <Routes>
        <Route path="/401" element={<SessionExpiredPage />} />
        <Route path="/login" element="login" />
      </Routes>
    </MemoryRouter>,
  )
  expect(screen.getByText('401')).toBeVisible()
  fireEvent.click(screen.getByText('Đăng nhập lại'))
  expect(await screen.findByText('login')).toBeVisible()
})
