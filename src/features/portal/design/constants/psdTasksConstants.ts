export const STATUS_TABS = [
  { key: 'all', titleKey: 'portal.design.tabs.all', status: undefined },
  {
    key: 'Unassigned',
    titleKey: 'taskQueue.unassigned',
    status: undefined,
  },
  { key: 'New', titleKey: 'portal.design.tabs.new', status: 'NEW' },
  {
    key: 'Requested',
    titleKey: 'portal.design.tabs.requested',
    status: 'REQUESTED',
  },
  {
    key: 'Assigned',
    titleKey: 'portal.design.tabs.assigned',
    status: 'ASSIGNED',
  },
  {
    key: 'In Progress',
    titleKey: 'portal.design.tabs.inProgress',
    status: 'IN_PROGRESS',
  },
  {
    key: 'Uploaded',
    titleKey: 'portal.design.tabs.uploaded',
    status: 'SUBMITTED',
  },
  {
    key: 'QC Rejected',
    titleKey: 'portal.design.tabs.qcRejected',
    status: 'REJECTED',
  },
  {
    key: 'QC Passed',
    titleKey: 'portal.design.tabs.qcPassed',
    status: 'APPROVED',
  },
] as const
