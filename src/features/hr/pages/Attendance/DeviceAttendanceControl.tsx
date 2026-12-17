import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Form, Modal, Space, Switch, Tag, TimePicker, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
import { useActionAccess } from '@/shared/auth/permissions'
import { DateRangePicker, type DateRangeValue } from '@/shared/ui/DateRangePicker'
import { useFeedbackToast } from '@/shared/ui/useFeedbackToast'

import {
  cancelDeviceSync,
  getDeviceControl,
  requestDeviceSync,
  updateDeviceSchedule,
} from '../../api/deviceAttendanceApi'

type ScheduleValues = { enabled: boolean; time: Dayjs }

export function DeviceAttendanceControl({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const allowed = (action: string) =>
    can('ATTENDANCE_DEVICES:' + action, true, { scopeType: 'global' })
  const client = useQueryClient()
  const toast = useFeedbackToast()
  const [form] = Form.useForm<ScheduleValues>()
  const [dates, setDates] = useState<DateRangeValue>({})
  const query = useQuery({
    queryKey: ['hr-time', 'device-control'],
    queryFn: ({ signal }) => getDeviceControl(signal),
    enabled: open && allowed('READ_STATUS'),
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
    onSuccess: () => {
      toast('success', t('hrOperations.deviceAttendance.requested'))
      void refresh()
    },
  })
  const cancel = useMutation({
    mutationFn: cancelDeviceSync,
    onSuccess: () => {
      toast('success', t('hrOperations.deviceAttendance.cancelled'))
      void refresh()
    },
  })
  const current = query.data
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

  const error = query.error || schedule.error || run.error || cancel.error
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
          disabled={!allowed('UPDATE_SCHEDULE')}
          onFinish={(values) =>
            allowed('UPDATE_SCHEDULE') &&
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
          {allowed('UPDATE_SCHEDULE') && (
            <Button htmlType="submit" loading={schedule.isPending} disabled={!current}>
              {t('hrOperations.deviceAttendance.save')}
            </Button>
          )}
        </Form>
        {allowed('RUN') && (
          <>
            <Typography.Text strong>{t('hrOperations.deviceAttendance.manual')}</Typography.Text>
            <Typography.Text type="secondary">
              {t('hrOperations.deviceAttendance.historyHint')}
            </Typography.Text>
            <Space wrap>
              <DateRangePicker
                value={dates}
                onChange={setDates}
                disabledDate={(date) => date.isAfter(dayjs().endOf('day'))}
              />
              <Button
                type="primary"
                loading={run.isPending}
                disabled={!dates.dateFrom || !dates.dateTo || Boolean(current?.job)}
                onClick={() => {
                  if (dates.dateFrom && dates.dateTo)
                    run.mutate({
                      fromDate: dayjs(dates.dateFrom).format('YYYY-MM-DD'),
                      toDate: dayjs(dates.dateTo).format('YYYY-MM-DD'),
                    })
                }}
              >
                {t('hrOperations.deviceAttendance.run')}
              </Button>
            </Space>
          </>
        )}
        {current?.job && (
          <Alert
            showIcon
            type="info"
            message={t('hrOperations.deviceAttendance.queued', {
              from: current.job.fromDate,
              to: current.job.toDate,
            })}
            description={
              current.job.status === 'RUNNING'
                ? t('hrOperations.deviceAttendance.running')
                : t('hrOperations.deviceAttendance.waiting')
            }
            action={
              current.job.status === 'PENDING' && allowed('CANCEL') ? (
                <Button
                  size="small"
                  loading={cancel.isPending}
                  onClick={() => cancel.mutate(current.job!.id)}
                >
                  {t('hrOperations.deviceAttendance.cancel')}
                </Button>
              ) : undefined
            }
          />
        )}
        {current?.lastResult?.failures?.map((failure) => (
          <Typography.Text key={`${failure.employeeCode}:${failure.reason}`} type="danger">
            {failure.employeeCode}: {t(`hrOperations.deviceAttendance.failures.${failure.reason}`)}
          </Typography.Text>
        ))}
        {current?.lastResult && (
          <Alert
            showIcon
            type={current.lastResult.status === 'SUCCESS' ? 'success' : 'warning'}
            message={t(
              current.lastResult.status === 'SUCCESS'
                ? 'hrOperations.deviceAttendance.success'
                : 'hrOperations.deviceAttendance.retrying',
              { count: current.lastResult.count },
            )}
            description={`${current.lastResult.fromDate} – ${current.lastResult.toDate} · ${dayjs(current.lastResult.finishedAt).format('DD/MM/YYYY HH:mm')}${current.lastResult.errorCode ? ` · ${t(`hrOperations.deviceAttendance.errors.${current.lastResult.errorCode}`)}` : ''}`}
          />
        )}
      </Space>
    </Modal>
  )
}
