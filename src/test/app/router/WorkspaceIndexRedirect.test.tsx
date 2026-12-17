import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { WorkspaceIndexRedirect } from '@/app/router/WorkspaceIndexRedirect'

describe('WorkspaceIndexRedirect', () => {
  it.each([
    {
      permissions: ['ORDERS:READ', 'REPORTS:READ'],
      destination: 'portal/dashboard',
      heading: 'Portal dashboard',
    },
    {
      permissions: ['HR_ATTENDANCE:WRITE'],
      destination: 'hr/dashboard',
      heading: 'HR dashboard',
    },
  ])(
    'opens $destination for the signed-in account',
    async ({ permissions, destination, heading }) => {
      const router = createMemoryRouter([
        {
          id: 'workspace',
          path: '/',
          HydrateFallback: () => null,
          loader: () => ({
            account: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
            roles: [],
            permissions,
            scopes: [],
            profileSetupRequired: false,
          }),
          children: [
            { index: true, element: <WorkspaceIndexRedirect /> },
            { path: destination, element: <h1>{heading}</h1> },
            { path: 'portal/orders', element: <h1>Orders</h1> },
          ],
        },
      ])

      render(
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>,
      )

      expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
      expect(router.state.location.pathname).toBe(`/${destination}`)
    },
  )
})
