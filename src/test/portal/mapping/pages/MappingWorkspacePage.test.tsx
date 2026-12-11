import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/mapping/api/mappingApi', () => ({ getMappingSummary: vi.fn() }))
vi.mock('@/features/portal/mapping/pages/MappingWorkbenchPage', () => ({
  MappingWorkbenchPage: () => <div>Workbench content</div>,
}))
vi.mock('@/features/portal/mapping/pages/MappingRulePage', () => ({
  MappingRulePage: ({ pageKey }: { pageKey: string }) => <div>{pageKey} rules</div>,
}))

import { getMappingSummary } from '@/features/portal/mapping/api/mappingApi'
import { MappingWorkspacePage } from '@/features/portal/mapping/pages/MappingWorkspacePage'
import i18n from '@/shared/i18n/i18n'

describe('MappingWorkspacePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    void i18n.changeLanguage('en')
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
