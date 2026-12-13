import dayjs from 'dayjs'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TableColumnsType } from 'antd'
import { Button, Space, Tag } from 'antd'

import {
  CopyableOrderId,
  EmployeeIdentity,
  FormattedDateTime,
  humanizeCode,
  ProductInfoCell,
  ShopSellerCell,
  StatusTag,
} from '@/shared/ui'

import { qcStatusTone } from '../../qcStatusTone'
import type { ProductionTask } from '../api/productionApi'

export type ProductionTab =
  | 'all'
  | 'scale'
  | 'unassigned'
  | 'need_scale'
  | 'qc_rejected'
  | 'unclassified'
  | 'qc_pending'
  | 'qc'
  | 'ready'
  | 'sent'
  | 'blocked'
  | 'cancelled'

export type ViewMode = 'scale' | 'qc' | 'general'

export function tone(status: string) {
  const qcTone = qcStatusTone(status)
  if (qcTone) return qcTone
  if (['PASSED', 'SENT_TO_VENDOR'].includes(status)) return 'operational'
  if (['READY_TO_SEND_VENDOR'].includes(status)) return 'ready'
  if (status === 'NEED_SCALE') return 'processing'
  if (['REJECTED', 'BLOCKED', 'CANCELLED'].includes(status)) return 'critical'
  return 'pending'
}

type ProductionRow = ProductionTask & { orderTasks?: ProductionTask[] }

function sellerIdentity({ seller }: ProductionRow) {
  if (!seller?.name && !seller?.employeeCode) return '-'
  return (
    <EmployeeIdentity
      size="small"
      mode="auto"
      name={seller.name}
      employeeCode={seller.employeeCode}
      avatarUrl={seller.avatarUrl}
    />
  )
}

function channelTag({ orderItem }: ProductionRow) {
  const channel = orderItem?.salesChannelCode
  return channel ? <Tag color={channel === 'AMAZON' ? 'orange' : 'volcano'}>{channel}</Tag> : '-'
}

export interface UseProductionTableColumnsOptions {
  isPng: boolean
  tab: ProductionTab
  viewMode: ViewMode
  allowed: Set<string>
  claimTask: {
    isPending: boolean
    variables?: unknown
    mutate: (taskId: string) => void
  }
}

