import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, Button, Input, Space, Spin, Empty } from 'antd'
import { normalizeApiError } from '@/shared/api'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import { FeedbackAlert, PopupModal, type PopupModalAnchor, useFeedbackToast } from '@/shared/ui'
import { matchesCase, useOrderCases, useCaseDetail } from '../hooks/useOrderCases'
import { useOrderActionsMutation } from '../hooks/useOrderActionsMutation'
import { CaseActions } from './cases/CaseActions'
import { CaseSelector } from './cases/CaseSelector'
import { CaseDetails } from './cases/CaseDetails'
import { CaseEditor } from './cases/CaseEditor'
import styles from './cases/CaseDetails.module.scss'
import type { OrderCase, CaseAction } from '../api/orderApi'

type Props = {
  readonly open: boolean
  readonly onClose: () => void
  readonly anchor?: PopupModalAnchor
  readonly orderId: string
  readonly shopId?: string
  readonly externalId?: string
  readonly initialCaseId?: string
  readonly account?: Parameters<typeof canUseScopedPermission>[0]
}
export function OrderCaseModal(props: Props) {
  return props.open ? (
    <CaseWorkspace key={[props.shopId, props.orderId, props.initialCaseId].join(':')} {...props} />
  ) : null
}
function CaseWorkspace({
  onClose,
  anchor,
  orderId,
  shopId,
  externalId,
  account,
  initialCaseId,
}: Props) {
  const { t } = useTranslation()
  const { modal } = App.useApp()
  const toast = useFeedbackToast()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(initialCaseId ?? null)
  const [mode, setMode] = useState<'view' | 'create' | 'edit'>('view')
  const [comment, setComment] = useState('')
  const [note, setNote] = useState('')
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<number>()
  const list = useOrderCases(orderId, shopId, page)
  const items = list.data?.items.filter((row) => matchesCase(row, orderId, shopId)) ?? []
  const total = list.data?.pagination.total ?? 0
  if (list.data && page > Math.max(1, Math.ceil(total / 20)))
    setPage(Math.max(1, Math.ceil(total / 20)))
  if (!selected && mode === 'view' && items.length) {
    const open = items.filter((row) => row.status === 'OPEN')
    setSelected((open.find((row) => row.blocking) ?? open[0] ?? items[0]).id)
  }
  const detail = useCaseDetail(selected)
  const row = detail.data
  const failed = list.error ?? detail.error
  const denied =
    error === 403 || Boolean(row && (!matchesCase(row, orderId, shopId) || row.id !== selected))
  const status = denied ? 403 : failed ? normalizeApiError(failed).status : null
  const scope = { scopeType: 'shop', scopeId: shopId ?? row?.shopId }
  const write = canUseScopedPermission(account, 'ORDERS:WRITE', scope)
  const manage = write && canUseScopedPermission(account, 'ORDERS:CASE_MANAGE', scope)
  const allowed = (action: CaseAction) =>
    (row?.status === 'OPEN' ||
      (action === 'COMMENT' && row?.allowedActions?.includes('COMMENT'))) &&
    (row.allowedActions?.includes(action) ?? (!row.source || row.source === 'LEGACY'))
  const edit = manage && allowed('EDIT') && row?.caseType !== 'VENDOR_SUBMISSION'
  const resolve = manage && allowed('RESOLVE'),
    cancel = manage && allowed('CANCEL')
  const mutation = useOrderActionsMutation({
    orderId,
    caseId: selected ?? undefined,
    onSuccess: (result, action) => {
      setError(undefined)
      if (action.kind === 'case-comment') {
        setComment('')
        toast('success', t('orders.messages.commentAdded'))
        return
      }
      if (action.kind === 'case-save') {
        const saved = result as OrderCase
        if (saved?.id && matchesCase(saved, orderId, shopId)) setSelected(saved.id)
        setDirty(false)
        setMode('view')
      }
      setNote('')
      toast(
        'success',
        t('orders.messages.updated', { orderId: externalId ?? row?.orderExternalId ?? '' }),
      )
    },
    onError: (err) => {
      const code = normalizeApiError(err).status
      setError(code ?? 500)
    },
  })
  const pending = mutation.isPending || detail.isFetching
  function change(next: () => void) {
    if (mutation.isPending) return
    function apply() {
      setMode('view')
      setDirty(false)
      setComment('')
      setNote('')
      setError(undefined)
      next()
    }
    if (dirty || comment || note) modal.confirm({ title: t('orders.case.discard'), onOk: apply })
    else apply()
  }
  function refresh() {
    void list.refetch()
    if (selected) void detail.refetch()
  }
  return (
    <PopupModal
      open
      anchor={anchor}
      centered
      width={990}
      footer={null}
      onCancel={() => change(onClose)}
      title={[
        t('orders.actions.manageCase'),
        !denied && !failed && (externalId ?? row?.orderExternalId),
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      {failed || denied ? (
        <FeedbackAlert
          type="error"
          title={t(
            status === 403
              ? 'orders.case.denied'
              : status === 404
                ? 'orders.case.missing'
                : 'orders.messages.caseLoadFailed',
          )}
          action={status !== 403 && <Button onClick={refresh}>{t('orders.actions.retry')}</Button>}
        />
      ) : list.isPending ? (
        <Spin />
      ) : (
        <div className={styles.layout}>
          <div>
            <Space wrap>
              <Button disabled={mutation.isPending} onClick={refresh}>
                {t('orders.actions.refresh')}
              </Button>
              {manage && mode !== 'create' && (
                <Button onClick={() => change(() => setMode('create'))}>
                  {t('orders.actions.createCase')}
                </Button>
              )}
            </Space>
            <CaseSelector
              items={items}
              page={page}
              total={total}
              selected={mode === 'create' ? null : selected}
              onSelect={(id) => change(() => setSelected(id))}
              onPage={(next) =>
                change(() => {
                  setSelected(null)
                  setPage(next)
                })
              }
            />
          </div>
          <div className={styles.detail}>
            {error && (
              <FeedbackAlert
                type="error"
                title={t(error === 409 ? 'orders.case.conflict' : 'orders.messages.actionFailed')}
              />
            )}
            {(mode === 'create' && manage) || (mode === 'edit' && edit) ? (
              <CaseEditor
                key={mode === 'create' ? 'new' : selected}
                row={mode === 'edit' ? row : undefined}
                orderId={orderId}
                pending={pending}
                onChange={() => setDirty(true)}
                onCancel={() => change(() => setMode('view'))}
                onSave={(input) =>
                  mutation.mutate({
                    kind: 'case-save',
                    input,
                    orderCase: mode === 'edit' ? row : undefined,
                  })
                }
              />
            ) : !selected ? (
              <Empty />
            ) : !row ? (
              <Spin />
            ) : (
              <>
                <CaseDetails row={row} />
                <CaseActions
                  key={row.id}
                  row={row}
                  account={account}
                  pending={pending}
                  onAction={mutation.mutate}
                  onError={setError}
                />
                {write && allowed('COMMENT') && (
                  <Space.Compact block>
                    <Input
                      disabled={pending}
                      value={comment}
                      placeholder={t('orders.case.newComment')}
                      onChange={(e) => setComment(e.target.value)}
                    />
                    <Button
                      loading={pending}
                      disabled={!comment.trim()}
                      onClick={() =>
                        mutation.mutate({
                          kind: 'case-comment',
                          orderCase: row,
                          body: comment.trim(),
                        })
                      }
                    >
                      {t('orders.actions.addComment')}
                    </Button>
                  </Space.Compact>
                )}
                {(resolve || cancel || note) && (
                  <Input.TextArea
                    disabled={pending || !(resolve || cancel)}
                    value={note}
                    placeholder={t('orders.case.outcomeNote')}
                    onChange={(e) => setNote(e.target.value)}
                  />
                )}
                <Space wrap>
                  {edit && (
                    <Button onClick={() => change(() => setMode('edit'))}>
                      {t('orders.actions.updateCase')}
                    </Button>
                  )}
                  {resolve && (
                    <Button
                      type="primary"
                      disabled={pending || !note.trim()}
                      onClick={() =>
                        mutation.mutate({ kind: 'case-resolve', orderCase: row, note: note.trim() })
                      }
                    >
                      {t('orders.actions.resolveCase')}
                    </Button>
                  )}
                  {cancel && (
                    <Button
                      danger
                      disabled={pending || !note.trim()}
                      onClick={() =>
                        mutation.mutate({ kind: 'case-cancel', orderCase: row, note: note.trim() })
                      }
                    >
                      {t('orders.actions.cancelCase')}
                    </Button>
                  )}
                </Space>
              </>
            )}
          </div>
        </div>
      )}
    </PopupModal>
  )
}
export default OrderCaseModal
