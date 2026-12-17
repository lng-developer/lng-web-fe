import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import { formatDocumentTitle, resolvePageTitle } from '@/app/layout/pageTitle'
import type { NavigationGroup } from '@/app/layout/appNavigation'
import i18n from '@/shared/i18n/i18n'

describe('pageTitle', () => {
  describe('formatDocumentTitle', () => {
    it('formats title with app name', () => {
      expect(formatDocumentTitle('Monitoring', 'Ecomatrix')).toBe('Monitoring | Ecomatrix')
      expect(formatDocumentTitle('Giám sát', 'Ecomatrix')).toBe('Giám sát | Ecomatrix')
    })

    it('returns app name when title is empty or nullish', () => {
      expect(formatDocumentTitle('', 'Ecomatrix')).toBe('Ecomatrix')
      expect(formatDocumentTitle('   ', 'Ecomatrix')).toBe('Ecomatrix')
      expect(formatDocumentTitle(undefined, 'Ecomatrix')).toBe('Ecomatrix')
      expect(formatDocumentTitle(null, 'Ecomatrix')).toBe('Ecomatrix')
      expect(formatDocumentTitle()).toBe('Ecomatrix')
    })

    it('formats unread count badge in document title', () => {
      expect(formatDocumentTitle('Orders', 'Ecomatrix', 3)).toBe('(3) Orders | Ecomatrix')
      expect(formatDocumentTitle('Orders', 'Ecomatrix', 99)).toBe('(99) Orders | Ecomatrix')
      expect(formatDocumentTitle('Orders', 'Ecomatrix', 150)).toBe('(99+) Orders | Ecomatrix')
      expect(formatDocumentTitle('', 'Ecomatrix', 5)).toBe('(5) Ecomatrix')
      expect(formatDocumentTitle('Orders', 'Ecomatrix', 0)).toBe('Orders | Ecomatrix')
      expect(formatDocumentTitle('Orders', 'Ecomatrix', -1)).toBe('Orders | Ecomatrix')
    })
  })

  describe('resolvePageTitle', () => {
    it('resolves monitoring routes correctly across /portal and /auth aliases', () => {
      expect(resolvePageTitle('/portal/monitoring')).toBe('Monitoring')
      expect(resolvePageTitle('/auth/monitoring')).toBe('Monitoring')
      expect(resolvePageTitle('/portal/monitoring/tab')).toBe('Monitoring')
    })

    it('resolves audit log routes correctly across /portal and /auth aliases', () => {
      expect(resolvePageTitle('/portal/audit')).toBe('Audit log')
      expect(resolvePageTitle('/auth/audit-log')).toBe('Audit log')
    })

    it('resolves workbench and catalog subroutes', () => {
      expect(resolvePageTitle('/portal/orders')).toBe('Orders')
      expect(resolvePageTitle('/portal/orders/123')).toBe('Orders')
      expect(resolvePageTitle('/portal/team-tasks')).toBe('Team Tasks')
      expect(resolvePageTitle('/portal/mapping')).toBe('Config cost')
      expect(resolvePageTitle('/portal/catalog')).toBe('Catalog')
      expect(resolvePageTitle('/portal/catalog/templates')).toBe('Internal Templates')
      expect(resolvePageTitle('/portal/catalog/product-types')).toBe('Product Types')
    })

    it('uses the Clients & Automation title for Extension Clients', () => {
      expect(resolvePageTitle('/portal/extensions/clients')).toBe('Clients & Automation')
      expect(resolvePageTitle('/portal/extensions/tracking')).toBe('Tracking Center')
      expect(resolvePageTitle('/portal/extensions/logs')).toBe('Sync Jobs & Logs')
    })

    it('uses the localized Config cost title for the mapping workspace', () => {
      expect(resolvePageTitle('/portal/mapping', { t: i18n.getFixedT('en') })).toBe('Config cost')
      expect(resolvePageTitle('/portal/mapping', { t: i18n.getFixedT('vi') })).toBe(
        'Cấu hình chi phí',
      )
    })

    it('resolves logistics, finance, and design routes', () => {
      expect(resolvePageTitle('/portal/shipments')).toBe('Shipments')
      expect(resolvePageTitle('/portal/fulfillment')).toBe('Fulfillment')
      expect(resolvePageTitle('/portal/design')).toBe('Design')
      expect(resolvePageTitle('/portal/design/idea-tasks')).toBe('Idea Tasks')
      expect(resolvePageTitle('/portal/design/psd-tasks')).toBe('PSD Tasks')
      expect(resolvePageTitle('/portal/design/png-tasks')).toBe('PNG Tasks')
      expect(resolvePageTitle('/portal/design/amazon')).toBe('Amazon tasks')
      expect(resolvePageTitle('/portal/design/etsy')).toBe('Etsy tasks')
      expect(resolvePageTitle('/portal/design/files')).toBe('Design files')
      expect(resolvePageTitle('/portal/design/scores')).toBe('Design Scores')
      expect(resolvePageTitle('/portal/finance')).toBe('Finance')
      expect(resolvePageTitle('/portal/finance/settlements')).toBe('Settlement')
    })

    it('resolves auth, security, and hr routes', () => {
      expect(resolvePageTitle('/auth/accounts/acc-1/security')).toBe('Security')
      expect(resolvePageTitle('/auth/accounts/acc-1')).toBe('Account Detail')
      expect(resolvePageTitle('/auth/accounts')).toBe('Accounts')
      expect(resolvePageTitle('/hr/me/schedule')).toBe('Schedule')
      expect(resolvePageTitle('/hr/me/attendance')).toBe('Attendance')
    })

    it('translates title when t function is provided', () => {
      const mockT = ((key: string, opts?: { defaultValue?: string }) => {
        if (key === 'shell.navigation.monitoring') return 'Giám sát'
        if (key === 'shell.navigation.auditLog') return 'Nhật ký hệ thống'
        if (key === 'legacyMenu.clientsAutomation') return 'Máy trạm & Tự động'
        return opts?.defaultValue ?? key
      }) as unknown as TFunction

      expect(resolvePageTitle('/portal/monitoring', { t: mockT })).toBe('Giám sát')
      expect(resolvePageTitle('/auth/monitoring', { t: mockT })).toBe('Giám sát')
      expect(resolvePageTitle('/portal/audit', { t: mockT })).toBe('Nhật ký hệ thống')
      expect(resolvePageTitle('/portal/extensions/clients', { t: mockT })).toBe(
        'Máy trạm & Tự động',
      )
    })

    it('falls back to group item when not in static route patterns', () => {
      const groups: NavigationGroup[] = [
        {
          key: 'custom',
          labelKey: 'custom',
          items: [
            {
              key: 'custom-feature',
              path: '/portal/custom-path',
              labelKey: 'shell.navigation.customPath',
            },
          ],
        },
      ]

      const mockT = ((key: string) =>
        key === 'shell.navigation.customPath' ? 'Custom Path' : key) as unknown as TFunction

      expect(
        resolvePageTitle('/portal/custom-path', {
          groups,
          t: mockT,
        }),
      ).toBe('Custom Path')
    })

    it('falls back to Dashboard for unknown routes', () => {
      expect(resolvePageTitle('/unknown/unmapped/path')).toBe('Dashboard')
    })
  })
})
