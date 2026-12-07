import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/mapping/api/mappingApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/portal/mapping/api/mappingApi')>()
  return {
    ...actual,
    listMappingRules: vi.fn(),
    listAuthorableShops: vi.fn(),
    previewOrderItem: vi.fn(),
    previewMappingRule: vi.fn(),
    findMappingRuleConflicts: vi.fn(),
    updateMappingRule: vi.fn(),
    previewSellerMappingActivation: vi.fn(),
    activateSellerMapping: vi.fn(),
    getSellerMappingBackfill: vi.fn(),
  }
})
vi.mock('@/features/portal/catalog/api/catalogApi', () => ({ getListingOptions: vi.fn() }))
vi.mock('@/features/portal/vendors/api/vendorApi', () => ({ listVendors: vi.fn() }))

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { getListingOptions } from '@/features/portal/catalog/api/catalogApi'
import {
  activateSellerMapping,
  findMappingRuleConflicts,
  getSellerMappingBackfill,
  listAuthorableShops,
  listMappingRules,
  previewMappingRule,
  previewOrderItem,
  previewSellerMappingActivation,
  updateMappingRule,
} from '@/features/portal/mapping/api/mappingApi'
import {
  MAPPING_RULE_PAGES,
  type MappingRulePageKey,
} from '@/features/portal/mapping/model/mappingPageConfig'
import { MappingRulePage } from '@/features/portal/mapping/pages/MappingRulePage'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import i18n from '@/shared/i18n/i18n'

const account: CurrentAccount = {
  account: { id: 'operator-1', email: 'operator@lng.co', mustChangePassword: false },
  roles: [],
  permissions: ['MAPPING:READ', 'MAPPING:WRITE'],
  scopes: [],
  profileSetupRequired: false,
}

