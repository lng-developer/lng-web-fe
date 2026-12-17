import { useState } from 'react'
import { App } from 'antd'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import i18n from '@/shared/i18n/i18n'
import { SearchInput, useBatchSearch } from '@/shared/ui'
import { copyText } from '@/shared/ui/copyText'
import { parseBatchSearch } from '@/shared/ui/useBatchSearch'

vi.mock('@/shared/ui/copyText', () => ({ copyText: vi.fn(async () => true) }))

function Toolbar() {
  const [search, setSearch] = useState('old order')
  const batch = useBatchSearch({ search, onSearchChange: setSearch })
  return (
    <App>
      <SearchInput
        batch={batch}
        batchMatched={['A', 'C']}
        aria-label="Find"
        value={search}
        delay={0}
        onSearchChange={setSearch}
      />
      <button onClick={batch.selectDate}>Dates</button>
    </App>
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(cleanup)

it('preserves names and case while normalizing spreadsheet delimiters', () => {
  expect(
    parseBatchSearch('  Linh Nguyen \tA; a,A\r\n ; \n bad\u0000value\n' + 'x'.repeat(256)),
  ).toEqual({ values: ['Linh Nguyen', 'A', 'a'], duplicates: 1, invalid: 2 })
})

it('edits exact values, copies only missing input and restores the previous search', async () => {
  render(<Toolbar />)
  fireEvent.paste(screen.getByLabelText('Find'), {
    clipboardData: { getData: () => ' A\tB\nA; C,D' },
  })
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('4 unique · 1 duplicates · 0 invalid')).toBeVisible()
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
  expect(screen.getByRole('button', { name: 'View missing values' })).toHaveTextContent('2/4')
  fireEvent.click(screen.getByRole('button', { name: 'View missing values' }))
  expect(await screen.findByText('2 matched · 2 missing')).toBeVisible()
  expect(await screen.findByLabelText('Missing values')).toHaveValue('B\nD')
  fireEvent.click(screen.getByRole('button', { name: 'Copy missing values' }))
  await waitFor(() => expect(copyText).toHaveBeenCalledWith('B\nD'))
  fireEvent.click(screen.getByRole('button', { name: 'View missing values' }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit batch search' }))
  expect(await screen.findByLabelText('Search values')).toHaveValue('A\nB\nC\nD')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  fireEvent.click(screen.getByRole('button', { name: 'Clear batch search' }))
  expect(screen.getByLabelText('Find')).toHaveValue('old order')
})

it('limits unique values, blocks invalid data and resets the selected date on clear', async () => {
  render(<Toolbar />)
  expect(screen.getByText('All time')).toBeVisible()
  fireEvent.click(screen.getByText('Dates'))
  expect(screen.queryByText('All time')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Find'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'another' } })
  expect(screen.getByText('All time')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Batch search' }))
  const dialog = within(await screen.findByRole('dialog'))
  const values = dialog.getByLabelText('Search values')
  const apply = dialog.getByRole('button', { name: 'Apply' })
  const list = Array.from({ length: 1000 }, (_, i) => String(i)).join('\n')
  fireEvent.change(values, { target: { value: list + '\n0' } })
  expect(apply).toBeEnabled()
  fireEvent.change(values, { target: { value: list + '\n1000' } })
  expect(apply).toBeDisabled()
  fireEvent.change(values, { target: { value: 'A\n' + 'x'.repeat(256) } })
  expect(apply).toBeDisabled()
})

it('shows an inline matched total for a complete batch', async () => {
  render(<Toolbar />)
  fireEvent.paste(screen.getByLabelText('Find'), {
    clipboardData: { getData: () => 'A; C' },
  })
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
  expect(screen.getByText('2/2')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Edit batch search' })).toHaveTextContent('Order ID')
  expect(screen.queryByRole('button', { name: 'View missing values' })).toBeNull()
})
