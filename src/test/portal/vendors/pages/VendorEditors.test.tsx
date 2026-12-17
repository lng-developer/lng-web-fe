import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Modal } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { listProductTypeGroups } from '@/features/portal/catalog/api/catalogApi'
import {
  createVendor,
  createVendorCostCenter,
  createVendorProduct,
  listVendors,
  updateVendor,
  updateVendorCostCenter,
} from '@/features/portal/vendors/api/vendorApi'
import type { VendorCostCenter } from '@/features/portal/vendors/api/vendorApi'
import { VendorCostCenterEditorModal } from '@/features/portal/vendors/pages/VendorCostCenterEditorModal'
import { VendorEditorModal } from '@/features/portal/vendors/pages/VendorEditorModal'
import { VendorProductEditorModal } from '@/features/portal/vendors/pages/VendorProductEditorModal'
import { ApiError } from '@/shared/api'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/vendors/api/vendorApi', () => ({
  createVendor: vi.fn(),
  createVendorCostCenter: vi.fn(),
  createVendorProduct: vi.fn(),
  listVendors: vi.fn(),
  updateVendor: vi.fn(),
  updateVendorCostCenter: vi.fn(),
  updateVendorProduct: vi.fn(),
}))
vi.mock('@/features/portal/catalog/api/catalogApi', () => ({
  listProductTypeGroups: vi.fn(),
}))

const productTypeGroupId = '660000000000000000000001'

async function selectProductTypeGroup() {
  fireEvent.mouseDown(screen.getByLabelText('Product type group'))
  fireEvent.click(await screen.findByText('APPAREL · Apparel'))
}

