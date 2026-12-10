import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Button,
  DatePicker,
  Form,
  Modal,
  Space,
  Switch,
  Tag,
  TimePicker,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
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
  const client = useQueryClient()
  const toast = useFeedbackToast()
  const [form] = Form.useForm<ScheduleValues>()
  const [dates, setDates] = useState<[Dayjs | null, Dayjs | null] | null>(null)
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
        setDates(null)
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
          <DatePicker.RangePicker
            value={dates}
            onChange={(value) => setDates(value as [Dayjs | null, Dayjs | null] | null)}
            disabledDate={(date) => date.isAfter(dayjs().endOf('day'))}
          />
          <Button
            type="primary"
            loading={run.isPending}
            disabled={!dates?.[0] || !dates?.[1] || Boolean(current?.job)}
            onClick={() => {
              if (dates?.[0] && dates[1])
                run.mutate({
                  fromDate: dates[0].format('YYYY-MM-DD'),
                  toDate: dates[1].format('YYYY-MM-DD'),
                })
            }}
          >
            {t('hrOperations.deviceAttendance.run')}
          </Button>
        </Space>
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
              current.job.status === 'PENDING' ? (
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
