import type { OutputFileFilters, ProductionParams } from './productionApi'

export const productionKeys = {
  all: ['production'] as const,
  lists: () => [...productionKeys.all, 'list'] as const,
  outputFileLists: () => [...productionKeys.all, 'output-files'] as const,
  outputFiles: (params: OutputFileFilters & { page: number; limit: number }) =>
    [...productionKeys.outputFileLists(), params] as const,
  list: (params: ProductionParams) => [...productionKeys.all, 'list', params] as const,
  summaries: () => [...productionKeys.all, 'summary'] as const,
  summary: (params: Omit<ProductionParams, 'page' | 'limit'>) =>
    [...productionKeys.all, 'summary', params] as const,
  queueSummaries: () => [...productionKeys.all, 'queue-summary'] as const,
  queueSummary: (params: Omit<ProductionParams, 'page' | 'limit'>) =>
    [...productionKeys.all, 'queue-summary', 'unassigned-actionable', params] as const,
  detail: (id: string) => [...productionKeys.all, 'detail', id] as const,
  scaleAssignees: () => [...productionKeys.all, 'scale-assignees'] as const,
}
