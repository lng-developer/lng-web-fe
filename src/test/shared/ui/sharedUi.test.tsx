import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useState } from 'react'
import { DeleteOutlined, UserOutlined } from '@ant-design/icons'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import i18n from '@/shared/i18n/i18n'
import {
  BarChart,
  BulkActionBar,
  CommandPalette,
  ConfirmDangerModal,
  DateTimePicker,
  DetailDrawer,
  EmptyState,
  FeedbackAlert,
  FileUpload,
  FilterBar,
  FormActions,
  LoadingState,
  MetricCard,
  PageHeader,
  PermissionGate,
  SearchInput,
  StatusTag,
  TableFooter,
  TableRowActions,
} from '@/shared/ui'
import { serializeDateTimeValue } from '@/shared/ui/dateTimeValue'

const sharedUiStyles = readFileSync(
  join(process.cwd(), 'src', 'shared', 'ui', 'sharedUi.module.scss'),
  'utf8',
)

describe('shared UI', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the actions menu only when secondary actions are available', async () => {
    const download = vi.fn()
    const view = render(
      <TableRowActions more={[{ key: 'download', label: 'Download', onClick: download }]}>
        <button type="button">Preview</button>
      </TableRowActions>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Download' }))
    expect(download).toHaveBeenCalledOnce()
    view.rerender(<TableRowActions more={[]}>Preview</TableRowActions>)
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()
  })

  it('reports controlled changes synchronously when the query owns the delay', () => {
    vi.useFakeTimers()
    const onSearchChange = vi.fn()
    const view = render(
      <SearchInput aria-label="Tasks" value="" delay={0} onSearchChange={onSearchChange} />,
    )
    fireEvent.change(screen.getByLabelText('Tasks'), { target: { value: 'A1' } })
    expect(onSearchChange).toHaveBeenCalledExactlyOnceWith('A1')
    view.rerender(
      <SearchInput aria-label="Tasks" value="A1" delay={0} onSearchChange={onSearchChange} />,
    )
    expect(screen.getByLabelText('Tasks')).toHaveValue('A1')
    act(() => vi.advanceTimersByTime(300))
    expect(onSearchChange).toHaveBeenCalledTimes(1)
  })

  it('updates the search field immediately and debounces expensive consumers', () => {
    vi.useFakeTimers()
    const onSearchChange = vi.fn()
    render(<SearchInput aria-label="Search staff" delay={200} onSearchChange={onSearchChange} />)

    fireEvent.change(screen.getByLabelText('Search staff'), { target: { value: 'J2501' } })

    expect(screen.getByLabelText('Search staff')).toHaveValue('J2501')
    expect(onSearchChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(200))
    expect(onSearchChange).toHaveBeenCalledWith('J2501')
  })

  it('does not restart debounce when the parent recreates its callback', () => {
    vi.useFakeTimers()
    const first = vi.fn()
    const latest = vi.fn()
    const view = render(<SearchInput aria-label="Search" delay={200} onSearchChange={first} />)

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'ORDER-1' } })
    act(() => vi.advanceTimersByTime(100))
    view.rerender(<SearchInput aria-label="Search" delay={200} onSearchChange={latest} />)
    act(() => vi.advanceTimersByTime(100))

    expect(latest).toHaveBeenCalledWith('ORDER-1')
  })

  it('renders date, time, and datetime values in their own formats', () => {
    render(
      <>
        <DateTimePicker aria-label="Date" mode="date" value="2026-07-31" />
        <DateTimePicker aria-label="Time" mode="time" value="13:45:00" />
        <DateTimePicker aria-label="Date time" mode="datetime" value="2026-07-31T13:45:00" />
      </>,
    )

    expect(screen.getByLabelText('Date')).toHaveValue('31/07/2026')
    expect(screen.getByLabelText('Time')).toHaveValue('13:45')
    expect(screen.getByLabelText('Date time')).toHaveValue('31/07/2026 13:45')
  })

  it('serializes time values using the backend HH:mm contract', () => {
    expect(serializeDateTimeValue(dayjs('2026-07-31T13:45:00'), 'time')).toBe('13:45')
  })

  it('renders page context, actions, and operational status', () => {
    render(
      <>
        <PageHeader
          title="Foundation"
          description="Long page description"
          updatedAt="2026-08-04T03:00:00.000Z"
          actions={<button type="button">Refresh</button>}
        />
        <StatusTag status="operational">Operational</StatusTag>
      </>,
    )

    expect(screen.getByRole('heading', { name: 'Foundation' })).toBeVisible()
    expect(screen.getByText('Long page description')).toBeVisible()
    expect(screen.getByText(/Updated at/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeVisible()
    expect(screen.getByText('Operational')).toBeVisible()
  })

  it('keeps ready and processing statuses visually distinct', () => {
    render(
      <>
        <StatusTag status="ready">Ready</StatusTag>
        <StatusTag status="processing">Submitting</StatusTag>
      </>,
    )

    expect(screen.getByText('Ready')).toHaveStyle({ color: 'var(--ant-color-info)' })
    expect(screen.getByText('Submitting')).toHaveStyle({ color: 'var(--ant-color-primary)' })
  })

  it('renders online and offline through the shared status badge', () => {
    render(
      <>
        <StatusTag status="online">ONLINE</StatusTag>
        <StatusTag status="offline">OFFLINE</StatusTag>
      </>,
    )

    expect(screen.getByText('ONLINE')).toHaveStyle({ color: 'var(--ant-color-success)' })
    expect(screen.getByText('OFFLINE')).toHaveStyle({ color: 'var(--ant-color-text-secondary)' })
  })

  it('renders accessible empty and error states', () => {
    render(
      <>
        <EmptyState title="No personnel found" />
        <FeedbackAlert type="error" title="Connection failed" action="Retry" />
      </>,
    )

    expect(screen.getByText('No personnel found')).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Connection failed')
    expect(screen.getByRole('alert')).toHaveTextContent('Retry')
  })

  it('allows a caller to style the filter container and control group', () => {
    const { rerender } = render(
      <FilterBar
        label="Account filters"
        className="orders-filter-bar"
        contentClassName="single-line-filters"
      >
        <input aria-label="Search" />
      </FilterBar>,
    )

    const search = screen.getByRole('search')
    expect(search).toHaveClass('orders-filter-bar')
    expect(search.querySelector('.single-line-filters')).toBeInTheDocument()
    expect(search.className).toContain('filterBarBorderless')
    expect(search.className).not.toContain('filterBarBordered')

    rerender(
      <FilterBar bordered label="Account filters" contentClassName="single-line-filters">
        <input aria-label="Search" />
      </FilterBar>,
    )
    expect(screen.getByRole('search').className).toContain('filterBarBordered')
  })

  it('renders table, drawer, form, loading, and permission foundations', () => {
    render(
      <>
        <CoreDataTable
          columns={[{ dataIndex: 'name', title: 'Name' }]}
          dataSource={[{ key: 'order-1', name: 'Order 1' }]}
          rowSelection={{}}
          tableLayout="fixed"
        />
        <DetailDrawer open title="Order details" onClose={() => undefined}>
          Order content
        </DetailDrawer>
        <FormActions dirty={false} submitLabel="Save" cancelLabel="Cancel" />
        <LoadingState variant="table" />
        <PermissionGate permissions={['orders.read']} required="orders.export" mode="disable">
          <button type="button">Export</button>
        </PermissionGate>
      </>,
    )

    expect(screen.getByText('Order 1')).toBeVisible()
    expect(screen.getAllByRole('table').some((table) => table.style.tableLayout === 'fixed')).toBe(
      true,
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('Order details')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
  })

  it('keeps an empty table header at the container width', () => {
    render(
      <CoreDataTable
        columns={[
          { dataIndex: 'order', title: 'Order', width: 136 },
          { dataIndex: 'shop', title: 'Shop', width: 150 },
        ]}
        dataSource={[]}
        scroll={{ x: '100%' }}
      />,
    )

    expect(screen.getAllByRole('table').some((table) => table.style.tableLayout === 'fixed')).toBe(
      true,
    )
    expect(sharedUiStyles).toMatch(
      /\.dataTable\s+:global\(\.ant-table-(?:content|header|body)\s*>\s*table\)[\s\S]*?min-width:\s*100%\s*!important;/,
    )
    const viewportTableRegionRule = sharedUiStyles.match(
      /\.dataTableFillViewport\s+:global\(\.ant-table-content\),\s*\.dataTableFillViewport\s+:global\(\.ant-table-header\),\s*\.dataTableFillViewport\s+:global\(\.ant-table-body\)\s*\{([^}]*)\}/s,
    )?.[1]

    expect(viewportTableRegionRule).toMatch(/width:\s*100%;/)
  })

  it('does not split an empty viewport table into a fixed header', () => {
    render(
      <CoreDataTable
        fillViewport
        columns={[{ dataIndex: 'order', title: 'Order', width: 136 }]}
        dataSource={[]}
        scroll={{ x: '100%' }}
      />,
    )

    expect(document.querySelector('.ant-table-header')).not.toBeInTheDocument()
  })

  it('centers columns by default while preserving explicit alignments and column widths', () => {
    const { container } = render(
      <CoreDataTable
        rowKey="id"
        columns={[
          { dataIndex: 'id', title: 'ID', width: 100 },
          { dataIndex: 'name', title: 'Name', width: 200 },
          { dataIndex: 'status', title: 'Status', width: 120, align: 'center' },
          { dataIndex: 'amount', title: 'Amount', width: 100, align: 'right' },
        ]}
        dataSource={[{ id: '1', name: 'Product A', status: 'Active', amount: 50 }]}
      />,
    )

    const table = container.querySelector('table')
    expect(table).not.toBeNull()

    const cols = Array.from(table!.querySelectorAll('col'))
    expect(cols).toHaveLength(4)
    expect(cols[0].getAttribute('style')).toContain('width: 100px')
    expect(cols[1].getAttribute('style')).toContain('width: 200px')
    expect(cols[2].getAttribute('style')).toContain('width: 120px')
    expect(cols[3].getAttribute('style')).toContain('width: 100px')

    const ths = Array.from(table!.querySelectorAll<HTMLElement>('thead th'))
    expect(ths[0]).not.toHaveClass('ant-table-cell-align-right')
    expect(ths[1]).not.toHaveClass('ant-table-cell-align-right')
    expect(ths[2]).not.toHaveClass('ant-table-cell-align-right')
    expect(ths[3]).toHaveStyle({ textAlign: 'right' })

    const tds = Array.from(table!.querySelectorAll<HTMLElement>('tbody td'))
    expect(tds[0]).not.toHaveClass('ant-table-cell-align-right')
    expect(tds[1]).not.toHaveClass('ant-table-cell-align-right')
    expect(tds[2]).not.toHaveClass('ant-table-cell-align-right')
    expect(tds[3]).toBeVisible()
  })

  it('returns to the first row when the table page changes', async () => {
    function PaginatedTable() {
      const [page, setPage] = useState(1)

      return (
        <CoreDataTable
          columns={[{ dataIndex: 'name', title: 'Name' }]}
          dataSource={Array.from({ length: 20 }, (_, index) => ({
            key: `order-${page}-${index}`,
            name: `Order ${page}-${index}`,
          }))}
          pagination={{ current: page, pageSize: 20, total: 40, onChange: setPage }}
          rowKey="key"
          scroll={{ y: 160 }}
        />
      )
    }

    const { container } = render(<PaginatedTable />)
    const tableBody = container.querySelector<HTMLElement>('.ant-table-body')
    expect(tableBody).not.toBeNull()
    tableBody!.scrollTop = 120

    fireEvent.click(screen.getByRole('button', { name: /last page|trang cuối/i }))

    await waitFor(() => expect(tableBody!.scrollTop).toBe(0))
  })

  it('emits configured server sort values only when server sorting is enabled', () => {
    const onSortChange = vi.fn()
    render(
      <CoreDataTable
        columns={[{ key: 'sales', dataIndex: 'sales', title: 'Sales' }]}
        dataSource={[{ key: 'listing-1', sales: 4 }]}
        serverSorting={{
          enabled: true,
          value: undefined,
          onChange: onSortChange,
          columns: { sales: { asc: 'quantitySoldAsc', desc: 'quantitySoldDesc' } },
        }}
      />,
    )

    fireEvent.click(screen.getByRole('columnheader', { name: 'Sales' }))

    expect(onSortChange).toHaveBeenCalledWith('quantitySoldDesc')
  })

  it('renders summary, pagination, and destructive confirmation patterns', async () => {
    render(
      <>
        <MetricCard
          label="Total assets"
          value="1,284"
          icon={<UserOutlined aria-label="Account metric" />}
        />
        <TableFooter from={21} to={40} total={126} pageSize={20} />
        <ConfirmDangerModal
          open
          title="Delete role?"
          description="This cannot be undone."
          confirmLabel="Delete role"
          confirmIcon={<DeleteOutlined aria-label="Delete action icon" />}
          onConfirm={() => undefined}
          onCancel={() => undefined}
        />
      </>,
    )

    expect(screen.getByText('Total assets')).toBeVisible()
    expect(screen.getByText('1,284')).toBeVisible()
    expect(screen.getByLabelText('Account metric')).toBeVisible()
    expect(screen.getByText('Showing 21-40 of 126')).toBeVisible()
    const dialog = screen
      .getAllByRole('dialog')
      .find((candidate) => within(candidate).queryByText('Delete role?'))
    expect(dialog).toBeDefined()
    await waitFor(() => {
      expect(within(dialog!).getByText('Delete role?')).toBeVisible()
      expect(within(dialog!).getByRole('button', { name: /Delete role/ })).toBeVisible()
      expect(within(dialog!).getByLabelText('Delete action icon')).toBeVisible()
    })
  })

  it('activates clickable metric cards with Enter and Space', () => {
    const onClick = vi.fn()
    render(<MetricCard label="Blocked" value={3} onClick={onClick} />)

    const metric = screen.getByRole('button', { name: /Blocked/i })
    fireEvent.keyDown(metric, { key: 'Enter' })
    fireEvent.keyDown(metric, { key: ' ' })

    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('renders upload, bulk action, command palette, and chart foundations', () => {
    render(
      <>
        <FileUpload title="Upload files" description="Drop files here" />
        <BulkActionBar selectedCount={2} onClear={() => undefined}>
          <button type="button">Archive</button>
        </BulkActionBar>
        <CommandPalette
          open
          onOpenChange={() => undefined}
          commands={[{ key: 'orders', label: 'Open orders', onSelect: () => undefined }]}
        />
        <BarChart data={[{ label: 'Mon', value: 42 }]} ariaLabel="Daily orders" />
      </>,
    )

    expect(screen.getByText('Upload files')).toBeVisible()
    expect(screen.getByText('2 selected')).toBeVisible()
    expect(screen.getByText('Open orders')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Daily orders' })).toBeVisible()
  })

  it('uses supplied bulk action labels and clears the selection', () => {
    const onClear = vi.fn()
    render(
      <BulkActionBar
        selectedCount={2}
        selectedLabel="Đã chọn 2"
        clearLabel="Bỏ chọn"
        onClear={onClear}
      >
        <button type="button">Action</button>
      </BulkActionBar>,
    )
    expect(screen.getByText('Đã chọn 2')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }))
    expect(onClear).toHaveBeenCalledOnce()
  })

  it('localizes detail controls for assistive technology', async () => {
    await i18n.changeLanguage('vi')
    render(<DetailDrawer open title="Chi tiết" />)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.switchToDrawer') }))
    expect(screen.getByRole('button', { name: i18n.t('common.switchToModal') })).toBeInTheDocument()
  })

  it('supports maximizing and toggling between modal and drawer modes', () => {
    const onClose = vi.fn()
    render(
      <DetailDrawer open title="Flexible Detail" drawerWidth={760} onClose={onClose}>
        <div>Detail Content</div>
      </DetailDrawer>,
    )

    // Initially in modal mode, with Maximize button
    const maximizeBtn = screen.getByRole('button', { name: 'Maximize' })
    expect(maximizeBtn).toBeInTheDocument()

    // Toggle maximize
    fireEvent.click(maximizeBtn)
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument()

    // Restore back
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    expect(screen.getByRole('button', { name: 'Maximize' })).toBeInTheDocument()

    // Toggle mode to drawer
    const switchToDrawerBtn = screen.getByRole('button', { name: 'Switch to side panel' })
    fireEvent.click(switchToDrawerBtn)

    // Now in drawer mode, has switch to modal button
    const switchToModalBtn = screen.getByRole('button', { name: 'Switch to modal dialog' })
    expect(switchToModalBtn).toBeInTheDocument()
    expect(switchToModalBtn.closest('.ant-drawer-content-wrapper')).toHaveStyle({ width: '760px' })

    // Switch back to modal
    fireEvent.click(switchToModalBtn)
    expect(screen.getByRole('button', { name: 'Switch to side panel' })).toBeInTheDocument()
  })
})
