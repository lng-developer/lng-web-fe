import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { expect, it } from 'vitest'

import { AssignmentEditorFields } from '@/features/hr/ScheduleCalendar/ScheduleEditor/components/AssignmentEditorFields'
import type { ScheduleEditorModel } from '@/features/hr/ScheduleCalendar/ScheduleEditor/useScheduleEditor'

function AssignmentForm() {
  const [form] = Form.useForm()
  const model = {
    form,
    editor: { kind: 'assignment' },
    shifts: {
      data: {
        items: [
          { id: 'fixed', name: 'Fixed location shift', workLocationId: 'main' },
          { id: 'open', name: 'Any location shift', workLocationId: null },
        ],
      },
    },
    locations: {
      data: {
        items: [
          { id: 'main', name: 'Main location' },
          { id: 'other', name: 'Other location' },
        ],
      },
    },
  } as unknown as ScheduleEditorModel

  return (
    <Form form={form} initialValues={{ workLocationId: 'other' }}>
      <AssignmentEditorFields model={model} />
    </Form>
  )
}

it('selects the required location for a fixed shift and unlocks it for a flexible shift', async () => {
  const { container } = render(<AssignmentForm />)
  const shift = container.querySelector('#shiftId')!
  const location = container.querySelector('#workLocationId')!
  fireEvent.mouseDown(shift)
  fireEvent.click(await screen.findByText('Fixed location shift'))
  await waitFor(() => expect(location).toBeDisabled())
  expect(container.textContent).toContain('Main location')
  fireEvent.mouseDown(shift)
  fireEvent.click(await screen.findByText('Any location shift'))
  await waitFor(() => expect(location).toBeEnabled())
})
