import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { BuildOutlined, SafetyCertificateOutlined, ShopOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form } from 'antd'
import dayjs from 'dayjs'

import { authKeys } from '@/features/auth/api/authKeys'
import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { hasAnyPermission, useActionAccess } from '@/shared/auth/permissions'
import { useFeedbackToast } from '@/shared/ui'

import { type AccessExplorerSnapshot, loadAccessExplorer } from '../../../api/accessExplorerApi'
import {
  type AccessAssignmentInput,
  createAccessAssignment,
  deleteAccessAssignment,
  setScopedRolePermissions,
  updateAccessAssignment,
  updateGlobalAccess,
} from '../../api/accessMutationsApi'

type Assignment = AccessExplorerSnapshot['assignments']['items'][number]
type AssignmentFormValues = Omit<AccessAssignmentInput, 'accountId'>
type GlobalAccessFormValues = {
  customPermissionIds?: string[]
  roleIds?: string[]
  validFrom?: string | null
  validUntil?: string | null
}

export const useAccessEditor = () => {
  const { t } = useTranslation()
  const { accountId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const [globalForm] = Form.useForm<GlobalAccessFormValues>()
  const [assignmentForm] = Form.useForm<AssignmentFormValues>()
  const [overrideForm] = Form.useForm<{ permissionIds: string[] }>()

  const [editingAssignment, setEditingAssignment] = useState<Assignment>()
  const [isAssignmentOpen, setIsAssignmentOpen] = useState(false)
  const [overrideAssignment, setOverrideAssignment] = useState<Assignment>()
  const [assignmentToDelete, setAssignmentToDelete] = useState<Assignment>()

  const actionRbac = useCurrentAccount()?.actionRbac
  const can = useActionAccess()
  const legacy = hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })
  const canWrite = can('ACCESS_ASSIGNMENTS:READ', legacy)
  const canGrant = can('ACCESS_ASSIGNMENTS:GRANT', legacy)
  const canRevoke = can('ACCESS_ASSIGNMENTS:REVOKE', legacy)
  const canUpdate = can('ACCESS_ASSIGNMENTS:UPDATE', legacy)
  const canChangeGrants = canUpdate && canGrant && canRevoke
  const canReplace =
    can('ACCESS_ASSIGNMENTS:REPLACE_GLOBAL', legacy) &&
    canGrant &&
    canRevoke &&
    can('ACCOUNTS:READ', true)

  const accessExplorer = useQuery({
    queryKey: authKeys.accessExplorer.detail(accountId),
    queryFn: () => loadAccessExplorer(accountId),
    enabled: canWrite && Boolean(accountId),
  })

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: authKeys.accessExplorer.detail(accountId) })
    await queryClient.invalidateQueries({ queryKey: authKeys.accounts.all() })
  }

  const globalMutation = useMutation({
    mutationFn: (values: {
      roleIds: string[]
      customPermissionIds: string[]
      validFrom?: string | null
      validUntil?: string | null
    }) => updateGlobalAccess(accountId, values),
    onSuccess: async () => {
      showFeedbackToast('success', t('actionFeedback.saved'))
      await invalidate()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const assignmentMutation = useMutation({
    mutationFn: (
      input:
        | { id: string; values: Partial<AssignmentFormValues> }
        | { values: AssignmentFormValues },
    ) =>
      'id' in input
        ? updateAccessAssignment(input.id, input.values)
        : createAccessAssignment({ ...input.values, accountId }),
    onSuccess: async () => {
      setEditingAssignment(undefined)
      setIsAssignmentOpen(false)
      showFeedbackToast('success', t('actionFeedback.saved'))
      await invalidate()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteAccessAssignment,
    onSuccess: async () => {
      setAssignmentToDelete(undefined)
      showFeedbackToast('success', t('actionFeedback.deleted'))
      await invalidate()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const overrideMutation = useMutation({
    mutationFn: (permissionIds: string[] | null) =>
      actionRbac
        ? updateAccessAssignment(overrideAssignment!.id, { overridePermissionIds: permissionIds })
        : setScopedRolePermissions({
            permissionIds: permissionIds ?? [],
            roleId: overrideAssignment?.roleId ?? '',
            scopeId: overrideAssignment?.scopeId ?? '',
            scopeType: overrideAssignment?.scopeType ?? '',
          }),
    onSuccess: async () => {
      await invalidate()
      setOverrideAssignment(undefined)
      showFeedbackToast('success', t('actionFeedback.saved'))
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  useEffect(() => {
    if (accessExplorer.data?.account.access) {
      globalForm.setFieldsValue({
        customPermissionIds: accessExplorer.data.account.access.customPermissionIds ?? [],
        roleIds: accessExplorer.data.account.access.roleIds ?? [],
        validFrom: accessExplorer.data.account.access.validFrom ?? null,
        validUntil: accessExplorer.data.account.access.validUntil ?? null,
      })
    }
  }, [accessExplorer.data?.account.access, globalForm])

  const roleById = useMemo(
    () => new Map((accessExplorer.data?.roles.items ?? []).map((role) => [role.id, role])),
    [accessExplorer.data?.roles.items],
  )

  const scopeById = useMemo(
    () =>
      new Map(
        (accessExplorer.data?.scopes.items ?? []).map((scope) => [
          scope.scopeId ?? scope.id,
          scope,
        ]),
      ),
    [accessExplorer.data?.scopes.items],
  )

  const scopeOptions = (accessExplorer.data?.scopes.items ?? []).map((scope) => ({
    label: `${scope.name} (${scope.scopeType ?? ''})`,
    value: scope.scopeId ?? scope.id,
  }))

  const roleOptions = (accessExplorer.data?.roles.items ?? []).map((role) => ({
    label: role.name ?? role.code,
    value: role.id,
  }))

  const permissionSections = useMemo(() => {
    const groups = new Map<string, { title: string; options: { label: string; value: string }[] }>()

    for (const permission of accessExplorer.data?.permissions.items ?? []) {
      const label = permission.code
      const key = permission.code.includes(':')
        ? permission.code.split(':')[0]
        : permission.code.includes('.')
          ? permission.code.split('.')[0]
          : permission.code.includes('_')
            ? permission.code.split('_')[0]
            : 'general'

      const group = groups.get(key) ?? { title: key, options: [] }
      group.options.push({ label, value: permission.id })
      groups.set(key, group)
    }

    return Array.from(groups.values())
  }, [accessExplorer.data?.permissions.items])

  const openAssignment = (assignment?: Assignment) => {
    setEditingAssignment(assignment)
    assignmentForm.setFieldsValue(
      assignment ?? {
        customPermissionIds: [],
        roleId: undefined,
        scopeId: undefined,
        scopeType: undefined,
        validFrom: null,
        validUntil: null,
      },
    )
    setIsAssignmentOpen(true)
  }

  const closeAssignment = () => {
    setEditingAssignment(undefined)
    setIsAssignmentOpen(false)
  }

  const openOverride = (assignment: Assignment) => {
    const rule = accessExplorer.data?.scopedRolePermissions.items.find(
      (item) =>
        item.roleId === assignment.roleId &&
        item.scopeId === assignment.scopeId &&
        (!actionRbac || item.scopeType === assignment.scopeType),
    )

    setOverrideAssignment(assignment)
    overrideForm.setFieldsValue({
      permissionIds: actionRbac
        ? (assignment.overridePermissionIds ??
          Array.from(
            new Set([
              ...(rule?.permissionIds ?? roleById.get(assignment.roleId ?? '')?.permissions ?? []),
              ...(assignment.customPermissionIds ?? []),
            ]),
          ))
        : (rule?.permissionIds ?? roleById.get(assignment.roleId ?? '')?.permissions ?? []),
    })
  }

  const closeOverride = () => setOverrideAssignment(undefined)

  const openDeleteAssignment = (assignment: Assignment) => {
    setAssignmentToDelete(assignment)
  }

  const closeDeleteAssignment = () => setAssignmentToDelete(undefined)

  const submitGlobalAccess = (values: GlobalAccessFormValues) => {
    globalMutation.mutate({
      customPermissionIds: values.customPermissionIds ?? [],
      roleIds: values.roleIds ?? [],
      validFrom: values.validFrom ?? null,
      validUntil: values.validUntil ?? null,
    })
  }

  const submitAssignment = (values: Omit<AssignmentFormValues, 'scopeType'>) => {
    if (editingAssignment && !canChangeGrants) {
      assignmentMutation.mutate({
        id: editingAssignment.id,
        values: { validFrom: values.validFrom ?? null, validUntil: values.validUntil ?? null },
      })
      return
    }
    const scope = scopeById.get(values.scopeId)
    if (!scope?.scopeType) return

    assignmentMutation.mutate({
      ...(editingAssignment ? { id: editingAssignment.id } : {}),
      values: {
        ...values,
        customPermissionIds: values.customPermissionIds ?? [],
        scopeType: scope.scopeType,
      },
    })
  }

  const submitOverride = (values: { permissionIds?: string[] }) => {
    overrideMutation.mutate(values.permissionIds ?? [])
  }

  const confirmDeleteAssignment = () => {
    if (assignmentToDelete) deleteMutation.mutate(assignmentToDelete.id)
  }

  const getScopeIcon = (scopeType?: string) => {
    if (scopeType === 'shop') return <ShopOutlined />
    if (scopeType === 'vendor') return <BuildOutlined />
    return <SafetyCertificateOutlined />
  }

  const getScopeName = (assignment: Assignment) =>
    scopeById.get(assignment.scopeId ?? '')?.name ?? assignment.scopeId

  const getRoleName = (assignment: Assignment) =>
    roleById.get(assignment.roleId ?? '')?.name ??
    roleById.get(assignment.roleId ?? '')?.code ??
    assignment.roleId

  const getAssignmentWindowText = (assignment: Assignment) => {
    const from = assignment.validFrom
      ? `${t('auth.accessEditor.from')}: ${dayjs(assignment.validFrom).format('DD/MM/YYYY HH:mm')}`
      : null
    const until = assignment.validUntil
      ? `${t('auth.accessEditor.until')}: ${dayjs(assignment.validUntil).format('DD/MM/YYYY HH:mm')}`
      : null

    return [from, until].filter(Boolean).join(' • ') || t('auth.accessEditor.always')
  }

  const accountStatus = String(accessExplorer.data?.account.account.status ?? '')

  return [
    {
      t,
      globalForm,
      assignmentForm,
      overrideForm,
      editingAssignment,
      isAssignmentOpen,
      overrideAssignment,
      assignmentToDelete,
      scopeOptions,
      roleOptions,
      permissionSections,
      accountStatus,
      globalMutation,
      assignmentMutation,
      deleteMutation,
      overrideMutation,
      openAssignment,
      closeAssignment,
      openOverride,
      closeOverride,
      openDeleteAssignment,
      closeDeleteAssignment,
      submitGlobalAccess,
      submitAssignment,
      submitOverride,
      confirmDeleteAssignment,
      getScopeIcon,
      getScopeName,
      getRoleName,
      getAssignmentWindowText,
      backToAccounts: () => navigate('/auth/accounts'),
    },
    {
      canWrite,
      canGrant,
      canRevoke,
      canUpdate,
      canChangeGrants,
      canReplace,
      actionRbac,
      accessExplorer,
    },
  ] as const
}
