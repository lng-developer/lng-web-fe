import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CoreButton } from '@/app/common/CoreButton'

describe('CoreButton', () => {
  it('runs its action from the primary operational button', () => {
    const onClick = vi.fn()

    render(<CoreButton onClick={onClick}>Save changes</CoreButton>)

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(onClick).toHaveBeenCalledOnce()
  })

  it('renders the outline variant with Ant Design', () => {
    render(<CoreButton variant="outlined">Cancel</CoreButton>)

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('ant-btn-variant-outlined')
  })

  it('renders the subtle variant with Ant Design', () => {
    render(<CoreButton variant="subtle">Save draft</CoreButton>)

    expect(screen.getByRole('button', { name: 'Save draft' })).toHaveClass('ant-btn-variant-filled')
  })

  it('uses the subtle appearance for a rounded button by default', () => {
    render(<CoreButton variant="rounded">Filter</CoreButton>)

    expect(screen.getByRole('button', { name: 'Filter' })).toHaveClass(
      'ant-btn-round',
      'ant-btn-variant-filled',
    )
  })

  it.each(['solid', 'outlined', 'subtle', 'rounded', 'text'] as const)(
    'delegates %s colors to the Ant Design theme',
    (variant) => {
      render(<CoreButton variant={variant}>Primary</CoreButton>)
      const button = screen.getByRole('button', { name: 'Primary' })
      fireEvent.mouseEnter(button)
      expect(button).toHaveClass('ant-btn-color-primary')
      expect(button.style.backgroundColor).toBe('')
      expect(button.style.borderColor).toBe('')
    },
  )

  it('prevents duplicate actions while loading', () => {
    const onClick = vi.fn()

    render(
      <CoreButton loading onClick={onClick}>
        Save changes
      </CoreButton>,
    )

    const button = screen.getByRole('button', { name: 'loading Save changes' })
    fireEvent.click(button)

    expect(button).toBeDisabled()
    expect(onClick).not.toHaveBeenCalled()
  })
})
