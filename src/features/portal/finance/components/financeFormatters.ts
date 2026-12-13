const currencyFormatters = new Map<string, Intl.NumberFormat>()

export const formatFinanceMoney = (amount: number | null | undefined, currency = 'USD'): string => {
  if (amount == null) return '—'
  const symbol = currency === 'USD' ? '$' : currency === 'VND' ? '₫' : `${currency} `
  let formatter = currencyFormatters.get(currency)
  if (!formatter) {
    formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    currencyFormatters.set(currency, formatter)
  }
  const value = formatter
    .formatToParts(amount / 100)
    .filter((part) => part.type !== 'currency')
    .map((part) => part.value)
    .join('')
    .trim()
  return `${symbol}${value}`
}

export function formatImportedAmount(value: unknown, currency = 'USD') {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? `${(amount / 100).toFixed(2)} ${currency}` : '—'
}

export function settlementBankReceiptStatus(t: (key: string) => string, status?: string) {
  if (status === 'RECONCILED') return t('finance.settlements.bankReceiptConfirmed')
  if (status === 'NEEDS_REVIEW') return t('finance.settlements.bankReceiptNeedsReview')
  return t('finance.settlements.bankReceiptPending')
}
