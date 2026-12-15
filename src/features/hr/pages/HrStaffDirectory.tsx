import { memo, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DeleteOutlined, EditOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, type TableColumnsType, Tooltip } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { EmployeeProfile } from '@/features/hr/api/hrApi'
import { useStaffAvatar } from '@/features/hr/staff-directory/api/useStaffAvatar'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { EmployeeIdentity, StatusTag, TableRowActions } from '@/shared/ui'

import styles from './HrWorkspacePage.module.scss'

interface HrStaffDirectoryProps {
  readonly canWrite: boolean
  readonly error?: ReactNode
  readonly loading: boolean
  readonly profiles: EmployeeProfile[]
  readonly onDelete: (profile: EmployeeProfile) => void
  readonly onOpen: (profile: EmployeeProfile) => void
  readonly onPrefetch: (profile: EmployeeProfile) => void
  readonly onRestore: (profileId: string) => void
  readonly restoringId?: string
}

export const HrStaffDirectory = memo(function HrStaffDirectory({
  canWrite,
  error,
  loading,
  profiles,
  onDelete,
  onOpen,
  onPrefetch,
  onRestore,
  restoringId,
}: HrStaffDirectoryProps) {
  const { t } = useTranslation()
  const [pagination, setPagination] = useState({ current: 1, pageSize: DEFAULT_PAGE_SIZE })
  const { pageSize } = pagination
  const current = Math.min(pagination.current, Math.max(1, Math.ceil(profiles.length / pageSize)))
  const start = (current - 1) * pageSize

  const columns: TableColumnsType<EmployeeProfile> = [
    {
      key: 'employee',
      title: t('hrOperations.common.employee'),
      align: 'left',
      render: (_, profile) =>
        profile.isDeleted ? (
          <StaffIdentity profile={profile} />
        ) : (
          <button
            className={styles.profileButton}
            type="button"
            aria-label={t('hr.openProfile', { name: profile.fullName ?? profile.employeeCode })}
            onClick={() => onOpen(profile)}
          >
            <StaffIdentity profile={profile} />
          </button>
        ),
    },
    {
      key: 'jobTitle',
      title: t('hr.jobTitle'),
      align: 'left',
      width: 148,
      ellipsis: true,
      render: (_, profile) => profile.jobTitle ?? t('hr.noJobTitle'),
    },
    {
      key: 'department',
      title: t('hr.department'),
      align: 'left',
      width: 125,
      ellipsis: true,
      render: (_, profile) => profile.department?.name ?? t('hr.unassigned'),
    },
    {
      key: 'team',
      title: t('hr.team'),
      align: 'left',
      width: 112,
      ellipsis: true,
      render: (_, profile) => profile.team?.name ?? t('hr.unassigned'),
    },
    {
      key: 'status',
      title: t('hr.status'),
      align: 'left',
      width: 133,
      render: (_, profile) =>
        profile.isDeleted ? (
          <StatusTag status="draft">{t('hr.archived')}</StatusTag>
        ) : (
          <StatusTag status={profile.status === 'ACTIVE' ? 'operational' : 'pending'}>
            {t(`hr.statuses.${profile.status}`, { defaultValue: profile.status ?? '' })}
          </StatusTag>
        ),
    },
    {
      key: 'onboarding',
      title: t('hr.profileStatus'),
      align: 'left',
      width: 158,
      render: (_, profile) => (
        <StatusTag status={profile.onboardingStatus === 'READY' ? 'ready' : 'pending'}>
          {t(`hr.onboardingStatuses.${profile.onboardingStatus}`, {
            defaultValue: profile.onboardingStatus,
          })}
        </StatusTag>
      ),
    },
  ]

  if (canWrite) {
    columns.push({
      key: 'actions',
      title: t('common.actions'),
      width: 96,
      render: (_, profile) => {
        const name = profile.fullName ?? profile.employeeCode ?? ''
        return (
          <TableRowActions>
            {profile.isDeleted ? (
              <Tooltip title={t('hr.restore')}>
                <Button
                  size="small"
                  type="text"
                  aria-label={`${t('hr.restore')} ${name}`}
                  icon={<ReloadOutlined />}
                  loading={restoringId === profile.id}
                  onClick={() => onRestore(profile.id)}
                />
              </Tooltip>
            ) : (
              <>
                <Tooltip title={t('hr.edit')}>
                  <Button
                    size="small"
                    type="text"
                    aria-label={`${t('hr.edit')} ${name}`}
                    icon={<EditOutlined />}
                    onFocus={() => onPrefetch(profile)}
                    onMouseEnter={() => onPrefetch(profile)}
                    onClick={() => onOpen(profile)}
                  />
                </Tooltip>
                <Tooltip title={t('hr.delete')}>
                  <Button
                    size="small"
                    type="text"
                    danger
                    aria-label={`${t('hr.delete')} ${name}`}
                    icon={<DeleteOutlined />}
                    onClick={() => onDelete(profile)}
                  />
                </Tooltip>
              </>
            )}
          </TableRowActions>
        )
      },
    })
  }

  return (
    <CoreDataTable<EmployeeProfile>
      columns={columns}
      dataSource={profiles.slice(start, start + pageSize)}
      emptyText={t('hr.noStaff')}
      error={error}
      loading={loading}
      pagination={
        error
          ? false
          : {
              current,
              pageSize,
              total: profiles.length,
              onChange: (current, pageSize) => setPagination({ current, pageSize }),
            }
      }
      rowKey="id"
      scroll={{ x: canWrite ? 950 : 854 }}
      size="small"
    />
  )
})

function StaffIdentity({ profile }: { profile: EmployeeProfile }) {
  const avatarUrl = useStaffAvatar(profile)

  return (
    <EmployeeIdentity
      mode="stacked"
      name={profile.fullName}
      employeeCode={profile.employeeCode}
      avatarUrl={avatarUrl}
    />
  )
}
