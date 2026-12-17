import { useActionAccess } from '@/shared/auth/permissions'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Select, Space, Switch, Table, Typography } from 'antd'

import { FormattedDateTime, SectionCard, StatusTag } from '@/shared/ui'

import type { TrackingProviderProgress, TrackingSyncConfig } from '../api/shipmentApi'
import styles from '../pages/ShipmentWorkbenchPage.module.scss'

export interface TrackingSyncCardProps {
  readonly showTitle?: boolean
  readonly config?: TrackingSyncConfig
  readonly loading: boolean
  readonly saving: boolean
  readonly running: boolean
  readonly onChange: (
    input: Pick<TrackingSyncConfig, 'enabled' | 'intervalMinutes' | 'batchSize'>,
  ) => void
  readonly onRunNow: () => void
}

export function TrackingSyncCard({
  showTitle = true,
  config,
  loading,
  saving,
  running,
  onChange,
  onRunNow,
}: TrackingSyncCardProps) {
  const can = useActionAccess()
  const canConfigure = can('SHIPMENTS:UPDATE_SYNC_CONFIG', true, { scopeType: 'global' })
  const { t } = useTranslation()
  const enabled = config?.enabled ?? false

  return (
    <SectionCard title={showTitle ? t('portal.shipments.trackingSync.title') : undefined}>
      <div className={styles.trackingSync}>
        <div>
          <Typography.Text type="secondary">
            {t('portal.shipments.trackingSync.description')}
          </Typography.Text>
          <div className={styles.trackingSyncMeta}>
            <StatusTag status={enabled ? 'operational' : 'draft'}>
              {t(
                enabled
                  ? 'portal.shipments.trackingSync.enabled'
                  : 'portal.shipments.trackingSync.disabled',
              )}
            </StatusTag>
            {config?.lastRunFinishedAt ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <Typography.Text type="secondary">
                  {t('portal.shipments.trackingSync.lastRunPrefix', { defaultValue: 'Last run:' })}
                </Typography.Text>
                <FormattedDateTime value={config.lastRunFinishedAt} />
              </div>
            ) : null}
          </div>
        </div>
        <Space wrap>
          <Switch
            aria-label={t('portal.shipments.trackingSync.toggle')}
            checked={enabled}
            disabled={!canConfigure || loading || saving || !config}
            onChange={(nextEnabled) => config && onChange({ ...config, enabled: nextEnabled })}
          />
          <Select
            aria-label={t('portal.shipments.trackingSync.interval')}
            className={styles.trackingSyncSelect}
            disabled={!canConfigure || loading || saving || !config}
            options={[5, 15, 30, 60].map((value) => ({
              value,
              label: t('portal.shipments.trackingSync.everyMinutes', { count: value }),
            }))}
            value={config?.intervalMinutes}
            onChange={(intervalMinutes: TrackingSyncConfig['intervalMinutes']) =>
              config && onChange({ ...config, intervalMinutes })
            }
          />
          <Select
            aria-label={t('portal.shipments.trackingSync.batchSize')}
            className={styles.trackingSyncSelect}
            disabled={!canConfigure || loading || saving || !config}
            options={[10, 25, 50, 100].map((value) => ({
              value,
              label: t('portal.shipments.trackingSync.batchSizeValue', { count: value }),
            }))}
            value={config?.batchSize}
            onChange={(batchSize: TrackingSyncConfig['batchSize']) =>
              config && onChange({ ...config, batchSize })
            }
          />
          {can('SHIPMENTS:RUN_SYNC', true, { scopeType: 'global' }) ? (
            <Button loading={running} onClick={onRunNow}>
              {t('portal.shipments.trackingSync.runNow')}
            </Button>
          ) : null}
        </Space>
        {config?.lastRunSummary ? (
          <Typography.Text type="secondary">
            {config.queueEnabled && config.lastRunSummary.queued !== undefined
              ? t('portal.shipments.trackingSync.dispatched', {
                  count: config.lastRunSummary.queued,
                })
              : t('portal.shipments.trackingSync.lastResult', config.lastRunSummary)}
          </Typography.Text>
        ) : null}
        {config?.lastRunSummary?.failedProviders?.length ? (
          <Alert
            type="warning"
            showIcon
            title={t('portal.shipments.trackingSync.dispatchFailed', {
              providers: config.lastRunSummary.failedProviders.join(', '),
            })}
          />
        ) : null}
        {config?.queueEnabled && config.monitoring ? (
          config.monitoring.available ? (
            <>
              <Typography.Text type="secondary">
                {t('portal.shipments.trackingSync.progressHint')}
              </Typography.Text>
              <Table<TrackingProviderProgress>
                size="small"
                rowKey="provider"
                pagination={false}
                scroll={{ x: 820 }}
                dataSource={config.monitoring.providers}
                columns={[
                  { title: t('portal.shipments.trackingSync.provider'), dataIndex: 'provider' },
                  ...(['waiting', 'processing', 'scheduled', 'completed', 'errors'] as const).map(
                    (key) => ({
                      title: t('portal.shipments.trackingSync.' + key),
                      dataIndex: key,
                      align: 'right' as const,
                    }),
                  ),
                  {
                    title: t('portal.shipments.trackingSync.lastAttempt'),
                    dataIndex: 'lastAttemptAt',
                    render: (value: string | null) => <FormattedDateTime value={value} />,
                  },
                ]}
              />
              <Typography.Text type="secondary">
                {t('portal.shipments.trackingSync.capturedAt')}{' '}
                <FormattedDateTime value={config.monitoring.capturedAt} />
              </Typography.Text>
            </>
          ) : (
            <Alert type="warning" showIcon title={t('portal.shipments.trackingSync.unavailable')} />
          )
        ) : null}
      </div>
    </SectionCard>
  )
}
