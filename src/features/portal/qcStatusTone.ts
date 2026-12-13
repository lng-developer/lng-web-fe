export function qcStatusTone(status: string) {
  if (status === 'QC_PENDING') return 'pending'
  if (status === 'QC_REJECTED') return 'critical'
}
