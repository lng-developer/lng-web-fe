import { downloadExportBlob } from '@/shared/activity'

export async function downloadCsv(path: string, filters: object, filename: string, title?: string) {
  await downloadExportBlob({
    path,
    params: filters,
    filename,
    title: title || filename,
    autoDownload: true,
  })
}