describe('MappingRulePage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    void i18n.changeLanguage('en')
    vi.mocked(listMappingRules).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
    vi.mocked(listAuthorableShops).mockResolvedValue({ canCreateGlobal: true, items: [] })
    vi.mocked(previewOrderItem).mockResolvedValue({
      ready: false,
      skuNormalization: { originalSku: 'NTL-TS-240625-05' },
      skuMapping: { configCode: 'TS1S' },
      productTypeGroup: { id: '69b12f8d99b2e3b197021d76' },
      blockingReasons: ['LISTING_NOT_FOUND'],
    })
    vi.mocked(previewMappingRule).mockResolvedValue({ items: [] })
    vi.mocked(findMappingRuleConflicts).mockResolvedValue({ conflicts: [] })
    vi.mocked(getListingOptions).mockResolvedValue({
      salesChannels: [],
      shops: [],
      productTypeGroups: [{ id: '69b12f8d99b2e3b197021d76', name: 'T-shirt', code: 'TS' }],
      internalTemplates: [],
    })
    vi.mocked(listVendors).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
  })

  it('loads only its rule type and prefills context from the originating item', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          id: 'workspace',
          path: '/portal/mapping/product-mapping',
          loader: () => account,
          element: <MappingRulePage pageKey="product-mapping" />,
        },
      ],
      {
        initialEntries: [
          '/portal/mapping/product-mapping?orderItemId=item-1&configCode=TS1S&returnTo=/portal/mapping/workbench',
        ],
      },
    )
    render(
      <AntdApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntdApp>,
    )

    await waitFor(() =>
      expect(listMappingRules).toHaveBeenCalledWith(
        'skuConfig',
        {
          limit: 20,
          page: 1,
          q: '',
          shopId: undefined,
          status: undefined,
        },
        expect.any(AbortSignal),
      ),
    )
    expect(listMappingRules).toHaveBeenCalledTimes(1)
    expect(previewOrderItem).toHaveBeenCalledWith('item-1')
    expect(screen.getByRole('textbox', { name: 'Config code' })).toHaveValue('TS1S')
    expect((await screen.findAllByText('Product group')).length).toBeGreaterThan(0)
    expect(screen.queryByDisplayValue('69b12f8d99b2e3b197021d76')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens create in a modal and never uses an ObjectID as the rule label', async () => {
    vi.mocked(listMappingRules).mockResolvedValue({
      items: [{ id: '69b12f8d99b2e3b197021d76', status: 'ACTIVE' }],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          id: 'workspace',
          path: '/portal/mapping',
          loader: () => account,
          element: <MappingRulePage pageKey="product-mapping" />,
        },
      ],
      { initialEntries: ['/portal/mapping?tab=product-mapping'] },
    )
    render(
      <AntdApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntdApp>,
    )

    expect((await screen.findAllByText('Unavailable')).length).toBeGreaterThan(0)
    expect(screen.queryByText('69b12f8d99b2e3b197021d76')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Create rule/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('keeps combined parser settings out of product mappings', async () => {
    renderRuleTable()

    fireEvent.click(await screen.findByRole('button', { name: /Create rule/ }))

    expect(
      screen.queryByRole('textbox', { name: 'Product type & color keys' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('textbox', { name: 'Product type & size keys' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Size keys' })).not.toBeInTheDocument()
  })

  const renderRuleTable = (pageKey: MappingRulePageKey = 'product-mapping') => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          id: 'workspace',
          path: '/portal/mapping',
          loader: () => account,
          element: <MappingRulePage pageKey={pageKey} />,
        },
      ],
      { initialEntries: [`/portal/mapping?tab=${pageKey}`] },
    )
    render(
      <AntdApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntdApp>,
    )
  }

  it('opens update from a table row', async () => {
    vi.mocked(listMappingRules).mockResolvedValue({
      items: [{ id: 'rule-1', configCode: 'TS1S', status: 'ACTIVE', priority: 10 }],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    renderRuleTable()

    const row = (await screen.findByText('TS1S')).closest('tr')
    expect(row).not.toBeNull()
    fireEvent.click(row!)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it.each(
    MAPPING_RULE_PAGES.flatMap(({ key, ruleType }) => [
      { key, ruleType, initial: 'ACTIVE', next: 'INACTIVE' } as const,
      { key, ruleType, initial: 'INACTIVE', next: 'ACTIVE' } as const,
    ]),
  )('switches $key from $initial to $next directly', async ({ key, ruleType, initial, next }) => {
    let status: typeof initial | typeof next = initial
    const rule = { id: 'rule-1', configCode: 'TS1S', priority: 10 }
    vi.mocked(listMappingRules).mockImplementation(async () => ({
      items: [{ ...rule, status }],
      pagination: { total: 1, page: 1, limit: 20 },
    }))
    vi.mocked(updateMappingRule).mockImplementationOnce(async () => {
      status = next
      return { ...rule, status }
    })
    renderRuleTable(key)

    const toggle = await screen.findByRole('switch')
    fireEvent.click(toggle)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(updateMappingRule).toHaveBeenCalledWith(ruleType, 'rule-1', { status: next }),
    )
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', String(next === 'ACTIVE')))
  })

  it('locks only the saving switch and keeps its value when the update fails', async () => {
    vi.mocked(listMappingRules).mockResolvedValue({
      items: [
        { id: 'rule-1', configCode: 'TS1S', status: 'ACTIVE' },
        { id: 'rule-2', configCode: 'TS2S', status: 'INACTIVE' },
      ],
      pagination: { total: 2, page: 1, limit: 20 },
    })
    let rejectUpdate!: (error: Error) => void
    vi.mocked(updateMappingRule).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectUpdate = reject
        }),
    )
    renderRuleTable()

    const [first, second] = await screen.findAllByRole('switch')
    fireEvent.click(first!)

    await waitFor(() => expect(first).toBeDisabled())
    expect(second).toBeEnabled()
    fireEvent.click(first!)
    expect(updateMappingRule).toHaveBeenCalledTimes(1)
    rejectUpdate(new Error('Could not update rule'))

    expect(await screen.findByText('Could not update rule')).toBeInTheDocument()
    expect(first).toHaveAttribute('aria-checked', 'true')
    expect(first).toBeEnabled()
  })

  it('requires confirmation of seller impact before enabling and opens backfill status', async () => {
    const rule = {
      id: 'seller-1',
      segmentIndex: 0,
      segmentRole: 'EMPLOYEE',
      outputAction: 'REPLACE_SEGMENT',
      appliesWhenValues: ['J2605'],
      replacementValue: 'J2504',
      ordersEffectiveFrom: '2026-12-03',
      amazonAdsEffectiveFrom: '2026-12-04',
    }
    let enabled = false
    vi.mocked(listMappingRules).mockImplementation(async () => ({
      items: [{ ...rule, status: enabled ? 'ACTIVE' : 'INACTIVE' }],
      pagination: { total: 1, page: 1, limit: 20 },
    }))
    vi.mocked(previewSellerMappingActivation).mockResolvedValue({
      previewId: 'preview-1',
      orders: 49,
      finance: 48,
      ads: 10,
      adsSpendByCurrency: [{ currency: 'USD', spend: 225.79 }],
      ordersEffectiveFrom: rule.ordersEffectiveFrom,
      amazonAdsEffectiveFrom: rule.amazonAdsEffectiveFrom,
    })
    vi.mocked(activateSellerMapping).mockImplementation(async () => {
      enabled = true
      return { ...rule, status: 'ACTIVE' }
    })
    vi.mocked(getSellerMappingBackfill).mockResolvedValue({
      status: 'COMPLETED',
      ordersProcessed: 49,
      financeProcessed: 48,
      adsProcessed: 10,
    })
    renderRuleTable('sku-rules')

    const toggle = await screen.findByRole('switch')
    fireEvent.click(toggle)
    let dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByText('49')).toBeInTheDocument()
    expect(dialog.getByText('48')).toBeInTheDocument()
    expect(dialog.getByText('10')).toBeInTheDocument()
    expect(dialog.getByText('$225.79')).toBeInTheDocument()
    expect(dialog.getByText('2026-12-03')).toBeInTheDocument()
    expect(dialog.getByText('2026-12-04')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(activateSellerMapping).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(updateMappingRule).not.toHaveBeenCalled()

    fireEvent.click(toggle)
    dialog = within(await screen.findByRole('dialog'))
    fireEvent.click(await dialog.findByRole('button', { name: 'Enable rule and start backfill' }))
    await waitFor(() => expect(activateSellerMapping).toHaveBeenCalledWith('seller-1', 'preview-1'))
    expect(await dialog.findByText('Completed')).toBeInTheDocument()
    expect(getSellerMappingBackfill).toHaveBeenCalledWith('seller-1', expect.any(AbortSignal))
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'))

    fireEvent.click(dialog.getByText('Close'))
    fireEvent.click(screen.getByLabelText('Seller mapping backfill'))
    expect(await screen.findByText('Completed')).toBeInTheDocument()
  })

  it('previews an originating order item with the SKU string contract', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
      [
        {
          id: 'workspace',
          path: '/portal/mapping/product-mapping',
          loader: () => account,
          element: <MappingRulePage pageKey="product-mapping" />,
        },
      ],
      { initialEntries: ['/portal/mapping/product-mapping?orderItemId=item-1&configCode=TS1S'] },
    )
    render(
      <AntdApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntdApp>,
    )

    await screen.findByRole('dialog')
    await waitFor(() =>
      expect(screen.getByLabelText('Product group').closest('.ant-select')).toHaveTextContent(
        'T-shirt',
      ),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }))

    await waitFor(() =>
      expect(previewMappingRule).toHaveBeenCalledWith(
        expect.objectContaining({
          samples: ['NTL-TS-240625-05'],
        }),
      ),
    )
  })
})
