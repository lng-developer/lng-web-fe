import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Empty, Segmented, Table, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { SectionCard } from '@/shared/ui'

import type {
  CashFlowDailySettlementActivity,
  CashFlowDailyTransaction,
  CashFlowPayoutByDepositDate,
  CashFlowReleaseScheduleDay,
  CashFlowSummary,
} from '../api/financeApi'
import { formatFinanceMoney } from './financeFormatters'
import styles from './CashFlowDailyPanels.module.scss'

type DailyBasis = 'TRANSACTIONS' | 'RELEASE_SCHEDULE' | 'SETTLEMENT' | 'DEPOSIT'

interface CashFlowDailyPanelsProps {
  readonly summaries: readonly CashFlowSummary[]
  readonly dailyTransactions: readonly CashFlowDailyTransaction[]
  readonly dailySettlementActivity: readonly CashFlowDailySettlementActivity[]
  readonly payoutByDepositDate: readonly CashFlowPayoutByDepositDate[]
  readonly releaseScheduleByDate: readonly CashFlowReleaseScheduleDay[]
  readonly selectedDay?: string | null
  readonly selectedReleaseDate?: string | null
  readonly onSelectDay: (day: string, basis: 'TRANSACTIONS' | 'SETTLEMENT' | 'DEPOSIT') => void
  readonly onSelectReleaseDate: (releaseDate: string) => void
}

function shortDate(day: string) {
  return day.length >= 10 ? `${day.slice(8, 10)}/${day.slice(5, 7)}` : day
}

