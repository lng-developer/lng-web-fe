import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, ShopOutlined, UserOutlined } from '@ant-design/icons'
import { Button, Input, Select } from 'antd'

import { DesignTaskToolbar, type TaskFilterProps } from './DesignTaskToolbar'
import { STATUS_TABS } from '../constants/psdTasksConstants'
import styles from '../pages/PsdTasksPage.module.scss'

export interface PsdTasksFilterBarProps extends TaskFilterProps {
  salesChannelCode?: 'AMAZON' | 'ETSY'
  etsyListingId: string
  onEtsyListingIdChange: (value: string) => void
  designerFilter?: {
    value?: string
    options: Array<{ label: string; value: string }>
    loading: boolean
    onOpenChange: (open: boolean) => void
    onChange: (value?: string) => void
  }
  selectedSellerId?: string
  onSellerChange: (sellerId?: string) => void
  shopOptions?: Array<{ label: string; value: string }>
  onExport?: () => void
  isExporting: boolean
  exportDisabled: boolean
}

export const PsdTasksFilterBar: FC<PsdTasksFilterBarProps> = ({
  salesChannelCode,
  etsyListingId,
  onEtsyListingIdChange,
  designerFilter,
  selectedSellerId,
  onSellerChange,
  shopOptions,
  onExport,
  isExporting,
  exportDisabled,
  ...toolbar
}) => {
  const { t } = useTranslation()

  const placeholder =
    salesChannelCode === 'ETSY'
      ? t('portal.design.searchEtsyPlaceholder')
      : salesChannelCode === 'AMAZON'
        ? t('portal.design.searchAmazonPlaceholder')
        : t('portal.design.searchAllPlaceholder')
  return (
    <DesignTaskToolbar
      {...toolbar}
      tabs={STATUS_TABS}
      label={t('portal.design.psdFilters')}
      placeholder={placeholder}
      hasExtraFilters={Boolean(etsyListingId || selectedSellerId || designerFilter?.value)}
      action={
        onExport ? (
          <Button
            icon={<DownloadOutlined aria-hidden />}
            loading={isExporting}
            disabled={exportDisabled}
            onClick={onExport}
          >
            {t('common.exportExcel')}
          </Button>
        ) : null
      }
    >
      {salesChannelCode !== 'AMAZON' && (
        <Input
          placeholder={t('portal.design.etsyListingId')}
          aria-label={t('portal.design.etsyListingId')}
          value={etsyListingId}
          onChange={(e) => onEtsyListingIdChange(e.target.value)}
          allowClear
          className={styles.listingId}
        />
      )}
      {shopOptions && (
        <Select
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          prefix={<ShopOutlined aria-hidden />}
          aria-label={t('portal.design.shop')}
          placeholder={t('portal.design.shop')}
          value={selectedSellerId}
          onChange={onSellerChange}
          className={styles.sellerSelect}
          options={shopOptions}
        />
      )}
      {designerFilter && (
        <Select
          {...designerFilter}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          prefix={<UserOutlined aria-hidden />}
          aria-label={t('common.filterByDesignerName')}
          placeholder={t('common.filterByDesignerName')}
          className={styles.designerSelect}
        />
      )}
    </DesignTaskToolbar>
  )
}
