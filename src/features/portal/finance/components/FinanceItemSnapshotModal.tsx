import React from 'react'
import { useTranslation } from 'react-i18next'
import { ReloadOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Button, Descriptions, Space, Spin, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { DetailDrawer, FormattedDateTime } from '@/shared/ui'

import { getOrderItemFinanceSnapshot } from '../api/financeApi'
import styles from '../pages/FinanceWorkspacePage.module.scss'
import { formatFinanceMoney } from './financeFormatters'

interface FinanceItemSnapshotModalProps {
  selectedItemId?: string
  canWrite: boolean
  isRecalculatingItem: boolean
  onClose: () => void
  onRecalculateItem: (itemId: string) => void
}

export const FinanceItemSnapshotModal: React.FC<FinanceItemSnapshotModalProps> = ({
  selectedItemId,
  canWrite,
  isRecalculatingItem,
  onClose,
  onRecalculateItem,
}) => {
  const { t } = useTranslation()

  const can = useActionAccess()
  const itemDetail = useQuery({
    queryKey: ['finance', 'order-items', selectedItemId, 'snapshot'],
    queryFn: () => getOrderItemFinanceSnapshot(selectedItemId!),
    enabled: Boolean(selectedItemId) && can('FINANCE_SNAPSHOTS:READ', true),
    retry: false,
  })

  return (
    <DetailDrawer
      width="min(1360px, 92vw)"
      open={Boolean(selectedItemId)}
      title={t('finance.detail.itemSnapshot')}
      onClose={onClose}
      destroyOnClose
      footer={null}
      allowModeToggle
      allowMaximize
    >
      {itemDetail.isLoading ? (
        <Spin />
      ) : itemDetail.data ? (
        <Space orientation="vertical" size="large" className={styles.detail}>
          <Descriptions
            bordered
            column={3}
            size="small"
            items={[
              {
                key: 'revenue',
                label: t('finance.columns.revenue'),
                children: formatFinanceMoney(
                  itemDetail.data.revenue.customerPaidAmount,
                  itemDetail.data.revenue.currency,
                ),
              },
              {
                key: 'cost',
                label: t('finance.columns.cost'),
                children: formatFinanceMoney(
                  itemDetail.data.cost?.totalCostAmount,
                  itemDetail.data.revenue.currency,
                ),
              },
              {
                key: 'profit',
                label: t('finance.columns.profit'),
                children: formatFinanceMoney(
                  itemDetail.data.margin?.grossProfitAmount,
                  itemDetail.data.revenue.currency,
                ),
              },
              {
                key: 'status',
                label: t('finance.columns.status'),
                children: itemDetail.data.snapshotStatus,
              },
              {
                key: 'reason',
                label: t('finance.detail.missingReason'),
                children: itemDetail.data.cost?.missingCostReason
                  ? t(`finance.missingReasons.${itemDetail.data.cost?.missingCostReason}`)
                  : '—',
              },
              {
                key: 'profit-status',
                label: t('finance.detail.profitStatus'),
                children: itemDetail.data.profitStatus || '—',
              },
              {
                key: 'fee-confidence',
                label: t('finance.detail.feeConfidence'),
                children: itemDetail.data.revenue.feeConfidence || '—',
              },
              {
                key: 'cost-basis',
                label: t('finance.detail.costBasis'),
                children: itemDetail.data.cost?.costBasis || '—',
              },
              {
                key: 'rate-card',
                label: t('finance.detail.rateCard'),
                children:
                  itemDetail.data.costRate?.version == null ? (
                    '—'
                  ) : (
                    <Space size={6}>
                      <span>
                        {t('finance.detail.rateVersion', {
                          version: itemDetail.data.costRate.version,
                        })}{' '}
                        ·
                      </span>
                      <FormattedDateTime value={itemDetail.data.costRate.effectiveFrom} />
                    </Space>
                  ),
              },
              {
                key: 'calculated-at',
                label: t('finance.detail.lastRecalculated'),
                children: itemDetail.data.calculatedAt ? (
                  <FormattedDateTime value={itemDetail.data.calculatedAt} />
                ) : (
                  '—'
                ),
              },
            ]}
          />
          <section>
            <Typography.Title level={5}>{t('finance.detail.costLines')}</Typography.Title>
            {(itemDetail.data.costComponents || []).map((line) => (
              <Typography.Paragraph key={line.code}>
                {t(`finance.costComponents.${line.code}`, { defaultValue: line.code })}:{' '}
                {formatFinanceMoney(line.amount, itemDetail.data!.revenue.currency)}
              </Typography.Paragraph>
            ))}
          </section>
          <section>
            <Typography.Title level={5}>{t('finance.detail.sourceReferences')}</Typography.Title>
            {(itemDetail.data.evidence?.sourceReferences || []).length ? (
              itemDetail.data.evidence?.sourceReferences.map((reference, index) => (
                <Typography.Paragraph
                  key={`${reference.importBatchId || reference.sourceRef || 'source'}-${index}`}
                >
                  {reference.sourceKind}: {reference.sourceRef || '—'}
                  {reference.settlementId ? ` · ${reference.settlementId}` : ''}
                  {reference.amount !== undefined
                    ? ` · ${formatFinanceMoney(reference.amount, itemDetail.data!.revenue.currency)}`
                    : ''}
                  {reference.sourceKind === 'FEE' && (reference.amount ?? 0) < 0
                    ? ` · ${t('finance.detail.amazonFeeReversal')}`
                    : ''}
                </Typography.Paragraph>
              ))
            ) : (
              <Typography.Text type="secondary">—</Typography.Text>
            )}
          </section>
          {can(
            'FINANCE_SNAPSHOTS:RECALCULATE_ITEM',
            canWrite,
            itemDetail.data?.shopId
              ? { scopeType: 'shop', scopeId: itemDetail.data.shopId }
              : undefined,
          ) && selectedItemId ? (
            <Button
              icon={<ReloadOutlined />}
              loading={isRecalculatingItem}
              onClick={() => onRecalculateItem(selectedItemId)}
            >
              {t('finance.actions.recalculateItem')}
            </Button>
          ) : null}
        </Space>
      ) : null}
    </DetailDrawer>
  )
}
