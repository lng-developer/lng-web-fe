import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/mapping/api/mappingApi', () => ({
  getMappingSummary: vi.fn(),
  listMappingRules: vi.fn(),
  listUnmatchedItems: vi.fn(),
}))
vi.mock('@/features/portal/mapping/pages/MappingWorkbenchPage', async () => {
  const { useUnmatchedItemsQuery } = await import('@/features/portal/mapping/hooks')
  return {
    MappingWorkbenchPage: function MockWorkbenchPage() {
      useUnmatchedItemsQuery({ page: 1, limit: 50 })
      return <div>Workbench content</div>
    },
  }
})
vi.mock('@/features/portal/mapping/pages/MappingRulePage', async () => {
  const { useMappingRulesQuery } = await import('@/features/portal/mapping/hooks')
  const { getMappingRulePage } = await import('@/features/portal/mapping/model/mappingPageConfig')
  return {
    MappingRulePage: function MockRulePage({ pageKey }: { pageKey: MappingRulePageKey }) {
      useMappingRulesQuery(getMappingRulePage(pageKey).ruleType, { page: 2, limit: 50, q: 'TEE' })
      return <div>{pageKey} rules</div>
    },
  }
})

import {
  getMappingSummary,
  listMappingRules,
  listUnmatchedItems,
} from '@/features/portal/mapping/api/mappingApi'
import type { MappingRulePageKey } from '@/features/portal/mapping/model/mappingPageConfig'
import { MappingWorkspacePage } from '@/features/portal/mapping/pages/MappingWorkspacePage'
import i18n from '@/shared/i18n/i18n'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'

describe('MappingWorkspacePage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    const emptyPage = { items: [], pagination: { total: 0, page: 1, limit: 50 } }
    vi.mocked(listUnmatchedItems).mockResolvedValue(emptyPage)
    vi.mocked(listMappingRules).mockResolvedValue(emptyPage)
    vi.mocked(getMappingSummary).mockResolvedValue({
      readyPlanCount: 0,
      confirmedPlanCount: 0,
      totalPlanCount: 0,
      blockedSampleCount: 0,
      missingSkuConfigCount: 0,
      missingSemanticRuleCount: 0,
      missingVendorProductCount: 0,
      missingVendorCostCenterCount: 0,
      ambiguousSkuConfigCount: 0,
    })
  })

  it('refreshes the active mapping table using its current filters and page', async () => {
    const refreshSlot = document.createElement('div')
    const router = createMemoryRouter(
      [{ path: '/portal/mapping', element: <MappingWorkspacePage /> }],
      { initialEntries: ['/portal/mapping'] },
    )
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <AntdApp>
        <QueryClientProvider client={client}>
          <WorkspaceRefreshContext.Provider value={refreshSlot}>
            <RouterProvider router={router} />
          </WorkspaceRefreshContext.Provider>
        </QueryClientProvider>
      </AntdApp>,
    )

    const refresh = within(refreshSlot).getByRole('button', { name: 'Refresh page data' })
    await waitFor(() => expect(listUnmatchedItems).toHaveBeenCalledTimes(1))
    fireEvent.click(refresh)
    await waitFor(() => expect(listUnmatchedItems).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(refresh).toBeEnabled())

    fireEvent.click(screen.getByRole('tab', { name: 'Config Cost Center' }))
    await waitFor(() => expect(listMappingRules).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Workbench content')).toBeInTheDocument()
    fireEvent.click(refresh)
    await waitFor(() => expect(listMappingRules).toHaveBeenCalledTimes(2))
    expect(listMappingRules).toHaveBeenLastCalledWith(
      'skuConfig',
      { page: 2, limit: 50, q: 'TEE' },
      expect.any(AbortSignal),
    )
    expect(listUnmatchedItems).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['en', 'SKU Mapping', 'Config Cost Center', 'Mapping Cost Center'],
    ['vi', 'Ánh xạ SKU', 'Cấu hình trung tâm chi phí', 'Ánh xạ trung tâm chi phí'],
  ])(
    'uses the mapping tab names and retains visited content in %s',
    async (locale, skuTab, configTab, mappingTab) => {
      await i18n.changeLanguage(locale)
      const router = createMemoryRouter(
        [{ path: '/portal/mapping', element: <MappingWorkspacePage /> }],
        { initialEntries: ['/portal/mapping?tab=workbench'] },
      )
      render(
        <AntdApp>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <RouterProvider router={router} />
          </QueryClientProvider>
        </AntdApp>,
      )

      expect(await screen.findByText('Workbench content')).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: skuTab })).toBeVisible()
      expect(screen.getByRole('tab', { name: mappingTab })).toBeVisible()
      screen.getByRole('tab', { name: configTab }).click()

      expect(await screen.findByText('product-mapping rules')).toBeInTheDocument()
      expect(screen.getByText('Workbench content')).toBeInTheDocument()
    },
  )
})
