type Metric = {
  label: string
  amount: number | null
  isCount?: boolean
  coverage: string
  detail: string
}

function csvCell(value: string | number | null): string {
  if (value === null) return ''
  let text = String(value)
  if (typeof value === 'string' && /^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildSalesReportCsv(
  currency: string,
  metrics: Metric[],
  headers: string[],
): string {
  const rows = [
    headers,
    ...metrics.map((metric) => [
      currency,
      metric.label,
      metric.amount == null ? null : metric.isCount ? metric.amount : metric.amount / 100,
      metric.coverage,
      metric.detail,
    ]),
  ]
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}
