import { useAuthStore } from '@/shared/auth/useAuthStore'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { FileCheck, ProductionTask } from '@/features/portal/production/api/productionApi'
import { ProductionWorkbenchExpandedRow } from '@/features/portal/production/pages/ProductionWorkbenchExpandedRow'
import i18n from '@/shared/i18n/i18n'

const task: ProductionTask = {
  id: 'production-task-1',
  status: 'QC_PENDING',
  qcStatus: 'PENDING',
  blockers: [],
  assignedDesignUserId: null,
  csNote: 'Use the customer-provided artwork.',
  designNote: null,
  readyAt: null,
  updatedAt: '2026-09-17T00:00:00.000Z',
  fileChecks: [
    {
      id: 'front-check',
      slotKey: 'FRONT',
      slotLabel: 'Front',
      required: true,
      inputAssetDownloadUrl: null,
      outputAssetDownloadUrl: 'https://assets.example.test/front.png',
      outputStatus: 'READY',
      qcStatus: 'PENDING',
      note: null,
    },
  ],
}

function renderExpandedRow(
  displayTask = task,
  scale = false,
  onOpenManualSlotUpload = vi.fn<(taskId: string, existingSlotKeys: string[]) => void>(),
) {
  const onInspectSlot =
    vi.fn<(productionTask: ProductionTask, check: FileCheck, readonly?: boolean) => void>()
  const onPassSlot = vi.fn<(fileCheckId: string) => void>()

  render(
    <AppProviders>
      <ProductionWorkbenchExpandedRow
        task={displayTask}
        tab={scale ? 'scale' : 'qc'}
        canScale={scale}
        canQc
        decisions={{}}
        submittingQc={false}
        submittingScale={false}
        uploadingFileCheckIds={new Set()}
        onSaveNote={vi.fn()}
        onSubmitQc={vi.fn()}
        onSubmitScaleForQc={vi.fn()}
        onUploadScaledOutput={vi.fn()}
        onInspectSlot={onInspectSlot}
        onPassSlot={onPassSlot}
        onOpenManualSlotUpload={onOpenManualSlotUpload}
      />
    </AppProviders>,
  )

  return { onInspectSlot, onPassSlot }
}

