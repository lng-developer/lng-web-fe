import { describe, expect, it } from 'vitest'

import { readEnv } from '@/shared/config/env'

describe('readEnv', () => {
  it('uses safe defaults when optional values are missing', () => {
    expect(readEnv({ DEV: false })).toEqual({
      apiBaseUrl: '',
      chatSocketUrl: '',
      uploadApiBaseUrl: '',
      appName: 'Ecomatrix',
      isDev: false,
      googleClientId: '',
      microsoftClientId: '',
      microsoftTenantId: 'common',
    })
  })

  it('removes trailing slashes from the configured API base URL', () => {
    expect(
      readEnv({
        DEV: true,
        VITE_API_BASE_URL: 'https://api.example.test///',
        VITE_APP_NAME: 'LNG Operations',
      }),
    ).toEqual({
      apiBaseUrl: 'https://api.example.test',
      chatSocketUrl: 'https://api.example.test',
      uploadApiBaseUrl: 'https://api.example.test',
      appName: 'LNG Operations',
      isDev: true,
      googleClientId: '',
      microsoftClientId: '',
      microsoftTenantId: 'common',
    })
  })

  it('allows upload API base URL to use a different origin', () => {
    expect(
      readEnv({
        DEV: false,
        VITE_API_BASE_URL: 'https://app.example.test/api/',
        VITE_UPLOAD_API_BASE_URL: 'https://uploads.example.test///',
      }),
    ).toMatchObject({
      uploadApiBaseUrl: 'https://uploads.example.test',
    })
  })

  it('allows development chat sockets to connect directly to the local backend', () => {
    expect(
      readEnv({
        DEV: true,
        VITE_DEV_CHAT_SOCKET_URL: 'http://127.0.0.1:3000/',
      }),
    ).toMatchObject({
      apiBaseUrl: '',
      chatSocketUrl: 'http://127.0.0.1:3000',
    })
  })

  it('uses the API base URL for chat sockets in a production build', () => {
    expect(
      readEnv({
        DEV: false,
        VITE_API_BASE_URL: 'https://api.example.test',
        VITE_DEV_CHAT_SOCKET_URL: 'http://127.0.0.1:3000',
      }).chatSocketUrl,
    ).toBe('https://api.example.test')
  })
})
