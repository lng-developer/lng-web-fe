import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { PermissionCheckboxGroup } from '@/shared/ui/PermissionCheckboxGroup'

afterEach(cleanup)

it('keeps permissions outside the current search when unchecking a visible action', () => {
  const onChange = vi.fn()
  render(
    <PermissionCheckboxGroup
      value={['a', 'b']}
      onChange={onChange}
      options={[
        { value: 'a', label: 'ORDERS:UPDATE_ADDRESS' },
        { value: 'b', label: 'SHOPS:LIST' },
      ]}
    />,
  )
  fireEvent.change(screen.getByPlaceholderText('Search permissions'), {
    target: { value: 'address' },
  })
  fireEvent.click(screen.getByText('ORDERS:UPDATE_ADDRESS'))
  expect(onChange).toHaveBeenCalledWith(['b'])
})