describe('ProductionWorkbenchExpandedRow', () => {
  afterEach(cleanup)
  afterEach(() => useAuthStore.getState().reset())
  it.each([
    [['PRODUCTION:ATTACH_OUTPUT'], false, false],
    [['PRODUCTION:ADD_FILE_CHECK', 'PRODUCTION:ATTACH_OUTPUT'], true, false],
    [['PRODUCTION:ATTACH_OUTPUT', 'PRODUCTION:REMOVE_FILE_CHECK'], false, true],
  ] as const)(
    'checks adding and deleting output slots independently with %j',
    (permissions, add, remove) => {
      useAuthStore.setState({
        account: {
          id: 'scale',
          email: 'scale@example.test',
          actionRbac: true,
          permissions: [...permissions],
        },
      })
      renderExpandedRow({ ...task, status: 'NEED_SCALE', qcStatus: 'NOT_READY' }, true)
      expect(Boolean(screen.queryByRole('button', { name: 'Add output file' }))).toBe(add)
      expect(Boolean(screen.queryByRole('button', { name: 'Delete' }))).toBe(remove)
    },
  )

  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it.each([true, false])(
    'shows the vendor and product code alongside the name (scale %s)',
    (scale) => {
      renderExpandedRow(
        {
          ...task,
          vendorProduct: { vendor: 'BurgerPrints', name: 'Gildan 18000', code: 'USG18000' },
        },
        scale,
      )
      expect(screen.getByText('BurgerPrints')).toBeVisible()
      expect(screen.getByText('USG18000')).toBeVisible()
      expect(screen.getByText('Gildan 18000')).toBeVisible()
      expect(screen.getByText('Print method').nextElementSibling).toHaveTextContent('—')
    },
  )

  it('shows the selected factory beside production task context', () => {
    renderExpandedRow({ ...task, vendorCostCenter: { facilityName: 'Aspen' } }, true)
    expect(screen.getByText('Facility')).toBeVisible()
    expect(screen.getByText('Aspen')).toBeVisible()
  })

  it('does not guess a factory when the cost center has none', () => {
    renderExpandedRow(task, true)
    expect(screen.queryByText('Facility')).not.toBeInTheDocument()
  })

  it('shows ZIP preview for text-only customization without treating it as buyer artwork', () => {
    renderExpandedRow({
      ...task,
      customization: {
        customerInputs: { images: [] },
        imageAssets: [
          {
            assetId: 'preview',
            mimeType: 'image/jpeg',
            assetDownloadUrl: 'https://assets.example.test/text-preview.jpg',
          },
        ],
      },
    })
    expect(screen.getByAltText('Amazon customization preview')).toHaveAttribute(
      'src',
      'https://assets.example.test/text-preview.jpg',
    )
    expect(
      screen.queryByRole('button', { name: /Download customer images/ }),
    ).not.toBeInTheDocument()
  })

  it('shows Etsy variant selections separately from customer customization', () => {
    renderExpandedRow({
      ...task,
      orderItem: {
        salesChannelCode: 'ETSY',
        variantRaw: 'Choose Your Size: 4 INCHES, Choose Design: Santa Gifts',
      },
    })

    expect(screen.getByText('Variant selections')).toBeVisible()
    expect(screen.getByText('Choose Your Size: 4 INCHES')).toBeVisible()
    expect(screen.getByText('Choose Design: Santa Gifts')).toBeVisible()
    expect(
      screen.queryByText('Choose Your Size: 4 INCHES, Choose Design: Santa Gifts'),
    ).not.toBeInTheDocument()
    expect(screen.getByText('0 Customer inputs')).toBeVisible()
  })

  it('does not present Amazon base image as a customized preview when ZIP images are absent', () => {
    renderExpandedRow({ ...task, amazonCustomizationPreviewUrl: 'https://example.test/base.jpg' })
    expect(screen.queryByText('Amazon customization preview')).not.toBeInTheDocument()
  })

  it('opens a slot inspection from its thumbnail while retaining the pass action', () => {
    const { onInspectSlot, onPassSlot } = renderExpandedRow()

    fireEvent.click(screen.getByRole('button', { name: 'Inspect artwork · Front' }))
    expect(onInspectSlot).toHaveBeenCalledWith(task, task.fileChecks![0])

    fireEvent.click(screen.getByRole('button', { name: 'Pass slot' }))
    expect(onPassSlot).toHaveBeenCalledWith('front-check')
  })

  it.each(['a', 'b'])('checks protected artwork against the shop of task %s', (shopId) => {
    useAuthStore.setState({
      account: {
        id: 'actor',
        email: 'actor@example.test',
        actionRbac: true,
        permissions: ['PRODUCTION:READ'],
        scopes: [
          {
            assignmentId: 'media-a',
            scopeType: 'shop',
            scopeId: 'a',
            resourceId: 'a',
            roles: [],
            permissions: ['MEDIA:DOWNLOAD'],
          },
        ],
      },
    })
    renderExpandedRow({
      ...task,
      shopId,
      fileChecks: [
        { ...task.fileChecks![0], outputAssetDownloadUrl: '/api/media/assets/output/download' },
      ],
      scaleContext: {
        use: { psdTemplate: { assetDownloadUrl: '/api/media/assets/source/download' } },
      },
    })
    expect(Boolean(screen.queryByAltText('Scaled output'))).toBe(shopId === 'a')
    expect(Boolean(screen.queryByRole('button', { name: /Download PSD source/ }))).toBe(
      shopId === 'a',
    )
  })

  it('labels the design source independently from buyer artwork', () => {
    renderExpandedRow({
      ...task,
      scaleContext: {
        use: { psdTemplate: { assetDownloadUrl: '/api/media/assets/source/download' } },
      },
    })
    expect(screen.getByRole('button', { name: /Download PSD source/ })).toBeVisible()
  })

  it('shows missing source instead of offering a stale download', () => {
    renderExpandedRow({
      ...task,
      scaleContext: {
        use: {
          psdTemplate: {
            status: 'MISSING',
            assetDownloadUrl: '/api/media/assets/stale/download',
          },
        },
      },
    })
    expect(screen.queryByText(/Design source missing/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download PSD source/ })).not.toBeInTheDocument()
  })

  it('downloads only buyer artwork linked to a scale slot', () => {
    const artworkTask: ProductionTask = {
      ...task,
      status: 'NEED_SCALE',
      qcStatus: 'NOT_READY',
      mainListingImageUrl: 'https://example.test/main-listing.jpg',
      amazonCustomizationPreviewUrl: 'https://example.test/customization-preview.jpg',
      fileChecks: [
        {
          ...task.fileChecks![0],
          sourceType: 'CUSTOMER_IMAGE',
          inputImageName: 'buyer-photo.jpg',
          outputAssetDownloadUrl: null,
          outputStatus: 'MISSING',
          qcStatus: 'NOT_READY',
        },
      ],
      customization: {
        customerInputs: { images: [{ assetId: 'buyer-photo', label: 'Upload Photo' }] },
        imageAssets: [
          {
            assetId: 'buyer-photo',
            assetDownloadUrl: '/api/media/assets/buyer-photo/download',
            filename: 'buyer-photo.jpg',
          },
          {
            assetId: 'product-details',
            assetDownloadUrl: 'https://assets.example.test/order-preview.jpg',
            filename: 'product-details.jpg',
            mimeType: 'image/jpeg',
          },
        ],
      },
    }

    render(
      <AppProviders>
        <ProductionWorkbenchExpandedRow
          task={artworkTask}
          tab="scale"
          canScale={false}
          canQc={false}
          decisions={{}}
          submittingQc={false}
          submittingScale={false}
          uploadingFileCheckIds={new Set()}
          onSaveNote={vi.fn()}
          onSubmitQc={vi.fn()}
          onSubmitScaleForQc={vi.fn()}
          onUploadScaledOutput={vi.fn()}
          onInspectSlot={vi.fn()}
          onPassSlot={vi.fn()}
          onOpenManualSlotUpload={vi.fn()}
        />
      </AppProviders>,
    )

    expect(screen.getByRole('button', { name: /Download customer images \(1\)/ })).toBeVisible()
    expect(screen.getByText('Main listing')).toBeVisible()
    expect(screen.getByAltText('Amazon customization preview')).toHaveAttribute(
      'src',
      'https://assets.example.test/order-preview.jpg',
    )
    expect(screen.queryByRole('img', { name: 'buyer-photo.jpg' })).not.toBeInTheDocument()
    expect(screen.getByText('Amazon customization preview').closest('details')).not.toHaveAttribute(
      'open',
    )
  })

  it('renders upload button and manual slot action on need_scale tab in scale view', () => {
    const scaleTask: ProductionTask = {
      ...task,
      status: 'NEED_SCALE',
      qcStatus: 'NOT_READY',
      fileChecks: [
        {
          id: 'slot-1',
          slotKey: 'FRONT',
          slotLabel: 'Front',
          required: true,
          inputAssetDownloadUrl: 'https://assets.example.test/in.png',
          outputAssetDownloadUrl: null,
          outputStatus: 'MISSING',
          qcStatus: 'NOT_READY',
          note: null,
        },
      ],
    }

    render(
      <AppProviders>
        <ProductionWorkbenchExpandedRow
          task={scaleTask}
          tab="need_scale"
          viewMode="scale"
          canScale
          canQc={false}
          decisions={{}}
          submittingQc={false}
          submittingScale={false}
          uploadingFileCheckIds={new Set()}
          onSaveNote={vi.fn()}
          onSubmitQc={vi.fn()}
          onSubmitScaleForQc={vi.fn()}
          onUploadScaledOutput={vi.fn()}
          onInspectSlot={vi.fn()}
          onPassSlot={vi.fn()}
          onOpenManualSlotUpload={vi.fn()}
        />
      </AppProviders>,
    )

    expect(screen.getByRole('button', { name: /Upload scaled output/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Add output file/ })).toBeVisible()
  })

  it('opens slot inspection as readonly in scale view on need_scale tab', () => {
    const onInspectSlot = vi.fn()
    const scaleTask: ProductionTask = {
      ...task,
      status: 'NEED_SCALE',
      qcStatus: 'NOT_READY',
      fileChecks: [
        {
          id: 'slot-1',
          slotKey: 'FRONT',
          slotLabel: 'Front',
          required: true,
          inputAssetDownloadUrl: 'https://assets.example.test/in.png',
          outputAssetDownloadUrl: 'https://assets.example.test/out.png',
          outputStatus: 'UPLOADED',
          qcStatus: 'NOT_READY',
          note: null,
        },
      ],
    }

    render(
      <AppProviders>
        <ProductionWorkbenchExpandedRow
          task={scaleTask}
          tab="need_scale"
          viewMode="scale"
          canScale
          canQc={false}
          decisions={{}}
          submittingQc={false}
          submittingScale={false}
          uploadingFileCheckIds={new Set()}
          onSaveNote={vi.fn()}
          onSubmitQc={vi.fn()}
          onSubmitScaleForQc={vi.fn()}
          onUploadScaledOutput={vi.fn()}
          onInspectSlot={onInspectSlot}
          onPassSlot={vi.fn()}
          onOpenManualSlotUpload={vi.fn()}
        />
      </AppProviders>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Inspect artwork · Front' }))
    expect(onInspectSlot).toHaveBeenCalledWith(scaleTask, scaleTask.fileChecks![0], true)
  })

  it('does not display false design source missing warning in QC view when scaleContext is omitted', () => {
    const qcTask: ProductionTask = {
      ...task,
      status: 'QC_PENDING',
      qcStatus: 'PENDING',
      scaleContext: undefined,
      blockers: [],
    }

    render(
      <AppProviders>
        <ProductionWorkbenchExpandedRow
          task={qcTask}
          tab="qc"
          viewMode="qc"
          canScale={false}
          canQc
          decisions={{}}
          submittingQc={false}
          submittingScale={false}
          uploadingFileCheckIds={new Set()}
          onSaveNote={vi.fn()}
          onSubmitQc={vi.fn()}
          onSubmitScaleForQc={vi.fn()}
          onUploadScaledOutput={vi.fn()}
          onInspectSlot={vi.fn()}
          onPassSlot={vi.fn()}
          onOpenManualSlotUpload={vi.fn()}
        />
      </AppProviders>,
    )

    expect(screen.queryByText(/Design source missing/)).not.toBeInTheDocument()
  })

  it('renders Open SP link pointing to Etsy listing and displays Listing ID for Etsy tasks', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderExpandedRow({
      ...task,
      salesChannelCode: 'ETSY',
      orderItem: {
        externalOrderId: '4220617020',
        salesChannelCode: 'ETSY',
        etsyListingId: '1793859852095',
      },
    })

    expect(screen.getByText('Listing ID')).toBeInTheDocument()
    expect(screen.getByText('1793859852095')).toBeInTheDocument()

    const openSpButton = screen.getByRole('button', { name: /Open SP/i })
    expect(openSpButton).toBeInTheDocument()
    fireEvent.click(openSpButton)

    expect(openSpy).toHaveBeenCalledWith(
      'https://www.etsy.com/listing/1793859852095',
      '_blank',
      'noopener,noreferrer',
    )
    openSpy.mockRestore()
  })

  it('renders Open SP link pointing to Amazon product and displays ASIN for Amazon tasks', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderExpandedRow({
      ...task,
      salesChannelCode: 'AMAZON',
      orderItem: {
        externalOrderId: '112-5345323-9768215',
        salesChannelCode: 'AMAZON',
        asin: 'B0HBQ2NNZ4',
      },
    })

    expect(screen.getByText('ASIN')).toBeInTheDocument()
    expect(screen.getByText('B0HBQ2NNZ4')).toBeInTheDocument()

    const openSpButton = screen.getByRole('button', { name: /Open SP/i })
    expect(openSpButton).toBeInTheDocument()
    fireEvent.click(openSpButton)

    expect(openSpy).toHaveBeenCalledWith(
      'https://www.amazon.com/dp/B0HBQ2NNZ4',
      '_blank',
      'noopener,noreferrer',
    )
    openSpy.mockRestore()
  })
})

