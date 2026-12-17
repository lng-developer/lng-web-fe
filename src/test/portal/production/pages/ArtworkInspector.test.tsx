import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { useAuthStore } from '@/shared/auth/useAuthStore'

import { AppProviders } from '@/app/providers/AppProviders'
import { ArtworkInspector } from '@/features/portal/production/pages/ArtworkInspector'
import type { ProductionTask } from '@/features/portal/production/api/productionApi'

vi.mock('@/shared/media/useAuthenticatedMediaUrl', () => ({
  useAuthenticatedMediaUrl: (url: string) => ({ url, loading: false, error: null }),
}))

const mockTask: ProductionTask = {
  id: 'task-123',
  status: 'NEED_SCALE',
  qcStatus: 'PENDING',
  designType: 'CUSTOM_IMAGE',
  blockers: [],
  assignedDesignUserId: null,
  vendorProduct: { vendor: { name: 'TwinklPrint' }, code: 'G18000DTF', name: 'Gildan 18000' },
  vendorCostCenter: { standardSize: 'XL', standardColor: 'Black', printMethod: 'DTF' },
  designNote: null,
  csNote: 'Customer requested bold text on design',
  readyAt: null,
  updatedAt: '2026-11-08T00:00:00Z',
  customization: {
    customerInputs: {
      'Custom Name': 'Ms. Buxton',
      'Design Option': 'Design D',
    },
  },
}

