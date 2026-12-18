import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Button, Segmented, Select, Space, Tag, Typography } from 'antd'

import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FilterBar, SearchInput, SectionCard } from '@/shared/ui'

import type {
  CashFlowGroupBy,
  CashFlowSourceKind,
  CashFlowStatus,
  CashFlowTransactionStatus,
} from '../api/financeApi'
import { CashFlowDailyPanels } from '../components/CashFlowDailyPanels'
import { CashFlowMovementTable } from '../components/CashFlowMovementTable'
import { CashFlowSummary } from '../components/CashFlowSummary'
import { useCashFlow } from '../hooks/useCashFlow'
import styles from './FinanceWorkspacePage.module.scss'

function initialSourceKind(raw: string | null): CashFlowSourceKind | undefined {
  if (raw === 'TRANSACTION' || raw === 'SETTLEMENT_ACTIVITY' || raw === 'FEE') return raw
  return undefined
}

export function CashFlowWorkspacePage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const [shopId, setShopId] = useState<string>()
  const [status, setStatus] = useState<CashFlowStatus>()
  const [sourceKind, setSourceKind] = useState<CashFlowSourceKind | undefined>(() =>
    initialSourceKind(searchParams.get('sourceKind')),
  )
  const [transactionStatus, setTransactionStatus] = useState<CashFlowTransactionStatus>()
  const [externalOrderId, setExternalOrderId] = useState('')
  const [groupBy, setGroupBy] = useState<CashFlowGroupBy>('ORDER')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedReleaseDate, setSelectedReleaseDate] = useState<string | null>(null)
  const shops = useActiveShops()

  const activeDateFrom = selectedDay ? `${selectedDay}T00:00:00.000Z` : dates.dateFrom
  const activeDateTo = selectedDay ? `${selectedDay}T23:59:59.999Z` : dates.dateTo

  const query = useMemo(
    () => ({
      timeZone,
      page,
      limit: pageSize,
      shopId,
      dateFrom: activeDateFrom,
      dateTo: activeDateTo,
      status,
      sourceKind,
      transactionStatus,
      externalOrderId: externalOrderId.trim() || undefined,
      releaseDate: selectedReleaseDate || undefined,
      groupBy,
    }),
    [
      activeDateFrom,
      activeDateTo,
      externalOrderId,
      groupBy,
      page,
      pageSize,
      selectedReleaseDate,
      shopId,
      sourceKind,
      status,
      timeZone,
      transactionStatus,
    ],
  )
  const cashFlow = useCashFlow(query)

  const selectStatus = (next: CashFlowStatus) => {
    setStatus(next)
    setSelectedReleaseDate(null)
    setPage(1)
  }

  const selectTransactionStatus = (next: CashFlowTransactionStatus) => {
    setSourceKind('TRANSACTION')
    setTransactionStatus(next)
    setStatus(undefined)
    if (next !== 'DEFERRED') setSelectedReleaseDate(null)
    setPage(1)
  }

  const handleSelectDay = (day: string, basis: 'TRANSACTIONS' | 'SETTLEMENT' | 'DEPOSIT') => {
    setSelectedReleaseDate(null)
    if (selectedDay === day) {
      setSelectedDay(null)
    } else {
      setSelectedDay(day)
      if (basis === 'TRANSACTIONS') setSourceKind('TRANSACTION')
      else if (basis === 'SETTLEMENT') setSourceKind('SETTLEMENT_ACTIVITY')
    }
    setPage(1)
  }

  const handleSelectReleaseDate = (releaseDate: string) => {
    setSelectedDay(null)
    if (selectedReleaseDate === releaseDate) {
      setSelectedReleaseDate(null)
    } else {
      setSelectedReleaseDate(releaseDate)
      setSourceKind('TRANSACTION')
      setTransactionStatus('DEFERRED')
    }
    setPage(1)
  }

  return (
    <section className={styles.page}>
      <Alert
        type="info"
        showIcon
        closable
        title={<Typography.Text strong>{t('finance.banners.cashFlowTitle')}</Typography.Text>}
        description={`${t('finance.banners.cashFlowDesc')} ${t('finance.cashFlowLabels.overlapNote')}`}
      />

      <SectionCard
        title={t('finance.cashFlow')}
        extra={
          <Link to="/portal/finance/settlements">
            <Button size="small">{t('finance.cashFlowLabels.viewSettlementsPage')}</Button>
          </Link>
        }
      >
        <FilterBar label={t('finance.cashFlowLabels.filters')} contentClassName={styles.filters}>
          <SearchInput
            aria-label={t('finance.filters.search')}
            placeholder={t('finance.filters.search')}
            value={externalOrderId}
            onSearchChange={(value) => {
              setExternalOrderId(value)
              setPage(1)
            }}
          />
          <DateRangePicker
            timeZone={timeZone}
            aria-label={t('finance.cashFlowLabels.date')}
            value={dates}
            onChange={(next) => {
              setDates(next)
              setSelectedDay(null)
              setPage(1)
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            aria-label={t('finance.filters.shop')}
            placeholder={t('finance.filters.shop')}
            value={shopId}
            options={(shops.data?.items ?? []).map((shop) => ({
              value: shop.id,
              label: shop.name || shop.id,
            }))}
            onChange={(next) => {
              setShopId(next)
              setPage(1)
            }}
          />
          <Select
            allowClear
            aria-label={t('finance.cashFlowLabels.sourceKind')}
            placeholder={t('finance.cashFlowLabels.sourceKind')}
            value={sourceKind}
            options={[
              { value: 'TRANSACTION', label: t('finance.cashFlowLabels.TRANSACTION') },
              {
                value: 'SETTLEMENT_ACTIVITY',
                label: t('finance.cashFlowLabels.SETTLEMENT_ACTIVITY'),
              },
              { value: 'FEE', label: t('finance.cashFlowLabels.FEE') },
            ]}
            onChange={(next) => {
              setSourceKind(next)
              if (next !== 'TRANSACTION') setTransactionStatus(undefined)
              setPage(1)
            }}
          />
          <Select
            allowClear
            aria-label={t('finance.cashFlowLabels.transactionStatus')}
            placeholder={t('finance.cashFlowLabels.transactionStatus')}
            value={transactionStatus}
            options={[
              { value: 'DEFERRED', label: t('finance.cashFlowLabels.DEFERRED') },
              { value: 'RELEASED', label: t('finance.cashFlowLabels.RELEASED') },
            ]}
            onChange={(next) => {
              setTransactionStatus(next)
              if (next) setSourceKind('TRANSACTION')
              setPage(1)
            }}
          />
          <Select
            allowClear
            aria-label={t('finance.cashFlowLabels.status')}
            placeholder={t('finance.settlements.reconciliationStatus')}
            value={status}
            options={[
              { value: 'LINKED', label: t('finance.cashFlowLabels.LINKED') },
              { value: 'UNLINKED', label: t('finance.cashFlowLabels.UNLINKED') },
              { value: 'NEEDS_REVIEW', label: t('finance.cashFlowLabels.NEEDS_REVIEW') },
            ]}
            onChange={(next) => {
              setStatus(next)
              setPage(1)
            }}
          />
        </FilterBar>

        <CashFlowSummary
          summaries={cashFlow.data?.summaryByCurrency ?? []}
          importErrorCount={cashFlow.data?.importErrorCount ?? 0}
          onStatusSelect={selectStatus}
          onTransactionStatusSelect={selectTransactionStatus}
        />
      </SectionCard>

      <CashFlowDailyPanels
        summaries={cashFlow.data?.summaryByCurrency ?? []}
        dailyTransactions={cashFlow.data?.dailyTransactions ?? []}
        dailySettlementActivity={cashFlow.data?.dailySettlementActivity ?? []}
        payoutByDepositDate={cashFlow.data?.payoutByDepositDate ?? []}
        releaseScheduleByDate={cashFlow.data?.releaseScheduleByDate ?? []}
        selectedDay={selectedDay}
        selectedReleaseDate={selectedReleaseDate}
        onSelectDay={handleSelectDay}
        onSelectReleaseDate={handleSelectReleaseDate}
      />

      <SectionCard
        title={
          status
            ? t('finance.cashFlowLabels.exceptionQueue', {
                status: t(`finance.cashFlowLabels.${status}`),
              })
            : t('finance.cashFlowLabels.movements')
        }
        extra={
          <Space size={8} wrap>
            {selectedDay ? (
              <>
                <Tag color="blue">
                  {t('finance.cashFlowLabels.filteredByDay', { date: selectedDay })}
                </Tag>
                <Button
                  size="small"
                  onClick={() => {
                    setSelectedDay(null)
                    setPage(1)
                  }}
                >
                  {t('finance.cashFlowLabels.clearDayFilter')}
                </Button>
              </>
            ) : null}
            {selectedReleaseDate ? (
              <>
                <Tag color="purple">
                  {t('finance.cashFlowLabels.filteredByReleaseDate', {
                    date:
                      selectedReleaseDate === 'UNSCHEDULED'
                        ? t('finance.cashFlowLabels.unscheduledRelease')
                        : selectedReleaseDate,
                  })}
                </Tag>
                <Button
                  size="small"
                  onClick={() => {
                    setSelectedReleaseDate(null)
                    setPage(1)
                  }}
                >
                  {t('finance.cashFlowLabels.clearReleaseFilter')}
                </Button>
              </>
            ) : null}
            <Segmented
              size="small"
              value={groupBy}
              onChange={(val) => {
                setGroupBy(val as CashFlowGroupBy)
                setPage(1)
              }}
              options={[
                { value: 'ORDER', label: t('finance.cashFlowLabels.groupByOrder') },
                { value: 'LINE', label: t('finance.cashFlowLabels.groupByLine') },
              ]}
            />
          </Space>
        }
      >
        <CashFlowMovementTable
          data={cashFlow.data}
          onPageChange={(nextPage, nextPageSize) => {
            setPage(nextPage)
            setPageSize(nextPageSize)
          }}
        />
      </SectionCard>
    </section>
  )
}