export function useProductionTableColumns({
  tab,
  viewMode,
  isPng,
  allowed,
  claimTask: { isPending, variables: claimTarget, mutate: claim },
}: UseProductionTableColumnsOptions): TableColumnsType<ProductionRow> {
  const { t } = useTranslation()

  return useMemo<TableColumnsType<ProductionRow>>(() => {
    function difficulty(row: ProductionRow) {
      const allTasks = row.orderTasks || [row]
      const hasHard = allTasks.some(
        (item) =>
          (item.scaleContext?.use?.listing?.scaleDifficulty?.level || 'NORMAL') !== 'NORMAL',
      )
      const level = hasHard
        ? 'HARD'
        : row.scaleContext?.use?.listing?.scaleDifficulty?.level || 'NORMAL'
      return (
        <StatusTag status={level === 'NORMAL' ? 'pending' : 'critical'}>
          {t(`portal.production.scaleDifficulties.${level}`, { defaultValue: level })}
        </StatusTag>
      )
    }

    const sellerAndChannel: TableColumnsType<ProductionRow> = isPng
      ? []
      : [
          {
            title: t('portal.production.columns.seller'),
            width: 170,
            render: (_, row) => sellerIdentity(row),
          },
          {
            title: t('common.channel'),
            width: 100,
            align: 'center',
            render: (_, row) => channelTag(row),
          },
        ]
    const difficultyColumn: TableColumnsType<ProductionRow> = isPng
      ? []
      : [
          {
            title: t('portal.production.columns.scaleDifficulty'),
            width: 96,
            render: (_, row) => difficulty(row),
          },
        ]
    return [
      {
        title: t('portal.production.columns.order'),
        width: isPng ? 220 : 196,
        render: (_, row) => {
          const siblingCount = row.orderTasks?.length || 1
          const order = (
            <Space size={6} wrap={false} align="center">
              <CopyableOrderId value={row.orderItem?.externalOrderId} />
              {siblingCount > 1 ? (
                <Tag data-tone="accent" style={{ marginInlineEnd: 0, fontWeight: 500 }}>
                  {t('portal.shipments.trackingPreview.itemCount', { count: siblingCount })}
                </Tag>
              ) : null}
            </Space>
          )
          return isPng ? <ProductInfoCell title={order} details={channelTag(row)} /> : order
        },
      },
      {
        title: t('taskQueue.shipBy'),
        width: 170,
        render: (_, row) => {
          const active = !['SENT_TO_VENDOR', 'CANCELLED'].includes(row.status)
          const overdue = active && row.shipByDate && dayjs(row.shipByDate).isBefore(dayjs())
          const age = Math.max(0, dayjs().diff(dayjs(row.orderDate || row.createdAt), 'day'))
          return (
            <Space orientation="vertical" size={2}>
              <FormattedDateTime value={row.shipByDate} />
              {overdue ? <Tag color="red">{t('taskQueue.overdue')}</Tag> : null}
              {active && (row.orderDate || row.createdAt) ? (
                <span>{t('taskQueue.age', { days: age })}</span>
              ) : null}
            </Space>
          )
        },
      },
      {
        title: t(isPng ? 'portal.design.shopSeller' : 'portal.production.columns.shop'),
        width: isPng ? 200 : 140,
        render: (_, row) =>
          isPng ? (
            <ShopSellerCell shop={row.shop?.name || row.shopName} seller={row.seller} />
          ) : (
            row.shop?.name || '-'
          ),
      },
      ...sellerAndChannel,
      {
        title: t('portal.production.designType', { defaultValue: 'Design Type' }),
        width: isPng ? 160 : 120,
        align: 'center',
        render: (_, row) => {
          const allTasks = row.orderTasks || [row]
          const types = Array.from(new Set(allTasks.map((item) => item.designType).filter(Boolean)))
          const designTypes = !types.length ? (
            '-'
          ) : (
            <Space size={4} wrap>
              {types.map((dt) => (
                <Tag key={dt} color="magenta">
                  {humanizeCode(dt!)}
                </Tag>
              ))}
            </Space>
          )
          return isPng ? (
            <Space orientation="vertical" size={4}>
              {designTypes}
              {difficulty(row)}
            </Space>
          ) : (
            designTypes
          )
        },
      },
      ...difficultyColumn,
      {
        title: t('portal.production.assignedTo'),
        width: 138,
        render: (_, row) => {
          const allTasks = row.orderTasks || [row]
          const designers = allTasks
            .map((item) => item.assignedDesigner)
            .filter((d): d is NonNullable<typeof d> => Boolean(d?.fullName || d?.employeeCode))
            .filter((d, i, arr) => arr.findIndex((x) => x.employeeCode === d.employeeCode) === i)

          if (designers.length > 0) {
            return (
              <Space orientation="vertical" size={2}>
                {designers.map((designer, idx) => (
                  <EmployeeIdentity
                    key={designer.employeeCode || idx}
                    size="small"
                    mode="code"
                    name={designer.fullName}
                    employeeCode={designer.employeeCode}
                  />
                ))}
              </Space>
            )
          }
          if (
            allTasks.some(
              (item) =>
                !item.assignedDesignUserId &&
                (item.status === 'NEED_SCALE' || item.status === 'QC_REJECTED'),
            ) &&
            (allowed.has('DESIGN:WORK') || allowed.has('PRODUCTION:SCALE_WORK'))
          ) {
            const isClaiming = isPending && allTasks.some((item) => claimTarget === item.id)
            return (
              <Button
                size="small"
                type="link"
                style={{ padding: 0, height: 'auto' }}
                loading={isClaiming}
                onClick={() => {
                  allTasks
                    .filter(
                      (item) =>
                        !item.assignedDesignUserId &&
                        (item.status === 'NEED_SCALE' || item.status === 'QC_REJECTED'),
                    )
                    .forEach((item) => claim(item.id))
                }}
              >
                {t('portal.production.claimShort', { defaultValue: 'Nhận việc' })}
              </Button>
            )
          }
          return t('portal.production.unassigned')
        },
      },
      {
        title: t('portal.production.columns.status'),
        width: 126,
        render: (_, row) => {
          const allTasks = row.orderTasks || [row]
          const statuses = Array.from(
            new Set(
              allTasks.map((item) =>
                viewMode === 'qc' || tab === 'qc' ? item.qcStatus : item.status,
              ),
            ),
          )
          return (
            <Space size={4} wrap>
              {statuses.map((value) => (
                <StatusTag key={value} status={tone(value)}>
                  {t(`portal.production.statuses.${value}`)}
                </StatusTag>
              ))}
            </Space>
          )
        },
      },
    ]
  }, [allowed, claim, claimTarget, isPending, isPng, t, tab, viewMode])
}
