import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Col, Form, Input, InputNumber, Modal, Row, Select, Typography } from 'antd'
import dayjs from 'dayjs'

import { DateTimePicker, FeedbackAlert, FormActions, useFeedbackToast } from '@/shared/ui'

import { adjustAttendance, type Attendance } from '../../api/hrTimeApi'

const statusWorkDays = {
  PRESENT: 1,
  HALF_DAY: 0.5,
  PAID_LEAVE: 1,
  UNPAID_LEAVE: 0,
  ABSENT: 0,
  HOLIDAY: 1,
  REST_DAY: 0,
} as const

interface AdjustmentValues {
  checkInTime?: string | null
  checkOutTime?: string | null
  status?: keyof typeof statusWorkDays
  workDayValue?: number | null
  reason: string
}

interface Props {
  readonly records: Attendance[]
  readonly onClose: () => void
  readonly onSaved: (records: Attendance[]) => void
}

function toPunchTime(workDateKey: string, existing: string | null, time: string) {
  const date = existing ? dayjs(existing).format('YYYY-MM-DD') : workDateKey
  return dayjs(`${date}T${time}:00`).toISOString()
}

export function AttendanceRecordAdjustmentModal({ records, onClose, onSaved }: Props) {
  const { t } = useTranslation()
  const [form] = Form.useForm<AdjustmentValues>()
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const [error, setError] = useState<{ title: string; description?: string }>()

  const dates = records.map(({ workDateKey }) => workDateKey).sort()
  const rangeStart = dayjs(dates[0]).format('DD/MM/YYYY')
  const rangeEnd = dayjs(dates.at(-1)).format('DD/MM/YYYY')
  const dateLabel = rangeStart === rangeEnd ? rangeStart : `${rangeStart} – ${rangeEnd}`

  const save = useMutation({
    mutationFn: async (values: AdjustmentValues) => {
      const results = await Promise.allSettled(
        records.map(async (record) =>
          adjustAttendance(record.id, {
            reason: values.reason.trim(),
            ...(values.status ? { status: values.status } : {}),
            ...(values.workDayValue != null ? { workDayValue: values.workDayValue } : {}),
            ...(values.checkInTime
              ? { checkInAt: toPunchTime(record.workDateKey, record.checkInAt, values.checkInTime) }
              : {}),
            ...(values.checkOutTime
              ? {
                  checkOutAt: toPunchTime(
                    record.workDateKey,
                    record.checkOutAt,
                    values.checkOutTime,
                  ),
                }
              : {}),
          }),
        ),
      )
      const saved = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      )
      const failedIndex = results.findIndex((result) => result.status === 'rejected')
      const failure = results[failedIndex]
      const firstFailure =
        failure?.status === 'rejected'
          ? { record: records[failedIndex], reason: failure.reason }
          : undefined
      return { saved, firstFailure }
    },
    onMutate: () => setError(undefined),
    onSuccess: ({ saved, firstFailure }) => {
      if (firstFailure) {
        const { record, reason } = firstFailure
        setError({
          title: t('hrOperations.messages.attendanceRecordsPartial', {
            saved: saved.length,
            total: records.length,
          }),
          description: [
            record.employee?.fullName || record.employee?.employeeCode,
            dayjs(record.workDateKey).format('DD/MM/YYYY'),
            reason instanceof Error ? reason.message : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
        })
      } else {
        toast('success', t('hrOperations.messages.attendanceRecordsSaved', { count: saved.length }))
      }

      if (saved.length > 0) onSaved(saved)
      void queryClient.invalidateQueries({ queryKey: ['hr-time', 'attendance'] })
    },
  })

  return (
    <Modal
      open
      title={t('hrOperations.attendance.adjustSelectedRecords')}
      footer={null}
      onCancel={() => {
        if (!save.isPending) onClose()
      }}
    >
      <Typography.Paragraph>
        {t('hrOperations.attendance.selectedRecordsCount', { count: records.length })} · {dateLabel}
      </Typography.Paragraph>
      <Typography.Paragraph type="secondary">
        {t('hrOperations.attendance.adjustSelectedRecordsHint')}
      </Typography.Paragraph>
      {error && <FeedbackAlert type="error" title={error.title} description={error.description} />}
      <Form
        name="selectedAttendanceAdjustment"
        form={form}
        layout="vertical"
        disabled={save.isPending}
        onFinish={(values) => {
          if (
            values.checkInTime ||
            values.checkOutTime ||
            values.status ||
            values.workDayValue != null
          ) {
            save.mutate(values)
          } else {
            setError({ title: t('hrOperations.attendance.adjustmentFieldsRequired') })
          }
        }}
      >
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="checkInTime" label={t('hrOperations.attendance.checkInTime')}>
              <DateTimePicker mode="time" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="checkOutTime" label={t('hrOperations.attendance.checkOutTime')}>
              <DateTimePicker mode="time" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="status" label={t('hrOperations.attendance.targetStatusLabel')}>
              <Select
                allowClear
                options={Object.keys(statusWorkDays).map((value) => ({
                  value,
                  label: t(`hrOperations.attendance.statuses.${value}`),
                }))}
                onChange={(value: AdjustmentValues['status']) =>
                  form.setFieldValue('workDayValue', value ? statusWorkDays[value] : undefined)
                }
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="workDayValue" label={t('hrOperations.attendance.workDayValueLabel')}>
              <InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="reason"
          label={t('hrOperations.attendance.reasonLabel')}
          rules={[{ required: true, whitespace: true, message: t('hrOperations.common.required') }]}
        >
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
        <FormActions
          dirty
          saving={save.isPending}
          cancelLabel={t('hrOperations.common.cancel')}
          submitLabel={t('hrOperations.attendance.saveSelectedRecords')}
          onCancel={onClose}
        />
      </Form>
    </Modal>
  )
}