function SettlementWaterfallCard({ summary }: { summary: CashFlowSummary }) {
  const { t } = useTranslation()
  const refundAndChargeback =
    (summary.settlementRefundAmount ?? 0) + (summary.settlementChargebackAmount ?? 0)
  const steps = [
    {
      key: 'principal',
      label: t('finance.cashFlowLabels.principal'),
      amount: summary.settlementPrincipalAmount ?? 0,
      kind: 'positive' as const,
    },
    {
      key: 'shipping',
      label: t('finance.cashFlowLabels.shipping'),
      amount: summary.settlementShippingAmount ?? 0,
      kind: 'positive' as const,
    },
    {
      key: 'itemFees',
      label: t('finance.cashFlowLabels.itemFees'),
      amount: summary.settlementItemFeesAmount ?? 0,
      kind: 'negative' as const,
    },
    {
      key: 'refund',
      label: t('finance.cashFlowLabels.refundAndChargeback'),
      amount: refundAndChargeback,
      kind: 'negative' as const,
    },
    {
      key: 'ads',
      label: t('finance.cashFlowLabels.adsCost'),
      amount: summary.settlementAdsAmount ?? 0,
      kind: 'negative' as const,
    },
    ...(summary.settlementOtherAmount
      ? [
          {
            key: 'other',
            label: t('finance.cashFlowLabels.otherActivity'),
            amount: summary.settlementOtherAmount,
            kind:
              summary.settlementOtherAmount >= 0 ? ('positive' as const) : ('negative' as const),
          },
        ]
      : []),
    {
      key: 'payout',
      label: t('finance.cashFlowLabels.netPayout'),
      amount: summary.settlementPayoutAmount,
      kind: 'total' as const,
    },
  ]

  const hasData = steps.some((step) => step.amount !== 0)
  const maxAbs = Math.max(...steps.map((step) => Math.abs(step.amount)), 1)

  if (!hasData) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t('finance.cashFlowLabels.noDailyData')}
      />
    )
  }

  return (
    <div className={styles.waterfallList}>
      {steps.map((step) => {
        const pct = Math.min(
          100,
          Math.max(step.amount === 0 ? 0 : 3, (Math.abs(step.amount) / maxAbs) * 100),
        )
        const barClass =
          step.kind === 'total'
            ? styles.waterfallBarTotal
            : step.kind === 'positive'
              ? styles.waterfallBarPositive
              : styles.waterfallBarNegative
        return (
          <div
            key={step.key}
            className={`${styles.waterfallRow} ${step.kind === 'total' ? styles.waterfallDivider : ''}`}
          >
            <div className={styles.waterfallHeader}>
              <Typography.Text strong={step.kind === 'total'}>{step.label}</Typography.Text>
              <span
                className={`${styles.waterfallAmount} ${
                  step.kind === 'positive'
                    ? styles.positive
                    : step.kind === 'negative' && step.amount < 0
                      ? styles.negative
                      : ''
                }`}
              >
                {formatFinanceMoney(step.amount, summary.currency)}
              </span>
            </div>
            <div className={styles.waterfallTrack}>
              <div className={`${styles.waterfallBar} ${barClass}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function CashFlowDailyPanels({
  summaries,
  dailyTransactions,
  dailySettlementActivity,
  payoutByDepositDate,
  releaseScheduleByDate,
  selectedDay,
  selectedReleaseDate,
  onSelectDay,
  onSelectReleaseDate,
}: CashFlowDailyPanelsProps) {
  const { t } = useTranslation()
  const currencies = useMemo(() => {
    const set = new Set<string>()
    summaries.forEach((s) => set.add(s.currency))
    dailyTransactions.forEach((r) => set.add(r.currency))
    dailySettlementActivity.forEach((r) => set.add(r.currency))
    payoutByDepositDate.forEach((r) => set.add(r.currency))
    releaseScheduleByDate.forEach((r) => set.add(r.currency))
    return [...set]
  }, [
    summaries,
    dailyTransactions,
    dailySettlementActivity,
    payoutByDepositDate,
    releaseScheduleByDate,
  ])

  const [selectedCurrency, setSelectedCurrency] = useState<string>()
  const activeCurrency =
    selectedCurrency && currencies.includes(selectedCurrency)
      ? selectedCurrency
      : (currencies[0] ?? 'USD')

  const [basis, setBasis] = useState<DailyBasis>('TRANSACTIONS')

  const activeSummary = summaries.find((s) => s.currency === activeCurrency)
  const txRows = useMemo(
    () => dailyTransactions.filter((r) => r.currency === activeCurrency),
    [dailyTransactions, activeCurrency],
  )
  const relRows = useMemo(
    () => releaseScheduleByDate.filter((r) => r.currency === activeCurrency),
    [releaseScheduleByDate, activeCurrency],
  )
  const setRows = useMemo(
    () => dailySettlementActivity.filter((r) => r.currency === activeCurrency),
    [dailySettlementActivity, activeCurrency],
  )
  const depRows = useMemo(
    () => payoutByDepositDate.filter((r) => r.currency === activeCurrency),
    [payoutByDepositDate, activeCurrency],
  )

  const txColumns: TableColumnsType<CashFlowDailyTransaction> = [
    {
      title: t('finance.cashFlowLabels.day'),
      dataIndex: 'date',
      width: 105,
    },
    {
      title: t('finance.cashFlowLabels.DEFERRED'),
      dataIndex: 'deferredNetAmount',
      align: 'right',
      render: (value: number) => (
        <span className={styles.warningText}>{formatFinanceMoney(value, activeCurrency)}</span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.RELEASED'),
      dataIndex: 'releasedNetAmount',
      align: 'right',
      render: (value: number) => (
        <span className={value >= 0 ? styles.positive : styles.negative}>
          {formatFinanceMoney(value, activeCurrency)}
        </span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.txCount'),
      align: 'right',
      width: 80,
      render: (_, row) => row.deferredCount + row.releasedCount,
    },
  ]

  const setColumns: TableColumnsType<CashFlowDailySettlementActivity> = [
    { title: t('finance.cashFlowLabels.day'), dataIndex: 'date', width: 105 },
    {
      title: t('finance.cashFlowLabels.orderNet'),
      dataIndex: 'orderNetAmount',
      align: 'right',
      render: (v: number) => (
        <span className={styles.positive}>{formatFinanceMoney(v, activeCurrency)}</span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.adsCost'),
      dataIndex: 'adsAmount',
      align: 'right',
      render: (v: number) => (
        <span className={v < 0 ? styles.negative : ''}>
          {formatFinanceMoney(v, activeCurrency)}
        </span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.refundAndChargeback'),
      align: 'right',
      render: (_, row) => {
        const val = row.refundAmount + row.chargebackAmount
        return (
          <span className={val < 0 ? styles.negative : ''}>
            {formatFinanceMoney(val, activeCurrency)}
          </span>
        )
      },
    },
    {
      title: t('finance.cashFlowLabels.netAmount'),
      dataIndex: 'netAmount',
      align: 'right',
      render: (v: number) => (
        <strong className={v >= 0 ? styles.positive : styles.negative}>
          {formatFinanceMoney(v, activeCurrency)}
        </strong>
      ),
    },
  ]

  const depColumns: TableColumnsType<CashFlowPayoutByDepositDate> = [
    { title: t('finance.cashFlowLabels.depositDate'), dataIndex: 'date', width: 120 },
    {
      title: t('finance.cashFlowLabels.settlementCount'),
      dataIndex: 'settlementCount',
      align: 'right',
      width: 76,
    },
    {
      title: t('finance.cashFlowLabels.settlementPayout'),
      dataIndex: 'payoutAmount',
      align: 'right',
      render: (v: number) => <strong>{formatFinanceMoney(v, activeCurrency)}</strong>,
    },
    {
      title: t('finance.cashFlowLabels.reconciledAmount'),
      dataIndex: 'reconciledAmount',
      align: 'right',
      render: (v: number) => (
        <span className={styles.positive}>{formatFinanceMoney(v, activeCurrency)}</span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.openAmount'),
      dataIndex: 'openAmount',
      align: 'right',
      render: (v: number) => (
        <span className={v > 0 ? styles.warningText : ''}>
          {formatFinanceMoney(v, activeCurrency)}
        </span>
      ),
    },
  ]

  const relColumns: TableColumnsType<CashFlowReleaseScheduleDay> = [
    {
      title: t('finance.cashFlowLabels.expectedReleaseDate'),
      dataIndex: 'date',
      width: 140,
      render: (value: string) =>
        value === 'UNSCHEDULED' ? t('finance.cashFlowLabels.unscheduledRelease') : value,
    },
    {
      title: t('finance.cashFlowLabels.deferredOrders'),
      dataIndex: 'deferredOrderAmount',
      align: 'right',
      render: (v: number) => (
        <span className={styles.positive}>{formatFinanceMoney(v, activeCurrency)}</span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.deferredRefunds'),
      dataIndex: 'deferredRefundAmount',
      align: 'right',
      render: (v: number) => (
        <span className={v < 0 ? styles.negative : ''}>
          {formatFinanceMoney(v, activeCurrency)}
        </span>
      ),
    },
    {
      title: t('finance.cashFlowLabels.expectedReleaseNet'),
      dataIndex: 'deferredNetAmount',
      align: 'right',
      render: (v: number) => (
        <strong className={v >= 0 ? styles.warningText : styles.negative}>
          {formatFinanceMoney(v, activeCurrency)}
        </strong>
      ),
    },
    { title: t('finance.cashFlowLabels.txCount'), dataIndex: 'txCount', align: 'right', width: 76 },
  ]

  const activeRows =
    basis === 'TRANSACTIONS'
      ? txRows
      : basis === 'RELEASE_SCHEDULE'
        ? relRows
        : basis === 'SETTLEMENT'
          ? setRows
          : depRows

  const chartData = useMemo<
    Array<{
      date: string
      rawDate: string
      deferred?: number
      released?: number
      expectedRelease?: number
      order?: number
      deductions?: number
      reconciled?: number
      open?: number
    }>
  >(() => {
    if (basis === 'TRANSACTIONS') {
      return txRows.map((r) => ({
        date: shortDate(r.date),
        rawDate: r.date,
        deferred: Number((r.deferredNetAmount / 100).toFixed(2)),
        released: Number((r.releasedNetAmount / 100).toFixed(2)),
      }))
    }
    if (basis === 'RELEASE_SCHEDULE') {
      return relRows.map((r) => ({
        date:
          r.date === 'UNSCHEDULED'
            ? t('finance.cashFlowLabels.unscheduledRelease')
            : shortDate(r.date),
        rawDate: r.date,
        expectedRelease: Number((r.deferredNetAmount / 100).toFixed(2)),
      }))
    }
    if (basis === 'SETTLEMENT') {
      return setRows.map((r) => ({
        date: shortDate(r.date),
        rawDate: r.date,
        order: Number((r.orderNetAmount / 100).toFixed(2)),
        deductions: Number(((r.adsAmount + r.refundAmount + r.chargebackAmount) / 100).toFixed(2)),
      }))
    }
    return depRows.map((r) => ({
      date: shortDate(r.date),
      rawDate: r.date,
      reconciled: Number((r.reconciledAmount / 100).toFixed(2)),
      open: Number((r.openAmount / 100).toFixed(2)),
    }))
  }, [basis, txRows, relRows, setRows, depRows, t])

  return (
    <div className={styles.panels}>
      <SectionCard
        title={`${t('finance.cashFlowLabels.settlementWaterfall')} (${activeCurrency})`}
        extra={
          currencies.length > 1 ? (
            <Segmented
              size="small"
              value={activeCurrency}
              options={currencies}
              onChange={(val) => setSelectedCurrency(String(val))}
            />
          ) : null
        }
      >
        {activeSummary ? (
          <SettlementWaterfallCard summary={activeSummary} />
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t('finance.cashFlowLabels.noDailyData')}
          />
        )}
      </SectionCard>

      <SectionCard title={t('finance.cashFlowLabels.dailyBreakdown')}>
        <div className={styles.controlsRow}>
          <Segmented
            size="small"
            value={basis}
            onChange={(value) => setBasis(value as DailyBasis)}
            options={[
              { value: 'TRANSACTIONS', label: t('finance.cashFlowLabels.basisTransactions') },
              {
                value: 'RELEASE_SCHEDULE',
                label: t('finance.cashFlowLabels.basisReleaseSchedule'),
              },
              { value: 'SETTLEMENT', label: t('finance.cashFlowLabels.basisSettlement') },
              { value: 'DEPOSIT', label: t('finance.cashFlowLabels.basisDeposit') },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t('finance.cashFlowLabels.clickDayToFilter')}
          </Typography.Text>
        </div>

        {activeRows.length === 0 ? (
          <Empty
            style={{ margin: '24px 0' }}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t('finance.cashFlowLabels.noDailyData')}
          />
        ) : (
          <>
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--ant-color-border-secondary)" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={58} />
                  <Tooltip
                    formatter={(val) =>
                      formatFinanceMoney(Math.round(Number(val ?? 0) * 100), activeCurrency)
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {basis === 'TRANSACTIONS' ? (
                    <>
                      <Bar
                        dataKey="deferred"
                        name={t('finance.cashFlowLabels.DEFERRED')}
                        fill="var(--ant-color-warning)"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="released"
                        name={t('finance.cashFlowLabels.RELEASED')}
                        fill="var(--ant-color-success)"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  ) : null}
                  {basis === 'RELEASE_SCHEDULE' ? (
                    <Bar
                      dataKey="expectedRelease"
                      name={t('finance.cashFlowLabels.expectedReleaseNet')}
                      fill="var(--ant-color-primary)"
                      radius={[4, 4, 0, 0]}
                    />
                  ) : null}
                  {basis === 'SETTLEMENT' ? (
                    <>
                      <Bar
                        dataKey="order"
                        name={t('finance.cashFlowLabels.orderNet')}
                        fill="var(--ant-color-success)"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="deductions"
                        name={t('finance.cashFlowLabels.adsAndRefund')}
                        fill="var(--ant-color-error)"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  ) : null}
                  {basis === 'DEPOSIT' ? (
                    <>
                      <Bar
                        dataKey="reconciled"
                        name={t('finance.cashFlowLabels.reconciledAmount')}
                        stackId="payout"
                        fill="var(--ant-color-success)"
                      />
                      <Bar
                        dataKey="open"
                        name={t('finance.cashFlowLabels.openAmount')}
                        stackId="payout"
                        fill="var(--ant-color-warning)"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  ) : null}
                </BarChart>
              </ResponsiveContainer>
            </div>

            {basis === 'TRANSACTIONS' ? (
              <Table
                size="small"
                rowKey="date"
                pagination={false}
                scroll={{ x: 460 }}
                columns={txColumns}
                dataSource={[...txRows]}
                rowClassName={(row) =>
                  `${styles.clickableRow} ${selectedDay === row.date ? styles.selectedDayRow : ''}`
                }
                onRow={(row) => ({ onClick: () => onSelectDay(row.date, 'TRANSACTIONS') })}
              />
            ) : null}

            {basis === 'RELEASE_SCHEDULE' ? (
              <Table
                size="small"
                rowKey="date"
                pagination={false}
                scroll={{ x: 520 }}
                columns={relColumns}
                dataSource={[...relRows]}
                rowClassName={(row) =>
                  `${styles.clickableRow} ${selectedReleaseDate === row.date ? styles.selectedDayRow : ''}`
                }
                onRow={(row) => ({ onClick: () => onSelectReleaseDate(row.date) })}
              />
            ) : null}

            {basis === 'SETTLEMENT' ? (
              <Table
                size="small"
                rowKey="date"
                pagination={false}
                scroll={{ x: 520 }}
                columns={setColumns}
                dataSource={[...setRows]}
                rowClassName={(row) =>
                  `${styles.clickableRow} ${selectedDay === row.date ? styles.selectedDayRow : ''}`
                }
                onRow={(row) => ({ onClick: () => onSelectDay(row.date, 'SETTLEMENT') })}
              />
            ) : null}

            {basis === 'DEPOSIT' ? (
              <Table
                size="small"
                rowKey="date"
                pagination={false}
                scroll={{ x: 520 }}
                columns={depColumns}
                dataSource={[...depRows]}
                rowClassName={(row) =>
                  `${styles.clickableRow} ${selectedDay === row.date ? styles.selectedDayRow : ''}`
                }
                onRow={(row) => ({ onClick: () => onSelectDay(row.date, 'DEPOSIT') })}
              />
            ) : null}
          </>
        )}
      </SectionCard>
    </div>
  )
}