describe('ArtworkInspector', () => {
  afterEach(() => useAuthStore.getState().reset())
  it.each([
    ['PASS_QC', 'reviewer'],
    ['REJECT_QC', 'reviewer'],
    ['READ', 'reviewer'],
    ['PASS_QC', 'assignee'],
    ['REJECT_QC', 'contributor'],
  ])('checks both controls and keyboard shortcuts for %s as %s', (permission, role) => {
    const onPass = vi.fn()
    const canPass = permission === 'PASS_QC' && role === 'reviewer'
    const canReject = permission === 'REJECT_QC' && role === 'reviewer'
    useAuthStore.setState({
      account: {
        id: 'qc',
        email: 'qc@example.test',
        actionRbac: true,
        permissions: ['PRODUCTION:' + permission],
      },
    })
    render(
      <AppProviders>
        <ArtworkInspector
          task={{
            ...mockTask,
            assignedDesignUserId: role === 'assignee' ? 'qc' : 'other',
            qcPreviewFileChecks: [
              {
                id: 'front',
                slotKey: 'FRONT',
                slotLabel: 'Front',
                required: true,
                inputAssetDownloadUrl: null,
                outputAssetDownloadUrl: null,
                outputWorkerId: role === 'contributor' ? 'qc' : 'other',
                outputStatus: 'SCALED',
                qcStatus: 'PENDING',
                note: null,
              },
            ],
          }}
          check={{
            id: 'qc',
            slotKey: 'BACK',
            slotLabel: 'Back',
            required: true,
            inputAssetDownloadUrl: null,
            outputAssetDownloadUrl: null,
            outputStatus: 'SCALED',
            qcStatus: 'PENDING',
            note: null,
          }}
          onClose={vi.fn()}
          onPass={onPass}
          onReject={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.keyDown(document.body, { key: 'p' })
    expect(onPass).toHaveBeenCalledTimes(canPass ? 1 : 0)
    expect(Boolean(screen.queryByRole('button', { name: /Pass slot/ }))).toBe(canPass)
    expect(Boolean(screen.queryByRole('button', { name: /Reject slot/ }))).toBe(canReject)
    fireEvent.keyDown(document.body, { key: 'r' })
    expect(screen.getAllByRole('dialog')).toHaveLength(canReject ? 2 : 1)
  })
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    })
  })

  it('compares linked buyer artwork with output and never falls back to the main listing', () => {
    render(
      <AppProviders>
        <ArtworkInspector
          check={{
            id: 'front',
            slotKey: 'FRONT',
            slotLabel: 'Front',
            required: true,
            inputAssetDownloadUrl: null,
            outputAssetDownloadUrl: '/api/media/assets/scaled-output/download',
            outputStatus: 'SCALED',
            qcStatus: 'PENDING',
            note: null,
          }}
          originalInputUrl="/api/media/assets/buyer-upload/download"
          originalInputLabel="Customization artwork"
          listingReferenceUrl="https://example.test/main-listing.jpg"
          onClose={() => undefined}
          onPass={() => undefined}
          onReject={() => undefined}
        />
      </AppProviders>,
    )

    expect(screen.getByAltText(/Original/)).toHaveAttribute(
      'src',
      '/api/media/assets/buyer-upload/download',
    )
    expect(screen.getByText(/Customization artwork/)).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Main listing reference' })).not.toBeInTheDocument()
  })

  it.each([true, false])(
    'shows native image dimensions across comparison modes (readonly %s)',
    (readonly) => {
      const inspector = (output: string) => (
        <AppProviders>
          <ArtworkInspector
            check={{
              id: 'front',
              slotKey: 'FRONT',
              slotLabel: 'Front',
              required: true,
              inputAssetDownloadUrl: '/input.png',
              outputAssetDownloadUrl: output,
              outputStatus: 'SCALED',
              qcStatus: 'PENDING',
              note: null,
            }}
            readonly={readonly}
            onClose={vi.fn()}
            onPass={vi.fn()}
            onReject={vi.fn()}
          />
        </AppProviders>
      )
      const { rerender } = render(inspector('/output.png'))
      expect(screen.queryByText(/×.*px/)).not.toBeInTheDocument()
      const original = screen.getByAltText('Original input')
      const scaled = screen.getByAltText('Scaled output')
      Object.defineProperties(original, {
        naturalWidth: { value: 800 },
        naturalHeight: { value: 600 },
      })
      Object.defineProperties(scaled, {
        naturalWidth: { value: 4500 },
        naturalHeight: { value: 5400 },
      })
      fireEvent.load(scaled)
      fireEvent.load(original)
      for (const key of ['1', '2', '3']) {
        fireEvent.keyDown(window, { key })
        expect(screen.getByText('800 × 600 px')).toBeVisible()
        expect(screen.getByText('4500 × 5400 px')).toBeVisible()
      }
      rerender(inspector('/replacement.png'))
      expect(screen.queryByText('4500 × 5400 px')).not.toBeInTheDocument()
      expect(screen.getByText('800 × 600 px')).toBeVisible()
    },
  )

  it('displays customer inputs and CS note in persistent right sidebar by default', () => {
    render(
      <AppProviders>
        <ArtworkInspector
          check={{
            id: 'front',
            slotKey: 'FRONT',
            slotLabel: 'Front',
            required: true,
            inputAssetDownloadUrl: '/api/media/assets/input/download',
            outputAssetDownloadUrl: '/api/media/assets/output/download',
            outputStatus: 'SCALED',
            qcStatus: 'PENDING',
            note: null,
          }}
          task={mockTask}
          onClose={() => undefined}
          onPass={() => undefined}
          onReject={() => undefined}
        />
      </AppProviders>,
    )

    // Sidebar should be open immediately without clicking any popover
    expect(screen.getByText('Customer requested bold text on design')).toBeVisible()
    expect(screen.getByText('Ms. Buxton')).toBeVisible()
    expect(screen.getByText('Design D')).toBeVisible()
  })

  it.each([true, false])(
    'keeps production details visible with the sidebar collapsed (readonly %s)',
    (readonly) => {
      render(
        <AppProviders>
          <ArtworkInspector
            check={{
              id: 'front',
              slotKey: 'FRONT',
              slotLabel: 'Front',
              required: true,
              inputAssetDownloadUrl: '/api/media/assets/input/download',
              outputAssetDownloadUrl: '/api/media/assets/output/download',
              outputStatus: 'SCALED',
              qcStatus: 'PENDING',
              note: null,
            }}
            task={mockTask}
            readonly={readonly}
            onClose={() => undefined}
            onPass={() => undefined}
            onReject={() => undefined}
          />
        </AppProviders>,
      )

      // Collapse using sidebar collapse button
      const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' })
      fireEvent.click(collapseBtn)

      // Customer input details should now be hidden
      expect(screen.queryByText('Ms. Buxton')).not.toBeInTheDocument()
      for (const value of ['TwinklPrint', 'G18000DTF', 'Gildan 18000', 'XL', 'Black', 'DTF']) {
        expect(screen.getByText(value)).toBeVisible()
      }

      // Reopen using title toggle button
      const titleToggleBtn = screen.getByRole('button', { name: /Customer inputs/i })
      fireEvent.click(titleToggleBtn)

      // Input details visible again
      expect(screen.getByText('Ms. Buxton')).toBeVisible()

      // Toggle via keyboard shortcut 'i'
      fireEvent.keyDown(window, { key: 'i' })
      expect(screen.queryByText('Ms. Buxton')).not.toBeInTheDocument()

      fireEvent.keyDown(window, { key: 'i' })
      expect(screen.getByText('Ms. Buxton')).toBeVisible()
    },
  )

  it('copies customer input values to clipboard when clicking copy button', async () => {
    render(
      <AppProviders>
        <ArtworkInspector
          check={{
            id: 'front',
            slotKey: 'FRONT',
            slotLabel: 'Front',
            required: true,
            inputAssetDownloadUrl: '/api/media/assets/input/download',
            outputAssetDownloadUrl: '/api/media/assets/output/download',
            outputStatus: 'SCALED',
            qcStatus: 'PENDING',
            note: null,
          }}
          task={mockTask}
          onClose={() => undefined}
          onPass={() => undefined}
          onReject={() => undefined}
        />
      </AppProviders>,
    )

    const copyBtn = screen.getByRole('button', { name: 'Copy Custom Name' })
    fireEvent.click(copyBtn)

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Ms. Buxton')
  })
})
