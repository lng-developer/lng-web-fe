import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ExtensionManagementAgent } from '@/features/portal/integrations/api/integrationApi'
import { ExtensionTrackingScheduleRow } from '@/features/portal/integrations/components/ExtensionAutomationScheduleRows'
import { AppProviders } from '@/app/providers/AppProviders'
import { ListingQcActions } from '@/features/portal/catalog/components/ListingQcActions'
import type { Listing } from '@/features/portal/catalog/api/catalogApi'
import { RuleInventoryPanel } from '@/features/portal/mapping/components/RuleInventoryPanel'
import { VendorWorkspaceVendorsTabPage } from '@/features/portal/vendors/pages/VendorWorkspaceVendorsTabPage'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

function grant(permissions: string[], scoped: string[] = []) {
  useAuthStore.getState().setAuthData({
    account: {
      id: 'viewer',
      email: 'test@example.com',
      actionRbac: true,
      permissions,
      scopes: [
        {
          scopeType: 'shop',
          scopeId: 'a',
          assignmentId: 'assigned',
          resourceId: null,
          roles: [],
          permissions: scoped,
        },
      ],
    },
  })
}
afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('commerce action visibility', () => {
  it.each([
    ['VENDORS:CREATE'],
    ['VENDORS:UPDATE'],
    ['VENDOR_INTEGRATIONS:READ_CONFIG'],
    ['VENDOR_TEMPLATES:IMPORT'],
    ['VENDORS:LIST'],
  ])('vendor action %s is isolated', (code) => {
    grant([code])
    render(
      <MemoryRouter>
        <AppProviders>
          <VendorWorkspaceVendorsTabPage
            canWrite
            searchVendors=""
            vendorsPage={1}
            vendorsPageSize={10}
            vendors={[
              {
                id: 'v',
                code: 'V',
                name: 'Acme',
                providerKey: null,
                status: 'ACTIVE',
                fulfillmentType: 'POD',
              },
            ]}
            vendorsLoading={false}
            vendorsTotal={1}
            vendorsError={undefined}
            onSearchVendorsChange={vi.fn()}
            onVendorStatusChange={vi.fn()}
            onVendorsPageChange={vi.fn()}
            onAddVendor={vi.fn()}
            onOpenCatalogImport={vi.fn()}
            onEditVendor={vi.fn()}
            onOpenIntegration={vi.fn()}
          />
        </AppProviders>
      </MemoryRouter>,
    )
    for (const [key, permission] of [
      ['addVendor', 'VENDORS:CREATE'],
      ['editVendor', 'VENDORS:UPDATE'],
      ['configureIntegration', 'VENDOR_INTEGRATIONS:READ_CONFIG'],
      ['catalogImport.title', 'VENDOR_TEMPLATES:IMPORT'],
    ]) {
      const label = i18n.t('portal.vendors.' + key, { name: 'Acme' })
      expect(Boolean(screen.queryByLabelText(label) || screen.queryByText(label))).toBe(
        code === permission,
      )
    }
    expect(Boolean(screen.queryByRole('switch', { hidden: true }))).toBe(code === 'VENDORS:UPDATE')
  })
  it.each(['APPROVE', 'REJECT', 'UPDATE'])('listing QC isolates %s', (action) => {
    grant([], ['LISTINGS:' + action])
    render(
      <AppProviders>
        {['a', 'b'].map((shopId) => (
          <div key={shopId} data-testid={shopId}>
            <ListingQcActions
              canWrite
              listing={{ id: 'test', shopId, qcStatus: 'DRAFT' } as Listing}
            />
          </div>
        ))}
      </AppProviders>,
    )
    const a = within(screen.getByTestId('a'))
    expect(Boolean(a.queryByText(i18n.t('portal.catalog.approve')))).toBe(action === 'APPROVE')
    expect(Boolean(a.queryByText(i18n.t('portal.catalog.reject')))).toBe(action === 'REJECT')
    expect(within(screen.getByTestId('b')).queryAllByRole('button')).toHaveLength(0)
  })
  it.each(['CREATE', 'UPDATE', 'LIST'])('mapping %s only applies to the granted shop', (action) => {
    grant([], ['SKU_CONFIG_RULES:' + action])
    render(
      <RuleInventoryPanel
        canWrite
        resource="SKU_CONFIG_RULES"
        type="skuConfig"
        rules={['a', 'b'].map((shopId) => ({
          id: shopId,
          shopId,
          configCode: 'ROW-' + shopId,
          status: 'ACTIVE',
        }))}
        search=""
        onCreate={vi.fn()}
        onHistory={vi.fn()}
        onSearchChange={vi.fn()}
        onSelect={vi.fn()}
        onStatusChange={vi.fn()}
        onToggleStatus={vi.fn()}
      />,
    )
    expect(Boolean(screen.queryByText(i18n.t('mapping.actions.createRule')))).toBe(
      action === 'CREATE',
    )
    for (const shop of ['a', 'b']) {
      const row = within(screen.getByText('ROW-' + shop).closest('tr')!)
      expect(Boolean(row.queryByRole('switch'))).toBe(action === 'UPDATE' && shop === 'a')
      expect(Boolean(row.queryByRole('button', { name: i18n.t('mapping.actions.edit') }))).toBe(
        action === 'UPDATE' && shop === 'a',
      )
    }
  })
})

describe('tracking schedule permissions', () => {
  const upload = 'EXTENSION_COMMANDS:UPLOAD_TRACKING'
  it.each([
    { permissions: ['TRACKING_SCHEDULES:RUN', upload], run: true, edit: false },
    { permissions: ['TRACKING_SCHEDULES:UPDATE', upload], run: false, edit: true },
    {
      permissions: ['TRACKING_SCHEDULES:UPDATE', 'TRACKING_SCHEDULES:RUN'],
      run: false,
      edit: false,
    },
  ])('separates run and update for $permissions', ({ permissions, run, edit }) => {
    grant([], permissions)
    render(
      <AppProviders>
        <ExtensionTrackingScheduleRow
          agent={{ id: 'x', status: 'ONLINE', shopId: 'a' } as ExtensionManagementAgent}
          account={useAuthStore.getState().account as unknown as CurrentAccount}
          canWriteOrders={false}
          onRequestTrackingScheduleNow={vi.fn()}
        />
      </AppProviders>,
    )
    expect(
      !!screen.queryByLabelText(i18n.t('portal.integrations.extension.uploadTrackingNow')),
    ).toBe(run)
    expect(
      !!screen.queryByLabelText(i18n.t('portal.integrations.extension.configureTrackingSchedule')),
    ).toBe(edit)
  })
})
