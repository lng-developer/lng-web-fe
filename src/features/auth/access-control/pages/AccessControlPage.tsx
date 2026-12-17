import { memo, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import {
  ApartmentOutlined,
  DeleteOutlined,
  EditOutlined,
  KeyOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Checkbox,
  Collapse,
  Divider,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { authKeys } from '@/features/auth/api/authKeys'
import {
  createPermission,
  deletePermission,
  type PermissionInput,
  updatePermission,
} from '@/features/auth/permissions/api/permissionsApi'
import {
  createRole,
  deleteRole,
  grantRolePermission,
  revokeRolePermission,
  type RoleCatalog,
  type RoleInput,
  updateRole,
} from '@/features/auth/roles/api/rolesApi'
import {
  createScope,
  deactivateScope,
  loadScopes,
  type ScopeInput,
  updateScope,
} from '@/features/auth/scopes/api/scopesApi'
import { hasAnyPermission, useActionAccess } from '@/shared/auth/permissions'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { DEFAULT_TABLE_PAGINATION } from '@/shared/constants/enum'
import {
  ConfirmDangerModal,
  FeedbackAlert,
  FormActions,
  MetricCard,
  SearchInput,
  SectionCard,
  StatusTag,
  useFeedbackToast,
} from '@/shared/ui'

import { useRolesQuery, useScopesQuery } from '../hooks'
import styles from './AccessControlPage.module.scss'

type Role = RoleCatalog['roles']['items'][number]
type Permission = RoleCatalog['permissions']['items'][number]
type Scope = Awaited<ReturnType<typeof loadScopes>>['items'][number]
type Editor =
  | { kind: 'role'; item?: Role }
  | { kind: 'permission'; item?: Permission }
  | { kind: 'scope'; item?: Scope }
type DeleteTarget =
  | { kind: 'role'; item: Role }
  | { kind: 'permission'; item: Permission }
  | { kind: 'scope'; item: Scope }
const scopeTypes: ScopeInput['scopeType'][] = ['department', 'team', 'shop', 'vendor']
type AccessControlTab = 'roles' | 'permissions' | 'scopes'
const VALID_TABS: AccessControlTab[] = ['roles', 'permissions', 'scopes']

const RolePermissions = memo(function RolePermissions({
  canGrant,
  canRevoke,
  delegableIds,
  permissions,
  role,
}: {
  canGrant: boolean
  canRevoke: boolean
  delegableIds: ReadonlySet<string> | null
  permissions: Permission[]
  role: Role
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const initialIds = role.permissionIds ?? role.permissions ?? []
  const actionRbac = useAuthStore((state) => state.account?.actionRbac)
  const [selectedIds, setSelectedIds] = useState<string[]>(initialIds)
  const [search, setSearch] = useState('')
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (actionRbac) {
        for (const id of initialIds) {
          if (canRevoke && !selectedIds.includes(id)) await revokeRolePermission(role.id, id)
        }
        for (const id of selectedIds) {
          if (canGrant && !initialIds.includes(id)) await grantRolePermission(role.id, id)
        }
        return
      }
      await updateRole(role.id, {
        code: role.code,
        description: role.description,
        name: role.name ?? role.code,
        permissionIds: selectedIds,
      })
    },
    onSuccess: () => {
      showFeedbackToast('success', t('actionFeedback.saved'))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: authKeys.roles.all() }),
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const filteredPermissions = permissions.filter((permission) =>
    `${permission.name ?? ''} ${permission.code}`.toLowerCase().includes(search.toLowerCase()),
  )
  const isDirty = [...selectedIds].sort().join('|') !== [...initialIds].sort().join('|')

  return (
    <div className={styles.permissionEditor}>
      <div className={styles.editorToolbar}>
        <SearchInput
          placeholder={t('auth.accessControl.searchPermissions')}
          value={search}
          onSearchChange={setSearch}
        />
        {(canGrant || canRevoke) && (
          <Button
            type="primary"
            disabled={!isDirty}
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {t('auth.accessControl.savePermissions')}
          </Button>
        )}
      </div>
      {isDirty && <FeedbackAlert type="warning" title={t('actionFeedback.unsaved')} />}
      <div className={styles.permissionGrid}>
        {filteredPermissions.map((permission) => (
          <Checkbox
            key={permission.id}
            checked={selectedIds.includes(permission.id)}
            disabled={
              saveMutation.isPending ||
              (delegableIds !== null && !delegableIds.has(permission.id)) ||
              (initialIds.includes(permission.id) ? !canRevoke : !canGrant)
            }
            onChange={({ target: { checked } }) =>
              setSelectedIds((ids) =>
                checked ? [...ids, permission.id] : ids.filter((id) => id !== permission.id),
              )
            }
          >
            <span className={styles.permissionName}>{permission.name ?? permission.code}</span>
            <Typography.Text type="secondary" style={{ fontSize: 11, fontFamily: 'monospace' }}>
              {permission.code}
            </Typography.Text>
          </Checkbox>
        ))}
      </div>
    </div>
  )
})

export function AccessControlPage() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const [search, setSearch] = useState('')
  const [rolePermissionSearch, setRolePermissionSearch] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>()
  const [roleForm] = Form.useForm<RoleInput>()
  const [permissionForm] = Form.useForm<PermissionInput>()
  const [scopeForm] = Form.useForm<ScopeInput>()
  const can = useActionAccess()
  const legacy = hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })
  const legacyRead = hasAnyPermission(['AUTH:READ', 'AUTH:WRITE'], { globalOnly: true })
  const readableTabs = VALID_TABS.filter((tab) => can(tab.toUpperCase() + ':READ', legacyRead))
  const readRoles = readableTabs.includes('roles')
  const readPermissions = readableTabs.includes('permissions')
  const readScopes = readableTabs.includes('scopes')
  const canGrant = can('ROLES:GRANT_PERMISSION', legacy)
  const canRevoke = can('ROLES:REVOKE_PERMISSION', legacy)
  const actor = useAuthStore((state) => state.account)
  const restricted = actor?.actionRbac && !actor.roles?.includes('SUPER_ADMIN')
  const editRoleGrants =
    readPermissions &&
    canGrant &&
    (!editor?.item || (canRevoke && can('ROLES:UPDATE_METADATA', legacy)))
  const activeTab = readableTabs.find((tab) => tab === searchParams.get('tab')) ?? readableTabs[0]
  const handleTabChange = (nextTab: string) => {
    if (!readableTabs.includes(nextTab as AccessControlTab)) return
    setSearchParams({ tab: nextTab })
  }

  const rolesQuery = useRolesQuery(readRoles, readPermissions)
  const scopesQuery = useScopesQuery(readScopes)

  const closeEditor = () => setEditor(undefined)

  const saveMutation = useMutation({
    mutationFn: async (values: RoleInput | PermissionInput | ScopeInput) => {
      if (!editor) return
      if (editor.kind === 'role') {
        return editor.item
          ? updateRole(editor.item.id, values as RoleInput)
          : createRole(values as RoleInput)
      }
      if (editor.kind === 'permission') {
        return editor.item
          ? updatePermission(editor.item.id, values as PermissionInput)
          : createPermission(values as PermissionInput)
      }
      return editor.item
        ? updateScope(editor.item.id, { name: (values as ScopeInput).name })
        : createScope(values as ScopeInput)
    },
    onSuccess: async () => {
      closeEditor()
      showFeedbackToast('success', t('actionFeedback.saved'))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.roles.all() }),
        queryClient.invalidateQueries({ queryKey: authKeys.scopes.all() }),
        queryClient.invalidateQueries({ queryKey: authKeys.roles.catalog() }),
      ])
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (target: DeleteTarget) => {
      if (target.kind === 'role') return deleteRole(target.item.id)
      if (target.kind === 'permission') return deletePermission(target.item.id)
      return deactivateScope(target.item.id)
    },
    onSuccess: async (_result, target) => {
      setDeleteTarget(undefined)
      showFeedbackToast(
        'success',
        t(target.kind === 'scope' ? 'actionFeedback.deactivated' : 'actionFeedback.deleted'),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.roles.all() }),
        queryClient.invalidateQueries({ queryKey: authKeys.scopes.all() }),
        queryClient.invalidateQueries({ queryKey: authKeys.roles.catalog() }),
      ])
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const query = search.trim().toLowerCase()
  const roles = useMemo(
    () =>
      (rolesQuery.data?.roles.items ?? []).filter((role) =>
        `${role.name ?? ''} ${role.code}`.toLowerCase().includes(query),
      ),
    [query, rolesQuery.data],
  )
  const permissions = useMemo(
    () => rolesQuery.data?.permissions.items ?? [],
    [rolesQuery.data?.permissions.items],
  )
  const delegableIds = useMemo(
    () =>
      restricted ? new Set(permissions.filter((p) => p.globalDelegable).map((p) => p.id)) : null,
    [permissions, restricted],
  )
  const visiblePermissions = useMemo(
    () =>
      permissions.filter((permission) =>
        `${permission.name ?? ''} ${permission.code}`.toLowerCase().includes(query),
      ),
    [permissions, query],
  )
  const scopes = useMemo(
    () =>
      (scopesQuery.data?.items ?? []).filter((scope) =>
        `${scope.name} ${scope.scopeType} ${scope.scopeId}`.toLowerCase().includes(query),
      ),
    [query, scopesQuery.data?.items],
  )
  const roleFormPermissions = useMemo(
    () =>
      permissions.filter((permission) =>
        `${permission.name ?? ''} ${permission.code}`
          .toLowerCase()
          .includes(rolePermissionSearch.toLowerCase()),
      ),
    [permissions, rolePermissionSearch],
  )

  function openEditor(nextEditor: Editor) {
    setEditor(nextEditor)
    if (nextEditor.kind === 'role') {
      setRolePermissionSearch('')
      const role = nextEditor.item
      roleForm.setFieldsValue({
        code: role?.code ?? '',
        description: role?.description ?? '',
        name: role?.name ?? '',
        permissionIds: role?.permissionIds ?? role?.permissions ?? [],
      })
    } else if (nextEditor.kind === 'permission') {
      const permission = nextEditor.item
      permissionForm.setFieldsValue({
        code: permission?.code ?? '',
        description: permission?.description ?? '',
        name: permission?.name ?? '',
      })
    } else {
      const scope = nextEditor.item
      scopeForm.setFieldsValue({
        name: scope?.name ?? '',
        scopeId: scope?.scopeId ?? '',
        scopeType: (scope?.scopeType ?? 'department').toLowerCase() as ScopeInput['scopeType'],
      })
    }
  }

  function nodeActions(
    resource: 'ROLES' | 'PERMISSIONS' | 'SCOPES',
    edit: () => void,
    remove: () => void,
    removeLabel: string,
  ) {
    const canEdit = can(resource + (resource === 'SCOPES' ? ':UPDATE' : ':UPDATE_METADATA'), legacy)
    const canDelete = can(resource + (resource === 'SCOPES' ? ':DEACTIVATE' : ':DELETE'), legacy)
    if (!canEdit && !canDelete) return null
    return (
      <Space className={styles.nodeActions} onClick={(event) => event.stopPropagation()}>
        {canEdit && (
          <Tooltip title={t('auth.accessEditor.edit')}>
            <Button
              type="text"
              icon={<EditOutlined aria-hidden />}
              aria-label={t('auth.accessEditor.edit')}
              onClick={edit}
            />
          </Tooltip>
        )}
        {canDelete && (
          <Tooltip title={removeLabel}>
            <Button
              danger
              type="text"
              icon={<DeleteOutlined aria-hidden />}
              aria-label={removeLabel}
              onClick={remove}
            />
          </Tooltip>
        )}
      </Space>
    )
  }

  const tabItems = [
    {
      key: 'roles',
      label: (
        <span>
          <SafetyCertificateOutlined style={{ marginRight: 6 }} />
          {t('auth.accessControl.roles')} ({roles.length})
        </span>
      ),
      children: (
        <SectionCard
          title={t('auth.accessControl.roles')}
          extra={
            can('ROLES:CREATE', legacy) ? (
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden />}
                onClick={() => openEditor({ kind: 'role' })}
              >
                {t('auth.roles.create')}
              </Button>
            ) : null
          }
        >
          <Collapse
            className={styles.branch}
            bordered={false}
            items={roles.map((role) => {
              const isSystemRole = role.code === 'SUPER_ADMIN'
              const manageable =
                !delegableIds ||
                (!['ADMIN', 'SYSTEM_ADMIN'].includes(role.code) &&
                  !actor?.roles?.includes(role.code) &&
                  (role.permissionIds ?? role.permissions ?? []).every((id) =>
                    delegableIds.has(id),
                  ))
              return {
                key: role.id,
                collapsible: isSystemRole ? ('disabled' as const) : undefined,
                label: (
                  <span className={styles.nodeLabel}>
                    <Typography.Text strong style={{ fontSize: 14 }}>
                      {role.name ?? role.code}
                    </Typography.Text>
                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 12, fontFamily: 'monospace' }}
                    >
                      {role.code}
                    </Typography.Text>
                    {isSystemRole ? (
                      <Tag color="gold">{t('auth.accessControl.fullAccessAutomatic')}</Tag>
                    ) : (
                      <Tag data-tone="accent">
                        {(role.permissionIds ?? role.permissions ?? []).length}{' '}
                        {t('auth.accessControl.granted')}
                      </Tag>
                    )}
                    {isSystemRole || !manageable
                      ? null
                      : nodeActions(
                          'ROLES',
                          () => openEditor({ kind: 'role', item: role }),
                          () => setDeleteTarget({ kind: 'role', item: role }),
                          t('auth.accessEditor.delete'),
                        )}
                  </span>
                ),
                children:
                  isSystemRole || !readPermissions ? null : (
                    <RolePermissions
                      key={`${role.id}:${(role.permissionIds ?? role.permissions ?? []).join(',')}`}
                      canGrant={manageable && canGrant}
                      canRevoke={manageable && canRevoke}
                      delegableIds={delegableIds}
                      role={role}
                      permissions={permissions}
                    />
                  ),
              }
            })}
          />
        </SectionCard>
      ),
    },
    {
      key: 'permissions',
      label: (
        <span>
          <KeyOutlined style={{ marginRight: 6 }} />
          {t('auth.permissions.catalog')} ({visiblePermissions.length})
        </span>
      ),
      children: (
        <SectionCard
          title={t('auth.permissions.catalog')}
          extra={
            can('PERMISSIONS:CREATE', legacy) ? (
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden />}
                onClick={() => openEditor({ kind: 'permission' })}
              >
                {t('auth.permissions.create')}
              </Button>
            ) : null
          }
        >
          <div className={styles.catalogGrid}>
            {visiblePermissions.map((permission) => {
              const domain = permission.code.includes(':')
                ? permission.code.split(':')[0]
                : permission.code.includes('.')
                  ? permission.code.split('.')[0]
                  : null
              return (
                <div className={styles.catalogItem} key={permission.id}>
                  <div className={styles.catalogItemHeader}>
                    {domain ? <span className={styles.domainBadge}>{domain}</span> : null}
                    <span style={{ fontWeight: 500 }}>{permission.name ?? permission.code}</span>
                    <div className={styles.catalogItemActions}>
                      {nodeActions(
                        'PERMISSIONS',
                        () => openEditor({ kind: 'permission', item: permission }),
                        () => setDeleteTarget({ kind: 'permission', item: permission }),
                        t('auth.accessEditor.delete'),
                      )}
                    </div>
                  </div>
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 11, fontFamily: 'monospace' }}
                  >
                    {permission.code}
                  </Typography.Text>
                </div>
              )
            })}
          </div>
        </SectionCard>
      ),
    },
    {
      key: 'scopes',
      label: (
        <span>
          <ApartmentOutlined style={{ marginRight: 6 }} />
          {t('auth.scopes.catalog')} ({scopes.length})
        </span>
      ),
      children: (
        <SectionCard
          title={t('auth.scopes.catalog')}
          extra={
            can('SCOPES:CREATE', legacy) ? (
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden />}
                onClick={() => openEditor({ kind: 'scope' })}
              >
                {t('auth.scopes.create')}
              </Button>
            ) : null
          }
        >
          <CoreDataTable
            size="small"
            rowKey="id"
            loading={scopesQuery.isLoading}
            dataSource={scopes}
            scroll={{ y: 'calc(100vh - 500px)' }}
            pagination={DEFAULT_TABLE_PAGINATION}
            columns={[
              {
                title: t('auth.scopes.name'),
                dataIndex: 'name',
                render: (val) => <Typography.Text strong>{val}</Typography.Text>,
              },
              {
                title: t('auth.scopes.scopeId'),
                dataIndex: 'scopeId',
                render: (val) => (
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 12, fontFamily: 'monospace' }}
                  >
                    {val}
                  </Typography.Text>
                ),
              },
              {
                title: t('auth.scopes.type'),
                dataIndex: 'scopeType',
                render: (val) => (
                  <Tag color="geekblue">
                    {t(`auth.scopes.types.${String(val).toLowerCase()}`, {
                      defaultValue: String(val),
                    })}
                  </Tag>
                ),
              },
              {
                title: t('auth.scopes.status'),
                dataIndex: 'status',
                render: (val) => {
                  const normalized = String(val).toLowerCase()
                  return (
                    <StatusTag status={normalized === 'active' ? 'approved' : 'cancelled'}>
                      {t(`auth.scopes.statuses.${normalized}`, { defaultValue: String(val) })}
                    </StatusTag>
                  )
                },
              },
              {
                title: '',
                align: 'right',
                render: (_, scope) =>
                  nodeActions(
                    'SCOPES',
                    () => openEditor({ kind: 'scope', item: scope }),
                    () => setDeleteTarget({ kind: 'scope', item: scope }),
                    t('auth.scopes.deactivate'),
                  ),
              },
            ]}
          />
        </SectionCard>
      ),
    },
  ]

  if (!readableTabs.length) return <AccessDeniedResult />

  return (
    <section className={styles.page}>
      {/* Summary Metric Cards */}
      <div className={styles.metrics}>
        {readRoles && (
          <MetricCard
            icon={<SafetyCertificateOutlined />}
            variant="primary"
            label={t('auth.accessControl.roles')}
            value={roles.length}
            loading={rolesQuery.isLoading}
          />
        )}
        {readPermissions && (
          <MetricCard
            icon={<KeyOutlined />}
            variant="info"
            label={t('auth.permissions.catalog')}
            value={permissions.length}
            loading={rolesQuery.isLoading}
          />
        )}
        {readScopes && (
          <MetricCard
            icon={<ApartmentOutlined />}
            variant="success"
            label={t('auth.scopes.catalog')}
            value={scopes.length}
            loading={scopesQuery.isLoading}
          />
        )}
        <MetricCard
          icon={<LockOutlined />}
          variant="neutral"
          label={t('auth.accessControl.scopedAccessStatus')}
          value={t('auth.accessControl.scopedAccessEnforced')}
          loading={rolesQuery.isLoading}
        />
      </div>

      {rolesQuery.error || scopesQuery.error ? (
        <FeedbackAlert
          type="error"
          title={t('auth.accessControl.unavailable')}
          action={
            <Button
              type="link"
              icon={<ReloadOutlined aria-hidden />}
              onClick={() =>
                void Promise.all([
                  (readRoles || readPermissions) && rolesQuery.refetch(),
                  readScopes && scopesQuery.refetch(),
                ])
              }
            >
              {t('auth.accessExplorer.retry')}
            </Button>
          }
        />
      ) : null}

      <div className={styles.toolbar}>
        <SearchInput
          className={styles.toolbarSearch}
          placeholder={t('auth.accessControl.search')}
          value={search}
          onSearchChange={setSearch}
        />
      </div>

      <Tabs
        items={tabItems.filter((tab) => readableTabs.some((key) => key === tab.key))}
        activeKey={activeTab}
        onChange={handleTabChange}
      />

      {/* Role Editor Modal */}
      {editor?.kind === 'role' ? (
        <Modal
          open={editor?.kind === 'role'}
          width={720}
          destroyOnHidden
          title={
            editor?.kind === 'role' && editor.item
              ? t('auth.roles.editTitle')
              : t('auth.roles.createTitle')
          }
          footer={null}
          onCancel={closeEditor}
        >
          <Form
            form={roleForm}
            layout="vertical"
            onFinish={(values) =>
              saveMutation.mutate(
                editRoleGrants
                  ? { ...values, permissionIds: values.permissionIds ?? [] }
                  : { code: values.code, name: values.name, description: values.description },
              )
            }
          >
            <Divider plain style={{ fontSize: 12, margin: '0 0 16px' }}>
              {t('auth.accessControl.roleIdentity')}
            </Divider>
            <Form.Item label={t('auth.roles.code')} name="code" rules={[{ required: true }]}>
              <Input disabled={Boolean(editor?.item)} />
            </Form.Item>
            <Form.Item label={t('auth.roles.name')} name="name" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item label={t('auth.roles.descriptionLabel')} name="description">
              <Input.TextArea rows={2} />
            </Form.Item>

            {editRoleGrants && (
              <>
                {' '}
                <Divider plain style={{ fontSize: 12, margin: '16px 0' }}>
                  {t('auth.accessControl.grantedPermissions')}
                </Divider>
                <Form.Item label={t('auth.roles.permissions')}>
                  <SearchInput
                    placeholder={t('auth.accessControl.searchPermissions')}
                    value={rolePermissionSearch}
                    onSearchChange={setRolePermissionSearch}
                  />
                </Form.Item>
                <Form.Item name="permissionIds">
                  <Checkbox.Group className={styles.roleFormPermissions}>
                    {roleFormPermissions.map((permission) => (
                      <Checkbox
                        key={permission.id}
                        value={permission.id}
                        disabled={delegableIds !== null && !delegableIds.has(permission.id)}
                      >
                        <span className={styles.permissionName}>
                          {permission.name ?? permission.code}
                        </span>
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 11, fontFamily: 'monospace' }}
                        >
                          {permission.code}
                        </Typography.Text>
                      </Checkbox>
                    ))}
                  </Checkbox.Group>
                </Form.Item>
              </>
            )}

            <Form.Item shouldUpdate noStyle>
              {() => (
                <FormActions
                  cancelLabel={t('auth.accessEditor.cancel')}
                  dirty={roleForm.isFieldsTouched()}
                  onCancel={closeEditor}
                  saving={saveMutation.isPending}
                  submitLabel={t('auth.accessEditor.save')}
                />
              )}
            </Form.Item>
          </Form>
        </Modal>
      ) : null}

      {/* Permission Editor Modal */}
      {editor?.kind === 'permission' ? (
        <Modal
          open={editor?.kind === 'permission'}
          destroyOnHidden
          width={520}
          title={
            editor?.kind === 'permission' && editor.item
              ? t('auth.permissions.editTitle')
              : t('auth.permissions.createTitle')
          }
          footer={null}
          onCancel={closeEditor}
        >
          <Form
            form={permissionForm}
            layout="vertical"
            onFinish={(values) => saveMutation.mutate(values)}
          >
            <Divider plain style={{ fontSize: 12, margin: '0 0 16px' }}>
              {t('auth.accessControl.permissionDetails')}
            </Divider>
            <Form.Item label={t('auth.permissions.code')} name="code" rules={[{ required: true }]}>
              <Input disabled={Boolean(editor?.item)} />
            </Form.Item>
            <Form.Item label={t('auth.permissions.name')} name="name">
              <Input />
            </Form.Item>
            <Form.Item label={t('auth.permissions.descriptionLabel')} name="description">
              <Input.TextArea rows={2} />
            </Form.Item>

            <Form.Item shouldUpdate noStyle>
              {() => (
                <FormActions
                  cancelLabel={t('auth.accessEditor.cancel')}
                  dirty={permissionForm.isFieldsTouched()}
                  onCancel={closeEditor}
                  saving={saveMutation.isPending}
                  submitLabel={t('auth.accessEditor.save')}
                />
              )}
            </Form.Item>
          </Form>
        </Modal>
      ) : null}

      {/* Scope Editor Modal */}
      {editor?.kind === 'scope' ? (
        <Modal
          open={editor?.kind === 'scope'}
          destroyOnHidden
          width={520}
          title={
            editor?.kind === 'scope' && editor.item
              ? t('auth.scopes.editTitle')
              : t('auth.scopes.createTitle')
          }
          footer={null}
          onCancel={closeEditor}
        >
          <Form
            form={scopeForm}
            layout="vertical"
            onFinish={(values) => saveMutation.mutate(values)}
          >
            <Divider plain style={{ fontSize: 12, margin: '0 0 16px' }}>
              {t('auth.accessControl.scopeTargetDetails')}
            </Divider>
            <Form.Item label={t('auth.scopes.name')} name="name" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item label={t('auth.scopes.type')} name="scopeType" rules={[{ required: true }]}>
              <Select
                disabled={editor?.kind === 'scope' && Boolean(editor.item)}
                options={scopeTypes.map((scopeType) => ({
                  label: t(`auth.scopes.types.${scopeType}`),
                  value: scopeType,
                }))}
              />
            </Form.Item>
            <Form.Item label={t('auth.scopes.scopeId')} name="scopeId" rules={[{ required: true }]}>
              <Input disabled={editor?.kind === 'scope' && Boolean(editor.item)} />
            </Form.Item>

            <Form.Item shouldUpdate noStyle>
              {() => (
                <FormActions
                  cancelLabel={t('auth.accessEditor.cancel')}
                  dirty={scopeForm.isFieldsTouched()}
                  onCancel={closeEditor}
                  saving={saveMutation.isPending}
                  submitLabel={t('auth.accessEditor.save')}
                />
              )}
            </Form.Item>
          </Form>
        </Modal>
      ) : null}

      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'scope'
            ? t('auth.scopes.deactivateTitle')
            : deleteTarget?.kind === 'permission'
              ? t('auth.permissions.deleteTitle')
              : t('auth.roles.deleteTitle')
        }
        description={
          deleteTarget?.kind === 'scope'
            ? t('auth.scopes.deactivateDescription')
            : deleteTarget?.kind === 'permission'
              ? t('auth.permissions.deleteDescription')
              : t('auth.roles.deleteDescription')
        }
        confirmLabel={
          deleteTarget?.kind === 'scope'
            ? t('auth.scopes.deactivate')
            : t('auth.accessEditor.delete')
        }
        cancelLabel={t('auth.accessEditor.cancel')}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        onCancel={() => setDeleteTarget(undefined)}
      />
    </section>
  )
}

export default AccessControlPage