describe('VendorEditorModal', () => {
  afterEach(async () => {
    Modal.destroyAll()
    await new Promise((resolve) => setTimeout(resolve, 0))
    cleanup()
    vi.restoreAllMocks()
  })
  beforeEach(async () => {
    vi.clearAllMocks()
    queryClient.clear()
    vi.mocked(listProductTypeGroups).mockResolvedValue({
      items: [{ id: productTypeGroupId, code: 'APPAREL', name: 'Apparel', status: 'ACTIVE' }],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    i18n.addResourceBundle(
      'en',
      'common',
      {
        portal: {
          vendors: {
            additionalAmount: 'Additional amount',
            attributes: 'Attributes',
            baseCostAmount: 'Base cost',
            cancel: 'Cancel',
            code: 'Code',
            currency: 'Currency',
            designTemplateUrl: 'Template URL',
            dimensionUnit: 'Dimension unit',
            domesticShipping: 'Domestic shipping',
            economyAmount: 'Economy amount',
            embroideryAmount: 'Embroidery',
            externalProductId: 'External product ID',
            height: 'Height',
            imageUrl: 'Image URL',
            importTaxAmount: 'Import tax',
            internationalShipping: 'International shipping',
            length: 'Length',
            lngCode: 'LNG code',
            maxProductionDays: 'Maximum production days',
            minProductionDays: 'Minimum production days',
            name: 'Name',
            priorityShipping: 'Priority shipping',
            productTypeGroup: 'Product type group',
            productUrl: 'Product URL',
            save: 'Save',
            sku: 'SKU',
            standardColor: 'Standard color',
            standardSize: 'Standard size',
            statusLabel: 'Status',
            twoPositionPrintAmount: 'Two-position print',
            twoSidedPrintAmount: 'Two-sided print',
            vendorColor: 'Vendor color',
            vendorSize: 'Vendor size',
            weight: 'Weight',
            weightUnit: 'Weight unit',
            width: 'Width',
            metadata: 'Metadata',
          },
        },
      },
      true,
      true,
    )
    await i18n.changeLanguage('en')
  })

  it('keeps a vendor code immutable while updating its editable fields', async () => {
    i18n.addResourceBundle(
      'en',
      'common',
      { portal: { vendors: { code: 'Code', name: 'Name', save: 'Save' } } },
      true,
      true,
    )
    await i18n.changeLanguage('en')
    vi.mocked(updateVendor).mockResolvedValue({
      code: 'ACME',
      fulfillmentType: 'POD',
      id: 'vendor-1',
      name: 'Updated',
      providerKey: null,
      status: 'ACTIVE',
    })
    const onSaved = vi.fn()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    render(
      <AppProviders>
        <VendorEditorModal
          item={{
            code: 'ACME',
            fulfillmentType: 'POD',
            id: 'vendor-1',
            name: 'Acme Print',
            providerKey: 'PRINTWAY',
            status: 'ACTIVE',
          }}
          open
          onCancel={vi.fn()}
          onSaved={onSaved}
        />
      </AppProviders>,
    )

    expect(screen.getByLabelText('Code')).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Updated' } })
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(updateVendor).toHaveBeenCalledWith('vendor-1', expect.any(Object)))
    expect(vi.mocked(updateVendor).mock.calls[0][1]).not.toHaveProperty('code')
    expect(vi.mocked(updateVendor).mock.calls[0][1]).not.toHaveProperty('providerKey')
    expect(onSaved).toHaveBeenCalled()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['portal', 'vendors', 'list'] })
  })

  it('sends an unconfigured provider as null when creating a vendor', async () => {
    vi.mocked(createVendor).mockResolvedValue({
      code: 'TEST',
      fulfillmentType: 'POD',
      id: 'vendor-1',
      name: 'Test',
      providerKey: null,
      status: 'ACTIVE',
    })

    render(
      <AppProviders>
        <VendorEditorModal open onCancel={vi.fn()} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Test' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEST' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createVendor).toHaveBeenCalledWith(expect.objectContaining({ providerKey: null })),
    )
  })

  it('closes a dirty Vendor form without a discard confirmation', async () => {
    const onCancel = vi.fn()
    render(
      <AppProviders>
        <VendorEditorModal open onCancel={onCancel} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Unsaved vendor' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
  })

  it('submits every supported Product group with minor-unit money unchanged', async () => {
    vi.mocked(createVendorProduct).mockResolvedValue({ id: 'product-1' } as never)
    render(
      <AppProviders>
        <VendorProductEditorModal open vendorId="vendor-1" onCancel={vi.fn()} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE' } })
    await selectProductTypeGroup()
    fireEvent.change(screen.getByLabelText('External product ID'), {
      target: { value: 'external-1' },
    })
    fireEvent.click(screen.getByRole('tab', { name: /Links$/ }))
    fireEvent.change(screen.getByLabelText('Image URL'), {
      target: { value: 'https://example.com/image.png' },
    })
    fireEvent.click(screen.getByRole('tab', { name: /Product Identity & SLA/ }))
    fireEvent.change(screen.getByLabelText('Minimum production days'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Maximum production days'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Base cost'), { target: { value: '1250' } })
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'usd' } })
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createVendorProduct).toHaveBeenCalled())
    expect(vi.mocked(createVendorProduct).mock.calls[0][0]).toMatchObject({
      vendorId: 'vendor-1',
      baseCostAmount: 1250,
      currency: 'USD',
      externalProductId: 'external-1',
      maxProductionDays: 5,
      minProductionDays: 2,
    })
  })

  it('selects a Vendor while keeping the Product Type preset', async () => {
    vi.mocked(listVendors).mockResolvedValue({
      items: [
        {
          code: 'ACME',
          fulfillmentType: 'POD',
          id: 'vendor-1',
          name: 'Acme Print',
          providerKey: null,
          status: 'ACTIVE',
        },
      ],
      pagination: { total: 1 },
    } as never)

    render(
      <AppProviders>
        <VendorProductEditorModal
          {...{ initialProductTypeGroupId: productTypeGroupId }}
          open
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )

    expect(screen.getByLabelText('Product type group')).toBeDisabled()
    fireEvent.mouseDown(screen.getByLabelText('Vendor'))
    fireEvent.click(await screen.findByText('ACME — Acme Print'))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Acrylic clip' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'ACRYLIC-CLIP' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(createVendorProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          productTypeGroupId,
          vendorId: 'vendor-1',
        }),
      ),
    )
  })

  it('blocks invalid Product IDs and production ranges', async () => {
    render(
      <AppProviders>
        <VendorProductEditorModal open vendorId="vendor-1" onCancel={vi.fn()} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE' } })
    fireEvent.change(screen.getByLabelText('Minimum production days'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Maximum production days'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Product type group')).toHaveAttribute('aria-invalid', 'true'),
    )
    expect(createVendorProduct).not.toHaveBeenCalled()
  })

  it('preserves Product fields and reports a live-contract 409 without invented field details', async () => {
    vi.mocked(createVendorProduct).mockRejectedValue(
      new ApiError('Code already exists', { status: 409 }),
    )
    render(
      <AppProviders>
        <VendorProductEditorModal open vendorId="vendor-1" onCancel={vi.fn()} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE' } })
    await selectProductTypeGroup()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText(
        'A record with this code already exists. Review the form and choose another code.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Tee')
    expect(screen.getByLabelText('Code')).toHaveValue('TEE')
  })

  it('closes a dirty Product form without a discard confirmation', async () => {
    const onCancel = vi.fn()
    render(
      <AppProviders>
        <VendorProductEditorModal open vendorId="vendor-1" onCancel={onCancel} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Unsaved tee' } })
    fireEvent.click(
      within(screen.getByLabelText('Name').closest('[role="dialog"]')!).getByRole('button', {
        name: 'Cancel',
      }),
    )

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
  })

  it('submits Cost Center money as integer minor units and refreshes child rows and parent counts', async () => {
    vi.mocked(createVendorCostCenter).mockResolvedValue({ id: 'cost-1' } as never)
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )

    expect(screen.getByLabelText('Vendor size')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee XL' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE-XL' } })
    fireEvent.click(screen.getByRole('tab', { name: /Pricing$/ }))
    fireEvent.change(screen.getByLabelText('Base cost'), { target: { value: '1750' } })
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'usd' } })
    fireEvent.change(screen.getByLabelText('Import tax'), {
      target: { value: '125' },
    })
    fireEvent.change(screen.getByLabelText('Embroidery'), { target: { value: '250' } })
    fireEvent.click(screen.getByRole('tab', { name: /Shipping$/ }))
    const [domesticShipping, internationalShipping, priorityShipping] =
      screen.getAllByLabelText('Economy amount')
    fireEvent.change(domesticShipping, { target: { value: '500' } })
    fireEvent.change(internationalShipping, { target: { value: '900' } })
    fireEvent.change(priorityShipping, { target: { value: '1400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createVendorCostCenter).toHaveBeenCalled())
    expect(vi.mocked(createVendorCostCenter).mock.calls[0][1]).toMatchObject({
      additionalCosts: { embroideryAmount: 250 },
      baseCostAmount: 1750,
      currency: 'USD',
      domesticShipping: { economyAmount: 500 },
      importTaxAmount: 125,
      internationalShipping: { economyAmount: 900 },
      priorityShipping: { economyAmount: 1400 },
    })
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ['portal', 'vendors', 'products', 'product-1', 'cost-centers'],
      }),
    )
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['portal', 'vendors', 'vendor-1', 'products'] }),
    )
  })

  it('shows TwinklPrint options separately from the applied fee', () => {
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          item={
            {
              id: 'sku',
              additionalCosts: { twoSidedPrintAmount: 360 },
              printSurcharges: [
                { name: 'Second Side', amounts: [0, 360] },
                { name: 'Special Area', amounts: [0, 550] },
              ],
            } as VendorCostCenter
          }
          mode="inline"
          open
          readOnly
          productId="p"
          vendorId="v"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    expect(screen.getByText('Second Side')).toBeInTheDocument()
    expect(screen.getByText('$0.00 / $3.60')).toBeInTheDocument()
    expect(screen.getByText('$0.00 / $5.50')).toBeInTheDocument()
    expect(screen.getByText('$3.60')).toBeInTheDocument()
  })

  it('shows BurgerPrints prices for the selected destination in the expanded cost center', async () => {
    const item = {
      id: 'cost-1',
      facilityName: 'Matterhorn',
      domesticShipping: { economyAmount: 554, additionalAmount: 150 },
      shippingRates: [
        { countryCode: 'CA', method: 'standard', economyAmount: 799, additionalAmount: 250 },
        { countryCode: 'US', method: 'express', economyAmount: 1184, additionalAmount: 299 },
        { countryCode: 'US', method: 'standard', economyAmount: 554, additionalAmount: 150 },
      ],
    } as VendorCostCenter
    const view = (costCenter: VendorCostCenter) => (
      <AppProviders>
        <VendorCostCenterEditorModal
          item={costCenter}
          mode="inline"
          open
          productId="product-1"
          vendorId="vendor-1"
          readOnly
          isBurgerPrints
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>
    )
    const { rerender } = render(view(item))

    expect(screen.getByText(/Matterhorn/)).toBeInTheDocument()
    expect(screen.getByText('Express')).toBeInTheDocument()
    expect(screen.getByText('$11.84')).toBeInTheDocument()
    expect(screen.getByText(/\+\$2\.99/)).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Destination country' }))
    fireEvent.click(await screen.findByRole('option', { name: 'CA' }))
    expect(screen.getByText('$7.99')).toBeInTheDocument()
    expect(screen.queryByText('Express')).not.toBeInTheDocument()

    rerender(view({ ...item, shippingRates: [] }))
    expect(screen.getByText(/No shipping rates by country and method/)).toBeInTheDocument()
    expect(screen.getByText(/Saved US Standard/)).toBeInTheDocument()
  })

  it('rejects Cost Center arrays and negative money before submission', async () => {
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee XL' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE-XL' } })
    fireEvent.click(screen.getByRole('tab', { name: /Status & Metadata/ }))
    fireEvent.change(screen.getByLabelText('Attributes'), { target: { value: '[]' } })
    fireEvent.click(screen.getByRole('tab', { name: /Pricing$/ }))
    fireEvent.change(screen.getByLabelText('Base cost'), { target: { value: '-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByLabelText('Attributes')).toHaveAttribute('aria-invalid', 'true'),
    )
    expect(createVendorCostCenter).not.toHaveBeenCalled()
  })

  it('submits edited Cost Center money as a cost rate append', async () => {
    vi.mocked(updateVendorCostCenter).mockResolvedValue({ id: 'cost-1' } as never)
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          item={
            {
              id: 'cost-1',
              vendorProductId: 'product-1',
              code: 'TEE-XL',
              name: 'Tee XL',
              sku: 'SKU-1',
              status: 'ACTIVE',
              currency: 'USD',
              baseCostAmount: 1250,
            } as never
          }
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('tab', { name: /Pricing$/ }))
    fireEvent.change(screen.getByLabelText('Base cost'), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(updateVendorCostCenter).toHaveBeenCalled())
    expect(vi.mocked(updateVendorCostCenter).mock.calls[0][2]).toMatchObject({
      costRate: { baseCostAmount: 1500, currency: 'USD' },
    })
    expect(vi.mocked(updateVendorCostCenter).mock.calls[0][2]).not.toHaveProperty('baseCostAmount')
  })

  it('allows changing Cost Center status without sending an empty cost rate', async () => {
    vi.mocked(updateVendorCostCenter).mockResolvedValue({ id: 'cost-1' } as never)
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          item={
            {
              id: 'cost-1',
              vendorProductId: 'product-1',
              code: 'TEE-XL',
              name: 'Tee XL',
              status: 'ACTIVE',
            } as never
          }
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('tab', { name: /Status & Metadata/ }))
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(updateVendorCostCenter).toHaveBeenCalled())
    const payload = vi.mocked(updateVendorCostCenter).mock.calls[0][2]
    expect(payload.status).toBe('INACTIVE')
    expect(payload).not.toHaveProperty('costRate')
  })

  it('preserves Cost Center fields on a detail-less duplicate conflict', async () => {
    vi.mocked(createVendorCostCenter).mockRejectedValue(
      new ApiError('Duplicate key', { status: 409 }),
    )
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Tee XL' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'TEE-XL' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText(
        'A record with this code already exists. Review the form and choose another code.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Tee XL')
    expect(screen.getByLabelText('Code')).toHaveValue('TEE-XL')
  })

  it('closes a dirty Cost Center modal without a discard confirmation', async () => {
    const onCancel = vi.fn()
    render(
      <AppProviders>
        <VendorCostCenterEditorModal
          open
          productId="product-1"
          vendorId="vendor-1"
          onCancel={onCancel}
          onSaved={vi.fn()}
        />
      </AppProviders>,
    )
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Unsaved center' } })
    fireEvent.click(
      within(screen.getByLabelText('Name').closest('[role="dialog"]')!).getByRole('button', {
        name: 'Cancel',
      }),
    )
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
  })
})
