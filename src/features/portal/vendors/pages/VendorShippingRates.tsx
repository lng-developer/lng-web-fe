import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Flex, Select, Typography } from 'antd'

import type { VendorCostCenter } from '../api/vendorApi'
import styles from './VendorWorkspacePage.module.scss'

interface VendorShippingRatesProps {
  readonly item: VendorCostCenter
  readonly formatMoney: (value?: number | null, currency?: string) => string
}

export function VendorShippingRates({ item, formatMoney }: VendorShippingRatesProps) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.vendors' })
  const [country, setCountry] = useState<string>()
  const rates = item.shippingRates ?? []
  const countries = [...new Set(rates.map((rate) => rate.countryCode))].sort()
  const currentCountry =
    country && countries.includes(country)
      ? country
      : countries.includes('US')
        ? 'US'
        : countries[0]
  const legacyRate = item.domesticShipping

  return (
    <Flex vertical gap={8}>
      {item.facilityName && (
        <Typography.Text type="secondary">
          {t('shippingFacility', { facility: item.facilityName })}
        </Typography.Text>
      )}
      {currentCountry ? (
        <>
          <Select
            aria-label={t('shippingDestination')}
            options={countries.map((code) => ({ label: code, value: code }))}
            showSearch={{ optionFilterProp: 'label' }}
            size="small"
            value={currentCountry}
            virtual={false}
            onChange={setCountry}
          />
          {rates
            .filter((rate) => rate.countryCode === currentCountry)
            .map((rate) => (
              <div className={styles.shippingRateItem} key={rate.method}>
                <span className={styles.shippingRateName}>
                  {t(`shippingMethods.${rate.method}`, { defaultValue: rate.method })}
                </span>
                <span className={styles.shippingRateValues}>
                  <span className={styles.shippingBasePrice}>
                    {formatMoney(rate.economyAmount, item.currency)}
                  </span>
                  <span className={styles.shippingAddPrice}>
                    {t('shippingAdditionalItem', {
                      amount: formatMoney(rate.additionalAmount, item.currency),
                    })}
                  </span>
                </span>
              </div>
            ))}
          <Typography.Text type="secondary">{t('shippingPriceLegend')}</Typography.Text>
        </>
      ) : (
        <>
          <Typography.Text type="secondary">{t('shippingRatesMissing')}</Typography.Text>
          {(legacyRate.economyAmount ?? 0) > 0 && (
            <Typography.Text>
              {t('shippingLegacyRate', {
                first: formatMoney(legacyRate.economyAmount, item.currency),
                additional: formatMoney(legacyRate.additionalAmount, item.currency),
              })}
            </Typography.Text>
          )}
        </>
      )}
    </Flex>
  )
}
