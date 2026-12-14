import type { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'

import {
  listOrderWorkbench,
  listOrderWorkbenchDetails,
  type OrderWorkbenchResult,
} from './orderApi'
import { orderWorkbenchDetailParams } from './orderKeys'

type DetailRequest = {
  orderId: string
  signal: AbortSignal
  resolve: (result: OrderWorkbenchResult) => void
  reject: (error: unknown) => void
}

const MAX_BATCH_SIZE = 20
const pendingByClient = new WeakMap<QueryClient, DetailRequest[]>()

async function fetchSingle({ orderId, signal, resolve, reject }: DetailRequest) {
  try {
    resolve(await listOrderWorkbench(orderWorkbenchDetailParams(orderId), signal))
  } catch (error) {
    reject(error)
  }
}

async function fetchBatch(requests: DetailRequest[]) {
  const controller = new AbortController()
  const unsubscribe = requests.map(({ signal, reject }) => {
    const abort = () => {
      reject(signal.reason)
      if (requests.every(({ signal }) => signal.aborted)) controller.abort()
    }
    signal.addEventListener('abort', abort, { once: true })
    return () => signal.removeEventListener('abort', abort)
  })

  try {
    const result = await listOrderWorkbenchDetails(
      requests.map(({ orderId }) => orderId),
      controller.signal,
    )
    const rowsById = new Map(result.items.map((row) => [row.order.id, row]))
    for (const { orderId, signal, resolve } of requests) {
      if (signal.aborted) continue
      const row = rowsById.get(orderId)
      resolve({ items: row ? [row] : [], pagination: { page: 1, limit: 1, total: row ? 1 : 0 } })
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      // An older backend only supports the singular route.
      for (const request of requests) {
        if (!request.signal.aborted) void fetchSingle(request)
      }
    } else {
      for (const { reject } of requests) reject(error)
    }
  } finally {
    unsubscribe.forEach((remove) => remove())
  }
}

export function fetchOrderWorkbenchDetail(
  client: QueryClient,
  orderId: string,
  signal: AbortSignal,
) {
  return new Promise<OrderWorkbenchResult>((resolve, reject) => {
    const request = { orderId, signal, resolve, reject }
    const pending = pendingByClient.get(client)
    if (pending) {
      pending.push(request)
      return
    }

    const queued = [request]
    pendingByClient.set(client, queued)
    // Collect details entering the viewport together while retaining their individual query keys.
    setTimeout(() => {
      pendingByClient.delete(client)
      const active = queued.filter(({ signal, reject }) => {
        if (!signal.aborted) return true
        reject(signal.reason)
        return false
      })
      for (let offset = 0; offset < active.length; offset += MAX_BATCH_SIZE) {
        const group = active.slice(offset, offset + MAX_BATCH_SIZE)
        if (group.length === 1) void fetchSingle(group[0])
        else void fetchBatch(group)
      }
    }, 16)
  })
}
