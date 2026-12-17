import { useActionAccess } from '@/shared/auth/permissions'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { DeleteOutlined, EditOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Button, Space, Tag, Tooltip } from 'antd'

import { EmployeeAvatar, StatusTag } from '@/shared/ui'

import { type EmployeeProfile, loadEmployeeAvatar } from '../api/hrApi'
import styles from './HrWorkspacePage.module.scss'

export interface HrDepartmentGroup {
  name: string
  teams: Map<string, { name: string; staff: EmployeeProfile[] }>
}

interface HrStaffDirectoryProps {
  readonly canWrite: boolean
  readonly departmentGroups: Array<[string, HrDepartmentGroup]>
  readonly onDelete: (profile: EmployeeProfile) => void
  readonly onOpen: (profile: EmployeeProfile) => void
  readonly onPrefetch: (profile: EmployeeProfile) => void
  readonly onRestore: (profileId: string) => void
  readonly restoringId?: string
}

export const HrStaffDirectory = memo(function HrStaffDirectory({
  canWrite,
  departmentGroups,
  onDelete,
  onOpen,
  onPrefetch,
  onRestore,
  restoringId,
}: HrStaffDirectoryProps) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const allowed = (profile: EmployeeProfile, code: string, legacy = canWrite) =>
    can(code, legacy, { scopeType: 'global' }) ||
    (profile.teamId && can(code, false, { scopeType: 'team', scopeId: profile.teamId })) ||
    (profile.departmentId &&
      can(code, false, { scopeType: 'department', scopeId: profile.departmentId }))

  return (
    <div className={styles.tree} role="tree">
      {departmentGroups.map(([departmentId, department]) => (
        <section
          className={styles.department}
          role="treeitem"
          aria-expanded
          aria-selected={false}
          key={departmentId}
        >
          <header>
            <strong>{department.name}</strong>
            <Tag>
              {[...department.teams.values()].reduce((total, team) => total + team.staff.length, 0)}
            </Tag>
          </header>
          {[...department.teams.entries()].map(([teamId, team]) => (
            <div className={styles.team} role="group" key={teamId}>
              <div className={styles.teamTitle}>
                <TeamOutlined />
                <strong>{team.name}</strong>
                <span>{team.staff.length}</span>
              </div>
              {team.staff.map((profile) => (
                <div
                  className={`${styles.staffRow} ${profile.isDeleted ? styles.staffDeleted : ''}`}
                  key={profile.id}
                >
                  <button
                    className={styles.staff}
                    type="button"
                    aria-label={t('hr.openProfile', {
                      name: profile.fullName ?? profile.employeeCode,
                    })}
                    disabled={!allowed(profile, 'HR_EMPLOYEES:READ', true)}
                    onClick={() => !profile.isDeleted && onOpen(profile)}
                  >
                    <StaffAvatar
                      profile={profile}
                      enabled={Boolean(allowed(profile, 'HR_EMPLOYEES:READ_AVATAR', true))}
                    />
                    <span className={styles.identity}>
                      <strong>{profile.fullName ?? profile.employeeCode}</strong>
                      <small>
                        {profile.employeeCode} · {profile.jobTitle ?? t('hr.noJobTitle')}
                      </small>
                    </span>
                    <Space size={4} style={{ marginLeft: 8 }}>
                      <StatusTag
                        status={
                          profile.status === 'ACTIVE'
                            ? 'operational'
                            : profile.status === 'PROBATION'
                              ? 'warning'
                              : 'pending'
                        }
                      >
                        {t(`hr.statuses.${profile.status}`, { defaultValue: profile.status ?? '' })}
                      </StatusTag>
                      <StatusTag
                        status={profile.onboardingStatus === 'READY' ? 'ready' : 'pending'}
                      >
                        {t(`hr.onboardingStatuses.${profile.onboardingStatus}`, {
                          defaultValue: profile.onboardingStatus,
                        })}
                      </StatusTag>
                    </Space>
                  </button>
                  <Space size={2} className={styles.staffActions}>
                    {profile.isDeleted ? (
                      profile.capabilities?.restore !== false &&
                      allowed(profile, 'HR_EMPLOYEES:RESTORE') && (
                        <Tooltip title={t('hr.restore')}>
                          <Button
                            type="text"
                            aria-label={`${t('hr.restore')} ${profile.fullName}`}
                            icon={<ReloadOutlined />}
                            loading={restoringId === profile.id}
                            onClick={() => onRestore(profile.id)}
                          />
                        </Tooltip>
                      )
                    ) : (
                      <>
                        {profile.capabilities?.edit !== false &&
                          allowed(profile, 'HR_EMPLOYEES:UPDATE') &&
                          allowed(profile, 'HR_EMPLOYEES:READ', true) && (
                            <Tooltip title={t('hr.edit')}>
                              <Button
                                type="text"
                                aria-label={`${t('hr.edit')} ${profile.fullName}`}
                                icon={<EditOutlined />}
                                onFocus={() => onPrefetch(profile)}
                                onMouseEnter={() => onPrefetch(profile)}
                                onClick={() => onOpen(profile)}
                              />
                            </Tooltip>
                          )}
                        {profile.capabilities?.delete !== false &&
                          allowed(profile, 'HR_EMPLOYEES:DELETE') && (
                            <Tooltip title={t('hr.delete')}>
                              <Button
                                type="text"
                                danger
                                aria-label={`${t('hr.delete')} ${profile.fullName}`}
                                icon={<DeleteOutlined />}
                                onClick={() => onDelete(profile)}
                              />
                            </Tooltip>
                          )}
                      </>
                    )}
                  </Space>
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
})

function StaffAvatar({ profile, enabled }: { profile: EmployeeProfile; enabled: boolean }) {
  const avatar = useQuery({
    queryKey: ['hr', 'employee-profiles', profile.id, 'avatar', profile.avatarAssetId],
    queryFn: () => loadEmployeeAvatar(profile.avatarUrl!),
    enabled: enabled && Boolean(profile.avatarAssetId && profile.avatarUrl),
    staleTime: Infinity,
  })

  return (
    <EmployeeAvatar
      size={38}
      name={profile.fullName || profile.employeeCode}
      avatarUrl={
        enabled
          ? (avatar.data ?? (!profile.avatarAssetId ? profile.avatarUrl : undefined))
          : undefined
      }
    />
  )
}
