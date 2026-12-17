import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import {
  CalendarOutlined,
  FieldTimeOutlined,
  IdcardOutlined,
  PlusOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Select, Switch } from 'antd'
import dayjs from 'dayjs'

import { usePermissions } from '@/shared/auth/useAuthStore'
import {
  CompactStatBar,
  ConfirmDangerModal,
  FeedbackAlert,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  useFeedbackToast,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import { type EmployeeProfile, loadEmployeeProfile } from '../api/hrApi'
import { hrKeys } from '../api/hrKeys'
import { useDeleteEmployeeProfileMutation, useRestoreEmployeeProfileMutation } from '../hooks'
import { useStaffDirectoryQuery } from '../staff-directory/api/useStaffDirectoryQuery'
import { HrStaffDirectory } from './HrStaffDirectory'
import styles from './HrWorkspacePage.module.scss'

const loadStaffEditorModal = () => import('./StaffEditorModal')
const StaffEditorModal = lazy(() =>
  loadStaffEditorModal().then(({ StaffEditorModal }) => ({ default: StaffEditorModal })),
)

const statuses = ['ACTIVE', 'PROBATION', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED']
const profileStatuses = ['READY', 'PROFILE_INCOMPLETE'] as const
const contractTypes = new Set(['CONTRACT', 'INTERNSHIP'])
const unassigned = 'unassigned'
const archived = 'archived'

interface DirectoryFilters {
  search: string
  department?: string
  team?: string
  status?: string
  profileStatus?: EmployeeProfile['onboardingStatus']
  includeDeleted: boolean
}

const defaultFilters: DirectoryFilters = { search: '', includeDeleted: false }

export function HrWorkspacePage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState(defaultFilters)
  const [editor, setEditor] = useState<EmployeeProfile | 'create'>()
  const [deleteTarget, setDeleteTarget] = useState<EmployeeProfile>()

  const permissions = usePermissions()
  const canWrite = permissions.includes('HR_EMPLOYEES:WRITE')
  const canReadCompensation = useMemo(
    () =>
      permissions.some((permission) =>
        ['HR_COMPENSATION:READ', 'HR_COMPENSATION:WRITE'].includes(permission),
      ),
    [permissions],
  )

  const { search, department, team, status, profileStatus } = filters
  const term = search.trim().toLowerCase()
  const includeDeleted = canWrite && filters.includeDeleted
  const incompleteOnly = profileStatus === 'PROFILE_INCOMPLETE'
  const hasFilters = Boolean(
    search || department || team || status || profileStatus || includeDeleted,
  )
  const profiles = useStaffDirectoryQuery(includeDeleted)

  function updateFilters(changes: Partial<DirectoryFilters>) {
    setFilters((current) => ({ ...current, ...changes }))
  }

  const refreshProfiles = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: hrKeys.profilesRoot })
  }, [queryClient])

  const deleteMutation = useDeleteEmployeeProfileMutation({
    onSuccess: () => {
      setDeleteTarget(undefined)
      showFeedbackToast('success', t('actionFeedback.deleted'))
      refreshProfiles()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const restoreMutation = useRestoreEmployeeProfileMutation({
    onSuccess: () => {
      showFeedbackToast('success', t('actionFeedback.restored'))
      refreshProfiles()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  useEffect(() => {
    if (!canWrite || searchParams.get('openCreate') !== '1' || editor === 'create') return
    const timer = window.setTimeout(() => {
      setEditor('create')
      const next = new URLSearchParams(searchParams)
      next.delete('openCreate')
      setSearchParams(next, { replace: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [canWrite, editor, searchParams, setSearchParams])

  const organizationOptions = useMemo(() => {
    const departmentNames = new Map<string, string>()
    const teamNames = new Map<string, string>()
    for (const profile of profiles.data?.items ?? []) {
      const departmentValue = profile.department?.id ?? unassigned
      departmentNames.set(departmentValue, profile.department?.name ?? t('hr.unassigned'))
      if (!department || departmentValue === department) {
        teamNames.set(profile.team?.id ?? unassigned, profile.team?.name ?? t('hr.unassigned'))
      }
    }
    const toOptions = (names: Map<string, string>) =>
      Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
        a.label.localeCompare(b.label),
      )

    return { departments: toOptions(departmentNames), teams: toOptions(teamNames) }
  }, [department, profiles.data, t])

  const visibleProfiles = useMemo(
    () =>
      (profiles.data?.items ?? []).filter((profile) => {
        const identity =
          `${profile.fullName ?? ''} ${profile.employeeCode ?? ''} ${profile.jobTitle ?? ''}`.toLowerCase()
        return (
          (!term || identity.includes(term)) &&
          (!department || (profile.department?.id ?? unassigned) === department) &&
          (!team || (profile.team?.id ?? unassigned) === team) &&
          (!status || (profile.isDeleted ? archived : profile.status) === status) &&
          (!profileStatus || profile.onboardingStatus === profileStatus)
        )
      }),
    [department, profileStatus, profiles.data, status, team, term],
  )

  const openEditor = useCallback((profile: EmployeeProfile) => setEditor(profile), [])
  const deleteProfile = useCallback((profile: EmployeeProfile) => setDeleteTarget(profile), [])
  const restoreProfile = useCallback(
    (profileId: string) => restoreMutation.mutate(profileId),
    [restoreMutation],
  )

  const prefetchProfile = useCallback(
    (profile: EmployeeProfile) => {
      if (profile.isDeleted) return
      void loadStaffEditorModal()
      void queryClient.prefetchQuery({
        queryKey: hrKeys.profile(profile.id, canReadCompensation),
        queryFn: () => loadEmployeeProfile(profile.id, canReadCompensation),
      })
    },
    [canReadCompensation, queryClient],
  )

  const activeCount = useMemo(
    () =>
      (profiles.data?.items ?? []).filter(
        (profile) => profile.status === 'ACTIVE' && !profile.isDeleted,
      ).length,
    [profiles.data],
  )

  const incompleteCount = useMemo(
    () =>
      (profiles.data?.items ?? []).filter(
        (profile) => profile.onboardingStatus === 'PROFILE_INCOMPLETE' && !profile.isDeleted,
      ).length,
    [profiles.data],
  )

  const profileStats = useMemo(() => {
    const today = dayjs()
    const activeProfiles = (profiles.data?.items ?? []).filter((profile) => !profile.isDeleted)
    return {
      fullTime: activeProfiles.filter((profile) => profile.employmentType === 'FULL_TIME').length,
      partTime: activeProfiles.filter((profile) => profile.employmentType === 'PART_TIME').length,
      contract: activeProfiles.filter((profile) => contractTypes.has(profile.employmentType ?? ''))
        .length,
      probation: activeProfiles.filter((profile) => profile.status === 'PROBATION').length,
      newThisMonth: activeProfiles.filter(
        (profile) => profile.startDate && dayjs(profile.startDate).isSame(today, 'month'),
      ).length,
      endingSoon: activeProfiles.filter((profile) => {
        if (!profile.endDate) return false
        const endDate = dayjs(profile.endDate)
        return endDate.isAfter(today.startOf('day')) && endDate.diff(today, 'day') <= 30
      }).length,
    }
  }, [profiles.data])

  const handleOpenCreate = useCallback(() => {
    setEditor('create')
  }, [])

  const handleCloseEditor = useCallback(() => {
    setEditor(undefined)
  }, [])

  const handleEditorSaved = useCallback(() => {
    setEditor(undefined)
    refreshProfiles()
  }, [refreshProfiles])

  const handleCloseDeleteModal = useCallback(() => {
    setDeleteTarget(undefined)
  }, [])

  const handleConfirmDelete = useCallback(() => {
    if (!deleteTarget) return
    deleteMutation.mutate(deleteTarget.id)
  }, [deleteMutation, deleteTarget])

  const loadError = profiles.error && (
    <FeedbackAlert
      type="error"
      title={t('hr.unavailable')}
      action={
        <Button type="link" onClick={() => void profiles.refetch()}>
          {t('organization.retry')}
        </Button>
      }
    />
  )

  return (
    <section className={styles.page}>
      <WorkspaceRefresh queries={[profiles]} />
      <PageHeader
        title={t('hr.title')}
        description={t('hr.description')}
        actions={
          canWrite && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              onFocus={() => void loadStaffEditorModal()}
              onMouseEnter={() => void loadStaffEditorModal()}
            >
              {t('hr.addStaff')}
            </Button>
          )
        }
      />
      <CompactStatBar
        style={{ marginBottom: 16 }}
        items={[
          {
            key: 'total',
            icon: <UserOutlined />,
            variant: 'info',
            label: t('hr.totalStaff'),
            value: `${profiles.data?.total ?? 0} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            loading: profiles.isLoading,
          },
          {
            key: 'active',
            icon: <TeamOutlined />,
            variant: 'success',
            label: t('hr.activeStaff'),
            value: `${activeCount} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            loading: profiles.isLoading,
          },
          {
            key: 'incomplete',
            icon: <IdcardOutlined />,
            variant: incompleteOnly ? 'warning' : 'neutral',
            valueVariant: incompleteOnly ? 'warning' : undefined,
            label: t('hr.incompleteProfiles'),
            value: `${incompleteCount} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            onClick: () =>
              updateFilters({ profileStatus: incompleteOnly ? undefined : 'PROFILE_INCOMPLETE' }),
            loading: profiles.isLoading,
          },
          {
            key: 'probation',
            icon: <FieldTimeOutlined />,
            variant: 'warning',
            label: t('hr.probationStaff'),
            value: `${profileStats.probation} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            loading: profiles.isLoading,
          },
          {
            key: 'new',
            icon: <CalendarOutlined />,
            variant: 'primary',
            label: t('hr.newThisMonth'),
            value: `${profileStats.newThisMonth} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            loading: profiles.isLoading,
          },
          {
            key: 'endingSoon',
            icon: <CalendarOutlined />,
            variant: profileStats.endingSoon > 0 ? 'danger' : 'neutral',
            valueVariant: profileStats.endingSoon > 0 ? 'danger' : undefined,
            label: t('hr.endingSoon'),
            value: `${profileStats.endingSoon} ${t('hrOperations.payroll.peopleUnit', 'người')}`,
            loading: profiles.isLoading,
          },
        ]}
      />
      <SectionCard title={t('hr.employmentMix')}>
        <div className={styles.profileMix}>
          <MetricCard label={t('hr.fullTime')} value={String(profileStats.fullTime)} />
          <MetricCard label={t('hr.partTime')} value={String(profileStats.partTime)} />
          <MetricCard label={t('hr.contractStaff')} value={String(profileStats.contract)} />
        </div>
      </SectionCard>
      <SectionCard className={styles.directory} title={t('hr.directory')}>
        {profiles.data && loadError}
        <FilterBar
          label={t('hr.directory')}
          bordered
          actions={
            <>
              {canWrite && (
                <label className={styles.archivedToggle}>
                  <Switch
                    size="small"
                    aria-label={t('hr.showArchived')}
                    checked={includeDeleted}
                    onChange={(checked) =>
                      updateFilters({
                        includeDeleted: checked,
                        status: !checked && status === archived ? undefined : status,
                      })
                    }
                  />
                  {t('hr.showArchived')}
                </label>
              )}
              <Button disabled={!hasFilters} onClick={() => setFilters(defaultFilters)}>
                {t('hr.clearFilters')}
              </Button>
            </>
          }
        >
          <SearchInput
            aria-label={t('hr.searchLabel')}
            placeholder={t('hr.search')}
            delay={0}
            value={search}
            onSearchChange={(value) => updateFilters({ search: value })}
          />
          <Select
            className={styles.directoryFilter}
            aria-label={t('hr.department')}
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder={t('hr.allDepartments')}
            value={department}
            onChange={(value) => updateFilters({ department: value, team: undefined })}
            options={organizationOptions.departments}
          />
          <Select
            className={styles.directoryFilter}
            aria-label={t('hr.team')}
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder={t('hr.allTeams')}
            value={team}
            onChange={(value) => updateFilters({ team: value })}
            options={organizationOptions.teams}
          />
          <Select
            className={styles.directoryFilter}
            aria-label={t('hr.status')}
            allowClear
            placeholder={t('hr.allStatuses')}
            value={status}
            onChange={(value) => updateFilters({ status: value })}
            options={[
              ...statuses.map((value) => ({ label: t(`hr.statuses.${value}`), value })),
              ...(includeDeleted ? [{ label: t('hr.archived'), value: archived }] : []),
            ]}
          />
          <Select
            className={styles.directoryFilter}
            aria-label={t('hr.profileStatus')}
            allowClear
            placeholder={t('hr.allProfileStatuses')}
            value={profileStatus}
            onChange={(value) => updateFilters({ profileStatus: value })}
            options={profileStatuses.map((value) => ({
              label: t(`hr.onboardingStatuses.${value}`),
              value,
            }))}
          />
        </FilterBar>
        <HrStaffDirectory
          key={JSON.stringify([term, department, team, status, profileStatus, includeDeleted])}
          canWrite={canWrite}
          error={profiles.data ? undefined : loadError}
          loading={profiles.isLoading}
          profiles={visibleProfiles}
          restoringId={restoreMutation.isPending ? restoreMutation.variables : undefined}
          onDelete={deleteProfile}
          onOpen={openEditor}
          onPrefetch={prefetchProfile}
          onRestore={restoreProfile}
        />
      </SectionCard>

      {editor && (
        <Suspense fallback={null}>
          <StaffEditorModal
            editor={editor}
            readOnly={!canWrite}
            onClose={handleCloseEditor}
            onSaved={handleEditorSaved}
          />
        </Suspense>
      )}
      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        title={t('hr.deleteTitle')}
        description={t('hr.deleteDescription', { name: deleteTarget?.fullName })}
        confirmLabel={t('hr.delete')}
        cancelLabel={t('hr.cancel')}
        loading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={handleCloseDeleteModal}
      />
    </section>
  )
}

export default HrWorkspacePage
