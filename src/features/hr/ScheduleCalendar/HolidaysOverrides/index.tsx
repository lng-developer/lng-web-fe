import { useActionAccess } from '@/shared/auth/permissions'
import { useTranslation } from 'react-i18next'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Col, Popconfirm, Row, Tag } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_TABLE_PAGINATION } from '@/shared/constants/enum'
import { SectionCard } from '@/shared/ui'

import type { CalendarOverride, Holiday } from '../../api/hrOperationsApi'
import styles from './HolidaysOverrides.module.scss'
import type { HolidaysOverridesModel } from './useHolidaysOverrides'

type HolidaysOverridesProps = {
  model: HolidaysOverridesModel
}

export function HolidaysOverrides({ model }: HolidaysOverridesProps) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const canEditHoliday = can('HR_HOLIDAYS:UPDATE', model.canCalendarWrite)
  const canDeleteHoliday = can('HR_HOLIDAYS:DELETE', model.canCalendarWrite)
  const canEditOverride = can('HR_CALENDAR_OVERRIDES:UPDATE', model.canScheduleWrite)

  return (
    <Row gutter={[16, 16]} className={styles.row}>
      <Col xs={24} lg={12}>
        <SectionCard
          title={t('hrOperations.schedule.holidays')}
          className={styles.tableCard}
          extra={
            can('HR_HOLIDAYS:CREATE', model.canCalendarWrite) && (
              <Button type="primary" icon={<PlusOutlined />} onClick={model.addHoliday}>
                {t('hrOperations.schedule.addHoliday')}
              </Button>
            )
          }
        >
          <CoreDataTable
            size="small"
            pagination={DEFAULT_TABLE_PAGINATION}
            rowKey="id"
            loading={model.holidays.isLoading}
            dataSource={model.holidays.data?.items}
            fitContainer
            columns={[
              {
                title: t('hrOperations.common.date'),
                dataIndex: 'dateKey',
                width: 130,
                align: 'center',
                render: (value: string) => (
                  <Tag color="gold">{dayjs(value).format('DD/MM/YYYY')}</Tag>
                ),
              },
              { title: t('hrOperations.common.name'), dataIndex: 'name', align: 'left' },
              {
                title: t('hrOperations.common.type'),
                dataIndex: 'holidayType',
                width: 140,
                align: 'center',
                render: (value: string) => model.holidayTypeLabel(value),
              },
              ...(canEditHoliday || canDeleteHoliday
                ? [
                    {
                      title: '',
                      width: 96,
                      align: 'center' as const,
                      render: (_: unknown, item: Holiday) => (
                        <>
                          {canEditHoliday && (
                            <Button
                              aria-label={t('hrOperations.common.edit')}
                              type="text"
                              icon={<EditOutlined />}
                              onClick={() => model.editHoliday(item)}
                            />
                          )}
                          {canDeleteHoliday && (
                            <Popconfirm
                              title={t('hrOperations.schedule.confirmDeleteHoliday', {
                                name: item.name,
                              })}
                              okText={t('hrOperations.common.delete')}
                              okButtonProps={{ danger: true }}
                              onConfirm={() => model.removeHoliday(item.id)}
                            >
                              <Button
                                aria-label={t('hrOperations.common.delete')}
                                danger
                                type="text"
                                icon={<DeleteOutlined />}
                                loading={model.removingHoliday === item.id}
                              />
                            </Popconfirm>
                          )}
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </SectionCard>
      </Col>

      <Col xs={24} lg={12}>
        <SectionCard
          title={t('hrOperations.schedule.overrides')}
          className={styles.tableCard}
          extra={
            can('HR_CALENDAR_OVERRIDES:CREATE', model.canScheduleWrite) && (
              <Button type="primary" icon={<PlusOutlined />} onClick={model.addOverride}>
                {t('hrOperations.schedule.addOverride')}
              </Button>
            )
          }
        >
          <CoreDataTable
            size="small"
            pagination={DEFAULT_TABLE_PAGINATION}
            rowKey="id"
            loading={model.overrides.isLoading}
            dataSource={model.overrides.data?.items}
            fitContainer
            columns={[
              {
                title: t('hrOperations.common.date'),
                dataIndex: 'dateKey',
                width: 130,
                align: 'center',
                render: (value: string) => (
                  <Tag color="orange">{dayjs(value).format('DD/MM/YYYY')}</Tag>
                ),
              },
              { title: t('hrOperations.common.name'), dataIndex: 'name', align: 'left' },
              {
                title: t('hrOperations.common.type'),
                dataIndex: 'kind',
                width: 130,
                align: 'center',
                render: (value: string) => model.overrideKindLabel(value),
              },
              {
                title: t('hrOperations.common.scope'),
                dataIndex: 'scopeType',
                width: 130,
                align: 'center',
                render: (value: string) => model.scopeTypeLabel(value),
              },
              ...(canEditOverride
                ? [
                    {
                      title: '',
                      width: 48,
                      align: 'center' as const,
                      render: (_: unknown, item: CalendarOverride) => (
                        <Button
                          aria-label={t('hrOperations.common.edit')}
                          type="text"
                          icon={<EditOutlined />}
                          onClick={() => model.editOverride(item)}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </SectionCard>
      </Col>
    </Row>
  )
}
