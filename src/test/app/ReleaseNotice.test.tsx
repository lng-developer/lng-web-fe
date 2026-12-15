import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConfigProvider } from 'antd'
import { afterEach, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { ReleaseNotice } from '@/app/ReleaseNotice'
import { refreshClient } from '@/shared/api/client'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

afterEach(() => {
  vi.restoreAllMocks()
  queryClient.clear()
})

it('offers a manual update without resetting an open form, then clears it on rollback', async () => {
  const get = vi.spyOn(refreshClient, 'get').mockResolvedValue({ data: { releaseId: 'old' } })
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <input aria-label="draft" />
        <ReleaseNotice current="old" />
      </AppProviders>
    </ConfigProvider>,
  )
  await waitFor(() => expect(queryClient.getQueryData(['frontend-release'])).toBe('old'))
  const release = queryClient.getQueryCache().find({ queryKey: ['frontend-release'] })
  expect(release?.isStale()).toBe(false)
  release?.onFocus()
  expect(get).toHaveBeenCalledTimes(1)
  expect(get).toHaveBeenCalledWith(
    '/release.json',
    expect.objectContaining({ baseURL: window.location.origin }),
  )
  const label = i18n.t('app.updateNow')
  expect(screen.queryByText(label)).toBeNull()
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'work in progress' } })
  get.mockResolvedValue({ data: { releaseId: 'new' } })
  await queryClient.invalidateQueries({ queryKey: ['frontend-release'] })
  expect(await screen.findByRole('button', { name: label })).toBeTruthy()
  expect(input).toHaveProperty('value', 'work in progress')
  get.mockResolvedValue({ data: { releaseId: 'old' } })
  await queryClient.invalidateQueries({ queryKey: ['frontend-release'] })
  await waitFor(() => expect(screen.queryByText(label)).toBeNull())
})
