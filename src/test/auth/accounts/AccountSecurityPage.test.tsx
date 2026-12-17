import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  loadAccount,
  resetAccountPassword,
} from '@/features/auth/accounts/api/accountManagementApi'
import { AccountSecurityPage } from '@/features/auth/accounts/pages/AccountSecurityPage'
import { setAccount, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/auth/accounts/api/accountManagementApi', () => ({
  archiveAccount: vi.fn(),
  loadAccount: vi.fn(),
  resetAccountPassword: vi.fn(),
  revokeAccountSessions: vi.fn(),
  updateAccountStatus: vi.fn(),
}))

describe('AccountSecurityPage', () => {
  afterEach(() => {
    cleanup()
    setAccount(null)
    queryClient.clear()
  })

  beforeEach(async () => {
    queryClient.clear()
    setPermissions(['AUTH:READ', 'AUTH:WRITE'])
    await i18n.changeLanguage('en')
    vi.mocked(loadAccount).mockResolvedValue({
      account: { email: 'linh@lng.local', id: 'account-1', status: 'active' },
    })
    vi.mocked(resetAccountPassword).mockResolvedValue({})
  })

  function renderSecurity() {
    render(
      <MemoryRouter initialEntries={['/auth/accounts/account-1/security']}>
        <AppProviders>
          <Routes>
            <Route path="/auth/accounts/:accountId/security" element={<AccountSecurityPage />} />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )
  }
  const controls = {
    RESET_PASSWORD: 'Reset password',
    REVOKE_SESSIONS: 'Revoke sessions',
    CHANGE_STATUS: 'Deactivate account',
    ARCHIVE: 'Archive account',
  }
  it.each(Object.entries(controls))(
    'only offers %s on an active account',
    async (action, label) => {
      setAccount({
        id: 'caller',
        email: 'caller@example.test',
        actionRbac: true,
        permissions: ['ACCOUNTS:READ', 'ACCOUNTS:' + action],
      })
      renderSecurity()
      expect(await screen.findByRole('button', { name: label })).toBeVisible()
      for (const other of Object.values(controls).filter((name) => name !== label))
        expect(screen.queryByRole('button', { name: other })).toBeNull()
    },
  )
  it('resets a password from the separate security workspace', async () => {
    renderSecurity()
    await screen.findByLabelText('New password')
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }))

    await waitFor(() =>
      expect(resetAccountPassword).toHaveBeenCalledWith('account-1', 'new-password'),
    )
  })
})
