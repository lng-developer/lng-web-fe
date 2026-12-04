import { apiClient } from '@/shared/api'
import { compactParams } from '@/shared/api/helpers'

export async function downloadCsv(path: string, filters: object, filename: string) {
  const blob = (await apiClient.get(path, {
    params: compactParams(filters),
    responseType: 'blob',
  })) as Blob
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    URL.revokeObjectURL(url)
  }
}
