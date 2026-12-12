import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { CommonTablePagination } from '@/app/common/TablePagination'
import i18n from '@/shared/i18n/i18n'

describe('CommonTablePagination', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('uses ten rows per page by default and navigates to the entered page', () => {
    const onChange = vi.fn()

    render(
      <AppProviders>
        <CommonTablePagination
          pagination={{ current: 1, total: 100, showQuickJumper: true, onChange }}
        />
      </AppProviders>,
    )

    expect(screen.getByText('Showing 1 to 10 of 100 entries')).toBeVisible()
    const jumpInput = screen.getByRole('spinbutton', { name: 'Jump to page' })
    fireEvent.change(jumpInput, { target: { value: '6' } })
    fireEvent.keyDown(jumpInput, { key: 'Enter', code: 'Enter' })

    expect(onChange).toHaveBeenCalledWith(6, 10)
  })

  it('keeps the jump value in sync when the current page changes externally', () => {
    const onChange = vi.fn()
    const view = render(
      <AppProviders>
        <CommonTablePagination
          pagination={{ current: 1, pageSize: 20, total: 100, showQuickJumper: true, onChange }}
        />
      </AppProviders>,
    )

    view.rerender(
      <AppProviders>
        <CommonTablePagination
          pagination={{ current: 4, pageSize: 20, total: 100, showQuickJumper: true, onChange }}
        />
      </AppProviders>,
    )

    expect(screen.getByRole('spinbutton', { name: 'Jump to page' })).toHaveValue('4')
    expect(screen.getByText('Showing 61 to 80 of 100 entries')).toBeVisible()
  })

  it('limits a client-side table to ten rows on its first page', () => {
    render(
      <AppProviders>
        <CoreDataTable
          rowKey="id"
          columns={[{ title: 'Name', dataIndex: 'name' }]}
          dataSource={Array.from({ length: 12 }, (_, index) => ({
            id: index + 1,
            name: `Entry ${index + 1}`,
          }))}
        />
      </AppProviders>,
    )

    expect(screen.getByText('Entry 10')).toBeVisible()
    expect(screen.queryByText('Entry 11')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    expect(screen.getByText('Entry 12')).toBeVisible()
    expect(screen.queryByText('Entry 10')).not.toBeInTheDocument()
  })
})
