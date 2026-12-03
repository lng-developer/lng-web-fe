/** @vitest-environment jsdom */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  create: vi.fn(),
}))

vi.mock('@azure/msal-browser', () => ({
  PublicClientApplication: class {
    initialize = mocks.initialize

    constructor(config: unknown) {
      mocks.create(config)
    }
  },
}))

describe('getMsalInstance', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
  })

  it('shares initialization and retries when initialization failed', async () => {
    mocks.initialize
      .mockRejectedValueOnce(new Error('SDK unavailable'))
      .mockResolvedValue(undefined)
    const { getMsalInstance } = await import('@/features/auth/microsoft/msalClient')

    const first = getMsalInstance()
    const second = getMsalInstance()
    expect(first).toBe(second)
    await expect(first).rejects.toThrow('SDK unavailable')
    expect(mocks.create).toHaveBeenCalledTimes(1)

    const client = await getMsalInstance()
    await expect(getMsalInstance()).resolves.toBe(client)
    expect(mocks.create).toHaveBeenCalledTimes(2)
  })
})
