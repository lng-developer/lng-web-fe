import { afterEach, expect, test, vi } from 'vitest'

import {
  exportPendingTracking,
  parseTrackingRows,
  parseTrackingText,
  type TrackingRow,
} from '@/features/portal/fulfillment/manualTracking/spreadsheet'

const header = 'Order ID,Vendor Order ID,Carrier,Shipping Method,Tracking Number,Ship Date'
const row: TrackingRow = {
  externalOrderId: '111-222',
  vendorExternalOrderId: '',
  carrier: 'USPS',
  vendorShipMethod: 'USPS Ground Advantage',
  trackingNumber: '000012345678901234567890',
  shipDate: '',
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('parses pasted TSV without headers, preserves leading zeros and blank vendor/date cells', () => {
  expect(
    parseTrackingText('\n111-222\t\t USPS \tUSPS Ground Advantage\t000012345678901234567890\t\r\n'),
  ).toEqual([row])
  expect(parseTrackingText(' \n\t\n')).toEqual([])
})

test('reads BOM CSV and handles escaped quotes, commas and embedded newlines', () => {
  const text =
    '\uFEFF' +
    header +
    '\r\n,"vendor, ""East""\n2026",USPS,USPS Ground Advantage,000012345678901234567890,2026-12-16'
  expect(parseTrackingText(text)).toEqual([
    {
      ...row,
      externalOrderId: '',
      vendorExternalOrderId: 'vendor, "East"\n2026',
      shipDate: '2026-12-16',
    },
  ])
})

test('recognizes a header without the optional vendor id, including for spreadsheet rows', () => {
  const input = [
    ['Order ID', 'Carrier', 'Shipping Method', 'Tracking Number', 'Ship Date'],
    ['111-222', 'USPS', 'USPS Ground Advantage', '000012345678901234567890', ''],
  ]
  expect(parseTrackingRows(input)).toEqual([row])
  expect(
    parseTrackingRows([
      header.split(','),
      ...Array(100).fill(['111-222', '', 'USPS', 'Ground', '01']),
    ]),
  ).toHaveLength(100)
})

test.each([
  ['12/15/2026', '2026-12-15'],
  ['15/12/2026', '2026-12-15'],
  ['1/15/2026', '2026-01-15'],
  ['5/5/2026', '2026-05-05'],
  ['03/04/2026', '03/04/2026'],
  ['2/29/2025', '2/29/2025'],
  ['29/2/2024', '2024-02-29'],
])(
  'reads spreadsheet date %s without guessing ambiguous dates or rolling invalid days forward',
  (input, expected) => {
    const csv = header + '\n111-222,,USPS,USPS Ground Advantage,000012345678901234567890,' + input
    expect(parseTrackingText(csv)).toEqual([{ ...row, shipDate: expected }])
  },
)

test('does not treat blank clipboard lines as a delimiter hint', () => {
  expect(
    parseTrackingText('\t\r\n111-222,,USPS,USPS Ground Advantage,000012345678901234567890,'),
  ).toEqual([row])
})

test.each([
  '111-222,,USPS,Ground,123"45,',
  '111-222,,USPS,Ground,' + 'x'.repeat(4096) + ',',
  '111-222,,USPS,Ground,1.234E+21,',
  '111-222,,USPS,Ground,"123,',
  '111-222,,USPS,Ground,123,,unexpected',
  '111-222,,USPS,Ground,123,\n'.repeat(101),
])('rejects corrupt or oversized data %# without truncating it', (input) => {
  expect(() => parseTrackingText(input)).toThrow('INVALID_SPREADSHEET')
})

test('exports only six columns, protects formulas and numeric identifiers, and round trips text', async () => {
  const link = { click: vi.fn(), remove: vi.fn(), href: '', download: '' }
  vi.stubGlobal('document', { createElement: () => link, body: { append: vi.fn() } })
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const pending = {
    ...row,
    externalOrderId: '0012345678901234567',
    vendorExternalOrderId: '=SUM(1,2)',
  }
  exportPendingTracking([{ ...pending, shipmentId: 'private', note: 'private' }])
  const [blob] = create.mock.calls[0]
  const csv = await (blob as Blob).text()
  expect(csv).toContain(header)
  expect(csv).toContain("'0012345678901234567")
  expect(csv).toContain("'=SUM(1,2)")
  expect(csv).toContain("'000012345678901234567890")
  expect(csv).not.toContain('private')
  expect(parseTrackingText(csv)).toEqual([pending])
  expect(link.click).toHaveBeenCalledOnce()
  expect(revoke).toHaveBeenCalledWith('blob:test')
})
