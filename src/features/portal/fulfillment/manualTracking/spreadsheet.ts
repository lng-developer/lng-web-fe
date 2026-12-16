export type TrackingRow = {
  externalOrderId: string
  vendorExternalOrderId: string
  carrier: string
  vendorShipMethod: string
  trackingNumber: string
  shipDate: string
  shipmentId?: string
  note?: string
}

const headers = [
  'Order ID',
  'Vendor Order ID',
  'Carrier',
  'Shipping Method',
  'Tracking Number',
  'Ship Date',
]
const protectedText = /^(?:[=+@\-＝＋－＠]|\d+$)/
const scientific = /^[+-]?\d+(?:[.,]\d+)?e[+-]?\d+$/i

function invalid(): never {
  throw new Error('INVALID_SPREADSHEET')
}

function cellText(value: string) {
  const text = value.trim()
  return text.startsWith("'") && protectedText.test(text.slice(1)) ? text.slice(1) : text
}

export function normalizeShipDate(value: string): string {
  const text = value.trim()
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  if (!parts) return text
  const first = Number(parts[1])
  const second = Number(parts[2])
  // Keep ambiguous dates editable instead of confirming dispatch on the wrong day.
  if (first !== second && first <= 12 && second <= 12) return text
  const [month, day] = first > 12 ? [parts[2], parts[1]] : [parts[1], parts[2]]
  const iso = `${parts[3]}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : text
}

export function parseTrackingRows(rows: string[][]): TrackingRow[] {
  const data = rows.filter((row) => row.some((cell) => cell.trim()))
  const first = data[0]?.map((cell) => cell.trim().toLowerCase())
  const hasHeader = first?.[0] === 'order id' && first.includes('tracking number')
  const omitVendor = hasHeader && first[1] === 'carrier'
  if (hasHeader) {
    const columns = omitVendor ? headers.filter((_, i) => i !== 1) : headers
    if (columns.some((label, i) => first[i] !== label.toLowerCase())) invalid()
    data.shift()
  }
  if (data.length > 100) invalid()

  return data.map((row) => {
    const cells = row.map(cellText)
    if (omitVendor) cells.splice(1, 0, '')
    if (cells.length < 5 || cells.slice(6).some(Boolean)) invalid()
    const [
      externalOrderId,
      vendorExternalOrderId,
      carrier,
      vendorShipMethod,
      trackingNumber,
      shipDate = '',
    ] = cells
    if ([externalOrderId, vendorExternalOrderId, trackingNumber].some((id) => scientific.test(id)))
      invalid()
    return {
      externalOrderId,
      vendorExternalOrderId,
      carrier,
      vendorShipMethod,
      trackingNumber,
      shipDate: normalizeShipDate(shipDate),
    }
  })
}

export function parseTrackingText(text: string): TrackingRow[] {
  if (text.length > 2 * 1024 * 1024) invalid()
  const input = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closed = false
  let delimiter = ''

  for (let i = 0; i <= input.length; i++) {
    if (cell.length > 1024) invalid()
    const ch = input[i] ?? '\n'
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (input[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
      continue
    }
    if (!delimiter && (ch === '\t' || ch === ',')) delimiter = ch
    if (ch === delimiter || ch === '\r' || ch === '\n') {
      row.push(cell)
      if (row.length > 6) invalid()
      cell = ''
      closed = false
      if (ch !== delimiter) {
        if (row.some((value) => value.trim())) rows.push(row)
        else if (!rows.length) delimiter = ''
        if (rows.length > 101) invalid()
        row = []
      }
    } else if (closed || (ch === '"' && cell)) invalid()
    else if (ch === '"') quoted = true
    else cell += ch
  }
  if (quoted) invalid()
  return parseTrackingRows(rows)
}

function csvCell(value: string) {
  const text = value.trim()
  const safe = protectedText.test(text) ? "'" + text : text
  return /[",\t\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

export function exportPendingTracking(rows: TrackingRow[]): void {
  const lines = rows.map((row) =>
    [
      row.externalOrderId,
      row.vendorExternalOrderId,
      row.carrier,
      row.vendorShipMethod,
      row.trackingNumber,
      row.shipDate,
    ]
      .map(csvCell)
      .join(','),
  )
  const csv = '\uFEFF' + [headers.join(','), ...lines].join('\r\n') + '\r\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = 'pending-tracking.csv'
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    URL.revokeObjectURL(url)
  }
}
