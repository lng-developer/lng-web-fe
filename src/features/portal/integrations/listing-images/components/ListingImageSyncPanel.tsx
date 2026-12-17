import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Modal, Progress, Select, Space, Switch, Table, Typography } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { canUseScopedPermission, useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { FeedbackAlert, SectionCard } from '@/shared/ui'

import type { ExtensionManagementAgent } from '../../api/integrationApi'
import type { ImageJob } from '../api/listingImageApi'
import { useListingImageSync } from '../api/useListingImageSync'
import ListingImageJobDetails from './ListingImageJobDetails'

export default function ListingImageSyncPanel({
  account,
  agents,
  shopNames,
  onlineAgentsOnly = false,
}: {
  account: CurrentAccount
  agents: ExtensionManagementAgent[]
  shopNames: Map<string, string>
  onlineAgentsOnly?: boolean
}) {
  const { t } = useTranslation()
  const key = 'listingImageSync.'
  const can = useActionAccess()
  const permission = (shopId: string, mode: 'READ' | 'WRITE', action: string) => {
    const scope = { scopeType: 'shop', scopeId: shopId }
    return can(
      'LISTING_IMAGE_SYNC:' + action,
      canUseScopedPermission(account, 'CATALOG:' + mode, scope),
      scope,
    )
  }
  const permittedAgents = agents.filter(
    (agent) =>
      permission(agent.shopId, 'READ', 'LIST') ||
      permission(agent.shopId, 'WRITE', 'CREATE') ||
      permission(agent.shopId, 'READ', 'LIST_SCHEDULES'),
  )
  const visibleAgents = onlineAgentsOnly
    ? permittedAgents.filter((agent) => agent.status === 'ONLINE')
    : permittedAgents
  const [agentId, setAgentId] = useState<string>()
  const [page, setPage] = useState(1)
  const [confirmAgentId, setConfirmAgentId] = useState<string>()
  const [details, setDetails] = useState<{ jobId: string; page: number }>()
  const selected = visibleAgents.find((agent) => agent.id === agentId) || visibleAgents[0]
  const state = useListingImageSync(permittedAgents.length > 0, page)
  if (!permittedAgents.length) return null
  const schedule = state.schedules.data?.items.find((value) => value.agentId === selected?.id)
  const writable = !!selected && permission(selected.shopId, 'WRITE', 'CREATE')
  const ready = selected?.status === 'ONLINE' && selected?.listingImageSync === true
  const canConfirm = ready && writable && confirmAgentId === selected?.id
  const busy = state.save.isPending || state.create.isPending || state.action.isPending
  const error =
    state.save.error ||
    state.create.error ||
    state.action.error ||
    state.schedules.error ||
    state.jobs.error
  const act = (job: ImageJob, action: 'pause' | 'resume' | 'retry') =>
    state.action.mutate({ jobId: job.id, action })
  return (
    <SectionCard title={t(`${key}title`)}>
      <Space orientation="vertical" className="w-full" size="middle">
        <Typography.Paragraph>{t(`${key}description`)}</Typography.Paragraph>
        {error ? <FeedbackAlert type="error" title={error.message} /> : null}
        {selected ? (
          <Space wrap>
            <Select
              aria-label={t(`${key}agent`)}
              value={selected.id}
              onChange={setAgentId}
              className="min-w-64"
              options={visibleAgents.map((agent) => ({
                value: agent.id,
                label: `${shopNames.get(agent.shopId) || agent.shopId} / ${agent.label}`,
              }))}
            />
            {writable ? (
              <>
                <Switch
                  aria-label={t(`${key}schedule`)}
                  checked={schedule?.enabled ?? false}
                  loading={state.save.isPending}
                  disabled={
                    !permission(selected.shopId, 'WRITE', 'UPDATE_SCHEDULE') ||
                    busy ||
                    state.schedules.isLoading ||
                    (!selected.listingImageSync && !schedule?.enabled)
                  }
                  onChange={(enabled) => state.save.mutate({ agentId: selected.id, enabled })}
                />
                <Typography.Text>{t(`${key}schedule`)}</Typography.Text>
                <Button
                  disabled={!ready || busy || state.jobs.isLoading}
                  onClick={() => setConfirmAgentId(selected.id)}
                >
                  {t(`${key}request`)}
                </Button>
              </>
            ) : null}
          </Space>
        ) : null}
        {!selected ? (
          <FeedbackAlert type="info" title={t('portal.integrations.extension.noAgents')} />
        ) : !selected.listingImageSync ? (
          <FeedbackAlert type="warning" title={t(`${key}upgrade`)} />
        ) : selected.status !== 'ONLINE' ? (
          <FeedbackAlert type="info" title={t(`${key}offline`)} />
        ) : null}
        {schedule?.lastError ? <FeedbackAlert type="warning" title={schedule.lastError} /> : null}
        {schedule?.enabled ? (
          <Typography.Text type="secondary">
            {t(`${key}next`, { time: new Date(schedule.nextRunAt).toLocaleString() })}
          </Typography.Text>
        ) : null}
        <Table<ImageJob>
          rowKey="id"
          size="small"
          loading={state.jobs.isLoading}
          dataSource={state.jobs.data?.items || []}
          scroll={{ x: true }}
          pagination={{
            current: page,
            pageSize: DEFAULT_PAGE_SIZE,
            total: state.jobs.data?.total || 0,
            onChange: setPage,
            showSizeChanger: false,
          }}
          columns={[
            {
              title: t(`${key}shop`),
              key: 'shop',
              render: (_, job) => shopNames.get(job.shopId) || job.shopId,
            },
            {
              title: t(`${key}status`),
              dataIndex: 'status',
              render: (status: string) => t(`${key}statuses.${status}`),
            },
            {
              title: t(`${key}progress`),
              key: 'progress',
              render: (_, job) => (
                <div className="min-w-36">
                  <span>
                    {job.processed} / {job.total}
                  </span>
                  <Progress
                    percent={job.total ? Math.floor((job.processed / job.total) * 100) : 0}
                    showInfo={false}
                    status={job.status === 'PAUSED' ? 'exception' : undefined}
                  />
                </div>
              ),
            },
            {
              title: t(`${key}results`),
              key: 'results',
              render: (_, job) => (
                <>
                  <Typography.Text>
                    {t(`${key}counts`, {
                      updated: job.updated,
                      unchanged: job.unchanged,
                      skipped: job.skipped,
                      failed: job.failed,
                    })}
                  </Typography.Text>
                  {job.errorMessage ? (
                    <div>
                      <Typography.Text type="danger">{job.errorMessage}</Typography.Text>
                    </div>
                  ) : null}
                </>
              ),
            },
            {
              title: t(`${key}actions`),
              key: 'actions',
              render: (_, job) => {
                const writable = (action: string) => permission(job.shopId, 'WRITE', action)
                const canView =
                  permission(job.shopId, 'READ', 'READ') || permission(job.shopId, 'WRITE', 'READ')

                const canRunJob =
                  !busy &&
                  agents.some(
                    (agent) =>
                      (job.autoAssign === true || job.agentId === null
                        ? agent.shopId === job.shopId
                        : agent.id === job.agentId) &&
                      agent.status === 'ONLINE' &&
                      agent.listingImageSync,
                  )

                return (
                  <Space>
                    {canView ? (
                      <Button size="small" onClick={() => setDetails({ jobId: job.id, page: 1 })}>
                        {t(`${key}details`)}
                      </Button>
                    ) : null}
                    {writable('PAUSE') && ['QUEUED', 'RUNNING'].includes(job.status) ? (
                      <Button size="small" disabled={busy} onClick={() => act(job, 'pause')}>
                        {t(`${key}pause`)}
                      </Button>
                    ) : null}
                    {writable('RESUME') && job.status === 'PAUSED' ? (
                      <Button size="small" disabled={!canRunJob} onClick={() => act(job, 'resume')}>
                        {t(`${key}resume`)}
                      </Button>
                    ) : null}
                    {writable('RETRY') &&
                    job.failed > 0 &&
                    ['PAUSED', 'COMPLETED_WITH_ERRORS'].includes(job.status) ? (
                      <Button size="small" disabled={!canRunJob} onClick={() => act(job, 'retry')}>
                        {t(`${key}retry`)}
                      </Button>
                    ) : null}
                  </Space>
                )
              },
            },
          ]}
        />
      </Space>
      <ListingImageJobDetails
        jobId={details?.jobId}
        page={details?.page ?? 1}
        onChangePage={(page) => setDetails((current) => current && { ...current, page })}
        onClose={() => setDetails(undefined)}
      />
      <Modal
        title={t(`${key}request`)}
        open={Boolean(confirmAgentId)}
        onCancel={() => setConfirmAgentId(undefined)}
        okText={t(`${key}start`)}
        cancelText={t('portal.integrations.cancel')}
        confirmLoading={state.create.isPending}
        okButtonProps={{ disabled: !canConfirm }}
        onOk={() => {
          if (selected && canConfirm)
            state.create.mutate(
              { agentId: selected.id, shopId: selected.shopId },
              { onSuccess: () => setConfirmAgentId(undefined) },
            )
        }}
      >
        <Typography.Paragraph>{t(`${key}confirm`)}</Typography.Paragraph>
      </Modal>
    </SectionCard>
  )
}
