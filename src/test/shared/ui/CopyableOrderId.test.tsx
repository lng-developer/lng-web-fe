import { fireEvent, render, screen } from '@testing-library/react'
import { App, Table } from 'antd'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { CopyableOrderId, CopyableTrackingNumber } from '@/shared/ui'
import styles from '@/shared/ui/CopyableOrderId.module.scss'

describe('CopyableOrderId', () => {
  it('renders every order identifier as a reusable blue badge', () => {
    render(
      <App>
        <CopyableOrderId value="114-9140445-5793829" />
      </App>,
    )

    const order = screen.getByRole('button', { name: '114-9140445-5793829' })
    expect(order).toHaveClass(styles.orderIdBadge)
    expect(order.querySelector('svg')).toBeNull()
  })

  it('uses a high-contrast neutral palette in dark mode', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/shared/ui/CopyableOrderId.module.scss'),
      'utf8',
    )

    expect(source).toContain("html[data-theme='dark']")
  })
})

describe('CopyableTrackingNumber', () => {
  it('copies the exact number by click or keyboard and keeps the row closed', async () => {
    const number = '009400111899223856928499'
    const onRowClick = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      render(
        <App>
          <Table
            rowKey="number"
            dataSource={[{ number }]}
            columns={[
              {
                key: 'tracking',
                render: (_, row) => <CopyableTrackingNumber value={row.number} />,
              },
            ]}
            onRow={() => ({ onClick: onRowClick })}
            pagination={false}
          />
        </App>,
      )

      const copy = screen.getByRole('button', { name: number })
      expect(copy.querySelector('svg')).toBeNull()
      fireEvent.click(copy)
      fireEvent.keyDown(copy, { key: 'Enter' })
      expect(writeText.mock.calls).toEqual([[number], [number]])
      expect(onRowClick).not.toHaveBeenCalled()
      expect((await screen.findAllByText('Tracking number copied'))[0]).toBeInTheDocument()
    } finally {
      if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('shows a non-interactive placeholder for missing tracking', () => {
    render(<CopyableTrackingNumber value="-" />)

    expect(screen.getByText('-')).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