describe('hidden empty print positions', () => {
  afterEach(cleanup)
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })
  const empty: FileCheck = {
    id: 'empty-front',
    slotKey: 'FRONT',
    slotLabel: 'Front',
    sourceType: 'CUSTOMER_IMAGE',
    required: false,
    outputRequired: false,
    scaleStatus: 'NOT_REQUIRED',
    inputAssetDownloadUrl: null,
    outputAssetDownloadUrl: null,
    outputAssetId: null,
    outputStatus: 'NOT_REQUIRED',
    qcStatus: 'NOT_READY',
    note: null,
  }
  const displayTask: ProductionTask = {
    ...task,
    status: 'NEED_SCALE',
    fileChecks: [
      empty,
      { ...empty, id: 'empty-left', slotKey: 'LEFT_SLEEVE', slotLabel: 'Left sleeve' },
      { ...empty, id: 'visible-back', slotKey: 'BACK', required: true, scaleStatus: 'NEED_SCALE' },
      { ...empty, id: 'stored-right', slotKey: 'RIGHT_SLEEVE', outputAssetId: 'existing-output' },
    ],
  }
  it('excludes visible slots and stored outputs from the upload popup', () => {
    const open = vi.fn()
    renderExpandedRow(displayTask, true, open)
    fireEvent.click(screen.getByRole('button', { name: /Add output file/i }))
    expect(open).toHaveBeenCalledWith(task.id, ['BACK', 'RIGHT_SLEEVE'])
  })
})
