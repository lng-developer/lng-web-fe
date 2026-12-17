import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Form, Modal, Space, Switch, Tag, TimePicker, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/shared/api'
import { dateRangeToCalendarDays } from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, type DateRangeValue } from '@/shared/ui/DateRangePicker'
import { useFeedbackToast } from '@/shared/ui/useFeedbackToast'

import {
  canReplacePendingDeviceSync,
  getDeviceControl,
  requestDeviceSync,
  updateDeviceSchedule,
} from '../../api/deviceAttendanceApi'
import { ATTENDANCE_TIME_ZONE, getAttendanceDateTime } from './attendanceShift'

type ScheduleValues = { enabled: boolean; time: Dayjs }
const DATE_FORMAT = 'DD/MM/YYYY'

export function DeviceAttendanceControl({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const toast = useFeedbackToast()
  const [form] = Form.useForm<ScheduleValues>()
  const [dates, setDates] = useState<DateRangeValue>({})
  const query = useQuery({
    queryKey: ['hr-time', 'device-control'],
    queryFn: ({ signal }) => getDeviceControl(signal),
    enabled: open,
    refetchInterval: open ? 15000 : false,
  })
  const refresh = () => client.invalidateQueries({ queryKey: ['hr-time', 'device-control'] })
  const schedule = useMutation({
    mutationFn: updateDeviceSchedule,
    onSuccess: () => {
      toast('success', t('hrOperations.deviceAttendance.saved'))
      void refresh()
    },
  })
  const run = useMutation({
    mutationFn: requestDeviceSync,
    meta: { skipGlobalToast: true },
    onSuccess: () => {
      toast('success', t('hrOperations.deviceAttendance.requested'))
    },
    onSettled: refresh,
  })
  const current = query.data
  const job = current?.job
  const { dateFrom, dateTo } = dateRangeToCalendarDays(dates, ATTENDANCE_TIME_ZONE)
  const selectedRange = dateFrom && dateTo ? { fromDate: dateFrom, toDate: dateTo } : null
  const canReplace = job && selectedRange && canReplacePendingDeviceSync(job, selectedRange)
  const selectedDatesQueued =
    job &&
    selectedRange &&
    !canReplace &&
    job.fromDate <= selectedRange.fromDate &&
    job.toDate >= selectedRange.toDate
  const syncBlocked =
    selectedDatesQueued || (job && !canReplace && (job.status === 'RUNNING' || !job.retryAt))
  const syncConflict =
    run.error instanceof ApiError && run.error.status === 409 && run.error.code === 'CONFLICT_ERROR'
  const lastCompleted = useRef<string | null>(null)

  useEffect(() => {
    const result = current?.lastResult
    if (result?.status === 'SUCCESS' && result.finishedAt !== lastCompleted.current) {
      lastCompleted.current = result.finishedAt
      void client.invalidateQueries({ queryKey: ['hr-time', 'attendance'] })
    }
  }, [client, current?.lastResult])

  useEffect(() => {
    if (open && current && !form.isFieldsTouched()) {
      form.setFieldsValue({
        enabled: current.enabled,
        time: dayjs(`2000-01-01T${current.time}:00`),
      })
    }
  }, [current, form, open])

  const error = query.error || schedule.error || (!syncConflict && run.error)
  const today = getAttendanceDateTime().format('YYYY-MM-DD')
  return (
    <Modal
      title={t('hrOperations.deviceAttendance.title')}
      open={open}
      onCancel={onClose}
      afterClose={() => {
        form.resetFields()
        setDates({})
      }}
      footer={null}
      destroyOnHidden
    >
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message={t('hrOperations.deviceAttendance.failed')}
            description={error instanceof Error ? error.message : undefined}
          />
        )}
        <Space wrap>
          <Typography.Text>{t('hrOperations.deviceAttendance.worker')}:</Typography.Text>
          <Tag color={current?.online ? 'success' : 'default'}>
            {t(
              !current
                ? 'hrOperations.deviceAttendance.loading'
                : current.online
                  ? 'hrOperations.deviceAttendance.online'
                  : 'hrOperations.deviceAttendance.offline',
            )}
          </Tag>
          {current?.lastSeenAt && (
            <Typography.Text type="secondary">
              {t('hrOperations.deviceAttendance.lastSeen')}:{' '}
              {dayjs(current.lastSeenAt).format('DD/MM/YYYY HH:mm')}
            </Typography.Text>
          )}
        </Space>
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) =>
            schedule.mutate({ enabled: values.enabled, time: values.time.format('HH:mm') })
          }
        >
          <Form.Item
            name="enabled"
            label={t('hrOperations.deviceAttendance.automatic')}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Form.Item
            name="time"
            label={t('hrOperations.deviceAttendance.time')}
            rules={[{ required: true }]}
          >
            <TimePicker format="HH:mm" minuteStep={1} allowClear={false} />
          </Form.Item>
          <Button htmlType="submit" loading={schedule.isPending} disabled={!current}>
            {t('hrOperations.deviceAttendance.save')}
          </Button>
        </Form>
        <Typography.Text strong>{t('hrOperations.deviceAttendance.manual')}</Typography.Text>
        <Typography.Text type="secondary">
          {t('hrOperations.deviceAttendance.historyHint')}
        </Typography.Text>
        <Space wrap>
          <DateRangePicker
            value={dates}
            onChange={(value) => {
              setDates(value)
              if (syncConflict) run.reset()
            }}
            timeZone={ATTENDANCE_TIME_ZONE}
            selectOnChange
            disabledDate={(date) => date.isAfter(today, 'day')}
          />
          <Button
            type="primary"
            loading={run.isPending}
            disabled={!current || !selectedRange || Boolean(syncBlocked)}
            onClick={() => {
              if (selectedRange) run.mutate(selectedRange)
            }}
          >
            {t('hrOperations.deviceAttendance.run')}
          </Button>
        </Space>
        {(syncBlocked || syncConflict) && job && (
          <Typography.Text type="secondary">
            {selectedDatesQueued && <>{t('hrOperations.deviceAttendance.covered')} </>}
            {t(
              job.status === 'RUNNING'
                ? 'hrOperations.deviceAttendance.running'
                : job.retryAt
                  ? 'hrOperations.deviceAttendance.retrying'
                  : 'hrOperations.deviceAttendance.waiting',
            )}{' '}
            ·{' '}
            {t('hrOperations.deviceAttendance.queued', {
              from: dayjs(job.fromDate).format(DATE_FORMAT),
              to: dayjs(job.toDate).format(DATE_FORMAT),
            })}
          </Typography.Text>
        )}
        {syncConflict && !job && (
          <Typography.Text type="secondary">
            {t('hrOperations.deviceAttendance.queueChanged')}
          </Typography.Text>
        )}
        {!job && !run.isPending && current?.lastResult?.status === 'SUCCESS' && (
          <Alert
            showIcon
            type="success"
            message={t('hrOperations.deviceAttendance.success', {
              count: current.lastResult.count,
            })}
            description={`${dayjs(current.lastResult.fromDate).format(DATE_FORMAT)} – ${dayjs(current.lastResult.toDate).format(DATE_FORMAT)} · ${dayjs(current.lastResult.finishedAt).format('DD/MM/YYYY HH:mm')}`}
          />
        )}
      </Space>
    </Modal>
  )
}
