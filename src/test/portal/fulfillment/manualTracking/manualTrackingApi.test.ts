import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  pendingByVendor,
  readTrackingFile,
} from '@/features/portal/fulfillment/manualTracking/manualTrackingApi'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }))
const account: CurrentAccount = {
  account: { id: 'operator', email: 'operator@example.org', mustChangePassword: false },
  roles: [],
  scopes: [
    {
      assignmentId: 'writer',
      scopeType: 'shop',
      scopeId: 'shop',
      resourceId: null,
      roles: [],
      permissions: ['SHIPMENTS:WRITE'],
    },
  ],
  permissions: [],
  profileSetupRequired: false,
}

describe('Manual tracking API', () => {
  beforeEach(() => vi.resetAllMocks())
  it('requests every matching page fresh and separates vendors, skipping hidden, old, cancelled and tracked records', async () => {
    const ship = {
      id: 'ship1',
      vendorSubmissionId: 'sub1',
      status: 'TRACKING_PENDING',
      provider: 'MANUAL',
      vendorExternalOrderId: 'ref1',
    }
    const sub = { id: 'sub1', status: 'SUBMITTED', vendorId: 'vendor1', vendorName: 'First' }
    const order = { shopId: 'shop', externalOrderId: 'A1', shipments: [ship], submissions: [sub] }
    const mixed = {
      ...order,
      submissions: [
        sub,
        { ...sub, id: 'sub2', vendorId: 'vendor2', vendorName: 'Second' },
        { ...sub, id: 'old', status: 'CANCELLED' },
      ],
      shipments: [
        ship,
        { ...ship, id: '2', vendorSubmissionId: 'sub2', vendorExternalOrderId: 'ref2' },
        { ...ship, id: '3', trackingNumber: 'TRACK' },
        { ...ship, id: '4', isCurrent: false },
        { ...ship, id: '5', provider: 'LNG_GROUP' },
        { ...ship, id: '6', vendorSubmissionId: 'old' },
        { ...ship, id: '7', marketplaceConfirmationStatus: 'SUBMITTED' },
      ],
    }
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({
        data: {
          items: [mixed, { ...order, shopId: 'other', shipments: [{ ...ship, id: 'hidden' }] }],
          pagination: { page: 1, limit: 2, total: 3 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              ...order,
              externalOrderId: 'A2',
              shipments: [{ ...ship, id: '8', vendorExternalOrderId: 'ref3' }],
            },
          ],
          pagination: { page: 2, limit: 2, total: 3 },
        },
      })
    const groups = await pendingByVendor({ page: 4, limit: 10, dateFrom: '2026-12-01' }, account)
    expect(apiClient.get).toHaveBeenCalledTimes(2)
    for (const page of [1, 2])
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: {
            page,
            limit: 100,
            dateFrom: '2026-12-01',
            progress: 'TRACKING_PENDING',
            view: 'table',
            fresh: true,
          },
        }),
      )
    expect(groups.size).toBe(2)
    expect(groups.get('vendor1')?.rows.map((row) => row.vendorExternalOrderId)).toEqual([
      'ref1',
      'ref3',
    ])
    expect(groups.get('vendor2')?.rows.map((row) => row.vendorExternalOrderId)).toEqual(['ref2'])
  })
  it('keeps the batch and filters, excluding other vendors on the same order and locked shipments', async () => {
    const api = {
      id: 'api',
      provider: 'LNG_GROUP',
      vendorSubmissionId: 's1',
      status: 'TRACKING_PENDING',
      vendorExternalOrderId: 'lng-ref',
    }
    const manual = { ...api, id: 'manual', provider: 'MANUAL', vendorSubmissionId: 's2' }
    const item = {
      shopId: 'shop',
      externalOrderId: 'A1',
      shipments: [
        api,
        manual,
        { ...api, id: 'locked', marketplaceConfirmationStatus: 'CONFIRMED' },
      ],
      submissions: [
        {
          id: 's1',
          provider: 'LNG_GROUP',
          status: 'SUBMITTED',
          vendorId: 'lng',
          vendorName: 'LNG',
        },
        { id: 's2', provider: 'MANUAL', status: 'SUBMITTED', vendorId: 'printer' },
      ],
    }
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { items: [item], pagination: { total: 1, limit: 100 } },
    })
    const params = {
      page: 3,
      limit: 10,
      shopId: 'shop',
      externalOrderIds: 'A1,A2',
      provider: 'LNG_GROUP',
      progress: 'READY' as const,
    }
    const groups = await pendingByVendor(params, account)
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/fulfillment/orders',
      expect.objectContaining({
        params: { ...params, page: 1, limit: 100, view: 'table', fresh: true },
      }),
    )
    expect([...groups.keys()]).toEqual(['lng'])
    expect(groups.get('lng')?.rows).toEqual([
      expect.objectContaining({ externalOrderId: 'A1', vendorExternalOrderId: 'lng-ref' }),
    ])
    expect([...(await pendingByVendor({ page: 1, limit: 10 }, account)).keys()]).toEqual([
      'lng',
      'printer',
    ])
  })
  it('separates legacy vendors sharing one API provider when their IDs are missing', async () => {
    const items = ['North', 'South'].map((vendorName) => ({
      shopId: 'shop',
      externalOrderId: vendorName,
      shipments: [
        {
          id: vendorName,
          vendorSubmissionId: 'sub',
          provider: 'PRINTWAY',
          status: 'TRACKING_PENDING',
          vendorExternalOrderId: vendorName,
        },
      ],
      submissions: [{ id: 'sub', provider: 'PRINTWAY', status: 'SUBMITTED', vendorName }],
    }))
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { items, pagination: { total: 2, limit: 100 } },
    })
    const groups = await pendingByVendor({ page: 1, limit: 10 }, account)
    expect([...groups.values()].map((group) => group.name)).toEqual(['North', 'South'])
  })
  it('sends XLSX via multipart for server parsing and preserves the exact tracking string', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { rows: [['A1', '', 'USPS', 'USPS Ground Advantage', '0012345678901234567890', '']] },
    })
    const file = new File(['data'], 'tracking.xlsx')
    const result = await readTrackingFile(file)
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/shipments/manual-tracking/xlsx',
      expect.any(FormData),
      expect.objectContaining({
        timeout: 120_000,
        onUploadProgress: expect.any(Function),
      }),
    )
    expect((vi.mocked(apiClient.post).mock.calls[0][1] as FormData).get('file')).toHaveProperty(
      'name',
      file.name,
    )
    expect(result[0].trackingNumber).toBe('0012345678901234567890')
  })
  it('rejects oversized files before upload', async () => {
    await expect(
      readTrackingFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'tracking.xlsx')),
    ).rejects.toThrow('INVALID_SPREADSHEET')
    expect(apiClient.post).not.toHaveBeenCalled()
  })
})
