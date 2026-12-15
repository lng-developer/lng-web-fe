import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { App, Button } from 'antd'

import { refreshClient } from '@/shared/api/client'

const marker = '/release.json'

export function ReleaseNotice({ current }: { current: string }) {
  const { notification } = App.useApp()
  const { t } = useTranslation()
  const { data: release } = useQuery({
    queryKey: ['frontend-release'],
    queryFn: async ({ signal }) => {
      // Read the static marker from this tab's origin even when the API has a separate host.
      const { data } = await refreshClient.get(marker, {
        baseURL: window.location.origin,
        headers: { 'Cache-Control': 'no-cache' },
        signal,
      })
      return typeof data?.releaseId === 'string' ? data.releaseId : null
    },
    refetchInterval: 60_000,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  })

  useEffect(() => {
    if (!release || release === current) return
    notification.info({
      key: marker,
      title: t('app.releaseAvailable'),
      description: t('app.releaseHint'),
      role: 'status',
      placement: 'bottomRight',
      duration: 0,
      actions: (
        <Button type="primary" size="small" onClick={() => window.location.reload()}>
          {t('app.updateNow')}
        </Button>
      ),
    })
    return () => notification.destroy(marker)
  }, [current, notification, release, t])

  return null
}
