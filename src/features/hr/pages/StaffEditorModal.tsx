import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DeleteOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Form, Input, InputNumber, Radio, Select, Skeleton, Tabs, Upload } from 'antd'

import { hrKeys } from '@/features/hr/api/hrKeys'
import { useStaffAvatar } from '@/features/hr/staff-directory/api/useStaffAvatar'
import {
  type AvatarAdjustment,
  createCroppedAvatar,
  INITIAL_AVATAR_CROP,
} from '@/features/hr/staff-directory/components/avatarCrop'
import { StaffAvatarFrame } from '@/features/hr/staff-directory/components/StaffAvatarCrop'
import { StaffAvatarPreviewModal } from '@/features/hr/staff-directory/components/StaffAvatarPreviewModal'
import { loadDepartments, loadTeams } from '@/features/organization/api/organizationApi'
import { getPermissions } from '@/shared/auth/session'
import { useAuthenticatedMediaUrl } from '@/shared/media'
import {
  DetailModal,
  DateTimePicker,
  EmployeeAvatar,
  FeedbackAlert,
  FormActions,
  useFeedbackToast,
} from '@/shared/ui'

import {
  type EmployeeProfile,
  type EmployeeProfileInput,
  loadAssignableRoles,
  loadEmployeeProfile,
  provisionStaff,
  updateEmployeeProfile,
  uploadEmployeeAvatar,
} from '../api/hrApi'
import styles from './HrWorkspacePage.module.scss'

const statuses = ['ACTIVE', 'PROBATION', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED']
const genders = ['MALE', 'FEMALE', 'OTHER']
const employmentTypes = ['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT']
const workModes = ['ONSITE', 'REMOTE', 'HYBRID']
const dateFieldStyle = { maxWidth: '100%' }
const banks = [
  ['VCB', 'Vietcombank'],
  ['BIDV', 'BIDV'],
  ['CTG', 'VietinBank'],
  ['AGR', 'Agribank'],
  ['TCB', 'Techcombank'],
  ['MB', 'MBBank'],
  ['ACB', 'ACB'],
  ['VPB', 'VPBank'],
  ['TPB', 'TPBank'],
  ['STB', 'Sacombank'],
  ['HDB', 'HDBank'],
  ['VIB', 'VIB'],
  ['SHB', 'SHB'],
  ['EIB', 'Eximbank'],
  ['MSB', 'MSB'],
  ['OCB', 'OCB'],
  ['LPB', 'LPBank'],
] as const
const dateOnly = (value?: string | null) => value?.slice(0, 10) || null

type StaffFormValues = EmployeeProfileInput & { roleId?: string }

const EDITOR_VALIDATION_TABS: Partial<Record<string, string>> = {
  workEmail: 'identity',
  personalEmail: 'personal',
  dependantDetails: 'dependants',
}

function profileValues(profile: EmployeeProfile): Partial<StaffFormValues> {
  return {
    ...profile,
    employeeCode: profile.employeeCode ?? '',
    fullName: profile.fullName ?? '',
    employmentType: profile.employmentType ?? 'FULL_TIME',
    workMode: profile.workMode ?? 'ONSITE',
    status: profile.status ?? 'ACTIVE',
    emergencyContact: profile.emergencyContact ?? undefined,
    bankAccount: profile.bankAccount ?? undefined,
    baseCurrency: profile.baseCurrency ?? 'VND',
    baseSalary: profile.baseSalary ?? undefined,
    responsibilityAllowance: profile.responsibilityAllowance ?? undefined,
    birthDate: dateOnly(profile.birthDate),
    startDate: dateOnly(profile.startDate) ?? '',
    probationEndDate: dateOnly(profile.probationEndDate),
    endDate: dateOnly(profile.endDate),
    contractStartDate: dateOnly(profile.contractStartDate),
    contractEndDate: dateOnly(profile.contractEndDate),
    promotionDate: dateOnly(profile.promotionDate),
    transferDate: dateOnly(profile.transferDate),
    dependantDetails: (profile.dependantDetails ?? []).map((dependant) => ({
      ...dependant,
      dob: dateOnly(dependant.dob),
    })),
  }
}

function normalizedUpdate(
  values: StaffFormValues,
  includeCompensation: boolean,
): EmployeeProfileInput {
  const editableValues = { ...values } as StaffFormValues & { avatarUrl?: string }
  delete editableValues.avatarUrl
  const normalized = {
    ...editableValues,
    birthDate: values.birthDate || null,
    probationEndDate: values.probationEndDate || null,
    endDate: values.endDate || null,
    contractStartDate: values.contractStartDate || null,
    contractEndDate: values.contractEndDate || null,
    promotionDate: values.promotionDate || null,
    transferDate: values.transferDate || null,
    dependantDetails: values.dependantDetails?.map((dependant) => ({
      ...dependant,
      dob: dependant.dob || null,
    })),
  }
  delete normalized.roleId
  delete normalized.workEmail
  if (includeCompensation) return normalized
  delete normalized.allowances
  delete normalized.bankAccount
  delete normalized.baseCurrency
  delete normalized.baseSalary
  delete normalized.identityCard
  delete normalized.responsibilityAllowance
  delete normalized.socialInsuranceNumber
  delete normalized.taxIdentification
  return normalized
}

export function StaffEditorModal({
  editor,
  onClose,
  onSaved,
  readOnly = false,
}: {
  editor: 'create' | EmployeeProfile
  onClose: () => void
  onSaved: () => void
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const [form] = Form.useForm<StaffFormValues>()
  const queryClient = useQueryClient()
  const initializedProfile = useRef<string | null>(null)
  const showFeedbackToast = useFeedbackToast()
  const [contentReady, setContentReady] = useState(false)
  const [activeTab, setActiveTab] = useState('identity')
  const [avatarFile, setAvatarFile] = useState<File & { uid: string }>()
  const [avatarDraft, setAvatarDraft] = useState<{ file: File; image: HTMLImageElement }>()
  const [avatarPreviewOpen, setAvatarPreviewOpen] = useState(false)
  const [avatarError, setAvatarError] = useState<string>()
  const avatarImage = avatarDraft?.file === avatarFile ? avatarDraft?.image : undefined
  const isCreate = editor === 'create'
  const permissions = getPermissions()
  const canManageCompensation = permissions.some((permission) =>
    ['HR_COMPENSATION:READ', 'HR_COMPENSATION:WRITE'].includes(permission),
  )
  const canWriteCompensation = permissions.includes('HR_COMPENSATION:WRITE')
  const detailKey = hrKeys.profile(isCreate ? '' : editor.id, canManageCompensation)

  const detail = useQuery({
    queryKey: detailKey,
    queryFn: () => loadEmployeeProfile((editor as EmployeeProfile).id, canManageCompensation),
    enabled: !isCreate,
  })
  const profile = isCreate ? undefined : (detail.data ?? editor)
  const currentAvatarUrl = useStaffAvatar(profile)
  const { url: currentAvatarSource } = useAuthenticatedMediaUrl(
    currentAvatarUrl?.endsWith('/default-avatar.jpg') ? null : currentAvatarUrl,
  )
  const avatarSource = avatarFile ? avatarImage?.src : currentAvatarSource
  const avatarThumbnail = avatarImage && { image: avatarImage, crop: INITIAL_AVATAR_CROP }
  const departments = useQuery({
    queryKey: ['organization', 'departments'],
    queryFn: loadDepartments,
  })
  const teams = useQuery({ queryKey: ['organization', 'teams'], queryFn: loadTeams })
  const roles = useQuery({
    queryKey: ['hr', 'assignable-roles'],
    queryFn: loadAssignableRoles,
    enabled: isCreate,
  })
  const selectedDepartmentId = Form.useWatch('departmentId', form)
  const selectedBank = Form.useWatch(['bankAccount', 'bankName'], form)
  const availableTeams = (teams.data?.items ?? []).filter(
    (team) => team.departmentId === selectedDepartmentId,
  )

  useEffect(() => {
    if (isCreate) {
      form.setFieldsValue({
        baseCurrency: 'VND',
        employmentType: 'FULL_TIME',
        workMode: 'ONSITE',
        status: 'PROBATION',
        startDate: new Date().toISOString().slice(0, 10),
      })
    } else if (detail.data && initializedProfile.current !== detail.data.id) {
      // Refreshing avatar metadata must not reset in-progress edits in the other tabs.
      initializedProfile.current = detail.data.id
      form.setFieldsValue(profileValues(detail.data))
    }
  }, [detail.data, form, isCreate])
  useEffect(() => {
    const timer = window.setTimeout(() => setContentReady(true), 300)
    return () => window.clearTimeout(timer)
  }, [])
  useEffect(() => {
    if (isCreate || !avatarFile) return

    const url = URL.createObjectURL(avatarFile)
    const image = new Image()
    image.onload = () => setAvatarDraft({ file: avatarFile, image })
    image.onerror = () => {
      setAvatarFile(undefined)
      setAvatarError(t('hr.avatarUnreadable'))
      setAvatarPreviewOpen(false)
    }
    image.src = url
    return () => {
      image.onload = null
      image.onerror = null
      URL.revokeObjectURL(url)
    }
  }, [avatarFile, isCreate, t])

  const closeAvatarEditor = () => {
    setAvatarPreviewOpen(false)
    setAvatarFile(undefined)
    setAvatarDraft(undefined)
  }

  const saveAvatar = useMutation<EmployeeProfile, Error, AvatarAdjustment>({
    meta: { skipGlobalToast: true },
    mutationFn: async ({ image, crop }) => {
      if (isCreate) throw new Error(t('hr.avatarCropFailed'))
      const cropped = await createCroppedAvatar(image, crop, avatarFile?.name ?? 'avatar.png')
      if (!cropped) throw new Error(t('hr.avatarCropFailed'))
      return uploadEmployeeAvatar(editor.id, cropped)
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<EmployeeProfile>(detailKey, (previous) => ({
        ...(previous ?? updated),
        avatarUrl: updated.avatarUrl,
        avatarAssetId: updated.avatarAssetId,
      }))
      void queryClient.invalidateQueries({ queryKey: hrKeys.profilesRoot })
      closeAvatarEditor()
      showFeedbackToast('success', t('actionFeedback.saved'))
    },
  })

  const save = useMutation<unknown, Error, StaffFormValues>({
    mutationFn: async (values) => {
      if (!isCreate) {
        return updateEmployeeProfile(editor.id, normalizedUpdate(values, canWriteCompensation))
      }
      const scopeType = values.teamId ? 'team' : values.departmentId ? 'department' : 'global'
      const scopeId = values.teamId ?? values.departmentId ?? null
      if (!values.roleId || !values.workEmail) {
        throw new Error(t('hr.required'))
      }
      const created = await provisionStaff({
        employeeCode: values.employeeCode,
        workEmail: values.workEmail,
        fullName: values.fullName,
        departmentId: values.departmentId,
        teamId: values.teamId,
        jobTitle: values.jobTitle,
        jobLevel: values.jobLevel,
        employmentType: values.employmentType,
        workMode: values.workMode,
        startDate: values.startDate,
        probationEndDate: values.probationEndDate || null,
        baseCurrency: values.baseCurrency || 'VND',
        baseSalary: values.baseSalary,
        assignments: [
          {
            roleId: values.roleId,
            scopeType,
            scopeId,
            customPermissionIds: [],
            overridePermissionIds: null,
          },
        ],
      })
      if (avatarFile) await uploadEmployeeAvatar(created.profile.id, avatarFile)
      return created
    },
    onSuccess: () => {
      showFeedbackToast('success', t('actionFeedback.saved'))
      onSaved()
    },
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const required = [{ required: true, message: t('hr.required') }]
  const createRequired = isCreate ? required : undefined
  const bankOptions = [
    ...banks.map(([value, name]) => ({ label: `${value} · ${name}`, value })),
    ...(selectedBank && !banks.some(([value]) => value === selectedBank)
      ? [{ label: selectedBank, value: selectedBank }]
      : []),
  ]
  const employmentFields = (
    <div className={styles.formGrid}>
      <Form.Item name="departmentId" label={t('hr.department')}>
        <Select
          showSearch
          optionFilterProp="label"
          options={(departments.data?.items ?? []).map(({ id, name }) => ({
            label: name,
            value: id,
          }))}
          onChange={() => form.setFieldValue('teamId', null)}
        />
      </Form.Item>
      <Form.Item name="teamId" label={t('hr.team')}>
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          options={availableTeams.map(({ id, name }) => ({ label: name, value: id }))}
        />
      </Form.Item>
      <Form.Item name="jobTitle" label={t('hr.jobTitle')}>
        <Input />
      </Form.Item>
      <Form.Item name="jobLevel" label={t('hr.jobLevel')}>
        <Input />
      </Form.Item>
      <Form.Item name="employmentType" label={t('hr.employmentType')}>
        <Select
          options={employmentTypes.map((value) => ({
            label: t(`hr.employmentTypes.${value}`, { defaultValue: value }),
            value,
          }))}
        />
      </Form.Item>
      <Form.Item name="workMode" label={t('hr.workMode')}>
        <Select
          options={workModes.map((value) => ({
            label: t(`hr.workModes.${value}`, { defaultValue: value }),
            value,
          }))}
        />
      </Form.Item>
      <Form.Item name="status" label={t('hr.status')}>
        <Select
          options={statuses.map((value) => ({
            label: t(`hr.statuses.${value}`, { defaultValue: value }),
            value,
          }))}
        />
      </Form.Item>
      <Form.Item name="startDate" label={t('hr.startDate')}>
        <DateTimePicker mode="date" style={dateFieldStyle} />
      </Form.Item>
      <Form.Item name="probationEndDate" label={t('hr.probationEndDate')}>
        <DateTimePicker mode="date" style={dateFieldStyle} />
      </Form.Item>
      {!isCreate && (
        <>
          <Form.Item name="endDate" label={t('hr.endDate')}>
            <DateTimePicker mode="date" style={dateFieldStyle} />
          </Form.Item>
          <Form.Item name="promotionDate" label={t('hr.promotionDate')}>
            <DateTimePicker mode="date" style={dateFieldStyle} />
          </Form.Item>
          <Form.Item name="transferDate" label={t('hr.transferDate')}>
            <DateTimePicker mode="date" style={dateFieldStyle} />
          </Form.Item>
        </>
      )}
    </div>
  )

  const avatarUpload = (
    <Form.Item
      label={isCreate ? t('hr.avatar') : undefined}
      validateStatus={avatarError ? 'error' : undefined}
      help={avatarError}
      extra={!isCreate && !avatarError ? t('hr.avatarInvalid') : undefined}
    >
      <Upload
        accept="image/jpeg,image/png,image/webp"
        disabled={save.isPending || saveAvatar.isPending}
        beforeUpload={(file) => {
          const valid =
            ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
            file.size <= 5 * 1024 * 1024
          if (!valid) {
            setAvatarError(t('hr.avatarInvalid'))
            return Upload.LIST_IGNORE
          }
          setAvatarError(undefined)
          setAvatarDraft(undefined)
          setAvatarFile(file)
          if (!isCreate) {
            saveAvatar.reset()
            setAvatarPreviewOpen(true)
          }
          return false
        }}
        fileList={avatarFile ? [avatarFile] : []}
        maxCount={1}
        onRemove={() => {
          setAvatarFile(undefined)
          setAvatarDraft(undefined)
          setAvatarError(undefined)
          return true
        }}
      >
        <Button icon={<UploadOutlined />}>{t('hr.uploadAvatar')}</Button>
      </Upload>
    </Form.Item>
  )

  const items = [
    {
      key: 'identity',
      label: t('hr.identityInformation'),
      children: (
        <div className={styles.formGrid}>
          <Form.Item name="employeeCode" label={t('hr.employeeCode')} rules={createRequired}>
            <Input />
          </Form.Item>
          <Form.Item name="fullName" label={t('hr.fullName')} rules={createRequired}>
            <Input />
          </Form.Item>
          <Form.Item
            name="workEmail"
            label={t('hr.workEmail')}
            rules={[{ required: isCreate, type: 'email', message: t('hr.invalidEmail') }]}
          >
            <Input disabled={!isCreate} />
          </Form.Item>
          {isCreate && avatarUpload}
        </div>
      ),
    },
    ...(!isCreate
      ? [
          {
            key: 'avatar',
            label: t('hr.avatar'),
            children: (
              <div className={styles.avatarSetup}>
                {avatarSource ? (
                  <button
                    type="button"
                    className={styles.avatarPreviewButton}
                    aria-label={t('hr.avatarCrop')}
                    title={t(readOnly ? 'hr.avatarCrop' : 'hr.avatarEdit')}
                    disabled={save.isPending}
                    onClick={() => {
                      saveAvatar.reset()
                      setAvatarPreviewOpen(true)
                    }}
                  >
                    {avatarThumbnail ? (
                      <StaffAvatarFrame {...avatarThumbnail} alt="" />
                    ) : (
                      <EmployeeAvatar
                        name={profile?.fullName}
                        avatarUrl={avatarSource}
                        size={176}
                      />
                    )}
                  </button>
                ) : avatarFile ? (
                  <Skeleton.Avatar active size={176} />
                ) : (
                  <EmployeeAvatar
                    name={profile?.fullName}
                    avatarUrl={currentAvatarSource}
                    size={176}
                  />
                )}
                {!readOnly && avatarUpload}
              </div>
            ),
          },
          {
            key: 'personal',
            label: t('hr.personalInformation'),
            children: (
              <div className={styles.formGrid}>
                <Form.Item name="gender" label={t('hr.gender')}>
                  <Select
                    allowClear
                    options={genders.map((value) => ({
                      label: t(`hr.genders.${value}`, { defaultValue: value }),
                      value,
                    }))}
                  />
                </Form.Item>
                <Form.Item name="birthDate" label={t('hr.birthDate')}>
                  <DateTimePicker mode="date" style={dateFieldStyle} />
                </Form.Item>
                <Form.Item name="phoneNumber" label={t('hr.phoneNumber')}>
                  <Input />
                </Form.Item>
                <Form.Item
                  name="personalEmail"
                  label={t('hr.personalEmail')}
                  rules={[{ type: 'email' }]}
                >
                  <Input />
                </Form.Item>
                <Form.Item className={styles.fullWidth} name="address" label={t('hr.address')}>
                  <Input.TextArea rows={2} />
                </Form.Item>
                <Form.Item name={['emergencyContact', 'name']} label={t('hr.emergencyName')}>
                  <Input />
                </Form.Item>
                <Form.Item name={['emergencyContact', 'phone']} label={t('hr.emergencyPhone')}>
                  <Input />
                </Form.Item>
                <Form.Item
                  name={['emergencyContact', 'relation']}
                  label={t('hr.emergencyRelation')}
                >
                  <Input />
                </Form.Item>
              </div>
            ),
          },
        ]
      : []),
    { key: 'employment', label: t('hr.employmentInformation'), children: employmentFields },
    ...(!isCreate
      ? [
          {
            key: 'contract',
            label: t('hr.contractInformation'),
            children: (
              <div className={styles.formGrid}>
                <Form.Item name="contractType" label={t('hr.contractType')}>
                  <Input />
                </Form.Item>
                <Form.Item name="contractNumber" label={t('hr.contractNumber')}>
                  <Input />
                </Form.Item>
                <Form.Item name="contractStartDate" label={t('hr.contractStartDate')}>
                  <DateTimePicker mode="date" style={dateFieldStyle} />
                </Form.Item>
                <Form.Item name="contractEndDate" label={t('hr.contractEndDate')}>
                  <DateTimePicker mode="date" style={dateFieldStyle} />
                </Form.Item>
              </div>
            ),
          },
          {
            key: 'dependants',
            label: t('hr.dependantInformation'),
            children: (
              <div className={styles.formGrid}>
                <Form.Item name="dependants" label={t('hr.dependants')}>
                  <InputNumber min={0} className={styles.salaryInput} />
                </Form.Item>
                <Form.List name="dependantDetails">
                  {(fields, { add, remove }) => (
                    <>
                      <Button
                        className={styles.addDependant}
                        icon={<PlusOutlined />}
                        onClick={() => add()}
                      >
                        {t('hr.addDependant')}
                      </Button>
                      {fields.length > 0 && (
                        <div className={styles.dependantList}>
                          {fields.map((field) => (
                            <div className={styles.dependantRow} key={field.key}>
                              <Form.Item
                                name={[field.name, 'name']}
                                label={t('hr.fullName')}
                                rules={required}
                              >
                                <Input />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'relation']}
                                label={t('hr.relation')}
                                rules={required}
                              >
                                <Input />
                              </Form.Item>
                              <Form.Item name={[field.name, 'dob']} label={t('hr.birthDate')}>
                                <DateTimePicker mode="date" style={dateFieldStyle} />
                              </Form.Item>
                              <Form.Item name={[field.name, 'gender']} label={t('hr.gender')}>
                                <Select
                                  allowClear
                                  options={genders.map((value) => ({
                                    label: t(`hr.genders.${value}`, { defaultValue: value }),
                                    value,
                                  }))}
                                />
                              </Form.Item>
                              <Button
                                className={styles.dependantRemove}
                                danger
                                type="text"
                                aria-label={t('hr.removeDependant')}
                                icon={<DeleteOutlined />}
                                onClick={() => remove(field.name)}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </Form.List>
              </div>
            ),
          },
        ]
      : []),
    ...(isCreate || canManageCompensation
      ? [
          {
            key: 'compensation',
            label: t('hr.compensation'),
            children: (
              <div className={styles.formGrid}>
                <Form.Item name="baseCurrency" label={t('hr.currency')}>
                  <Input maxLength={3} disabled={isCreate} />
                </Form.Item>
                <Form.Item name="baseSalary" label={t('hr.baseSalary')}>
                  <InputNumber
                    min={0}
                    disabled={!isCreate && !canWriteCompensation}
                    className={styles.salaryInput}
                  />
                </Form.Item>
                {!isCreate && (
                  <>
                    <Form.Item name="identityCard" label={t('hr.identityCard')}>
                      <Input disabled={!canWriteCompensation} />
                    </Form.Item>
                    <Form.Item name="taxIdentification" label={t('hr.taxIdentification')}>
                      <Input disabled={!canWriteCompensation} />
                    </Form.Item>
                    <Form.Item name="socialInsuranceNumber" label={t('hr.socialInsuranceNumber')}>
                      <Input disabled={!canWriteCompensation} />
                    </Form.Item>
                    <Form.Item name={['bankAccount', 'bankName']} label={t('hr.bankName')}>
                      <Select
                        allowClear
                        disabled={!canWriteCompensation}
                        optionFilterProp="label"
                        options={bankOptions}
                        showSearch
                      />
                    </Form.Item>
                    <Form.Item
                      name={['bankAccount', 'accountNumber']}
                      label={t('hr.bankAccountNumber')}
                    >
                      <Input disabled={!canWriteCompensation} />
                    </Form.Item>
                    <Form.Item name={['allowances', 'lunch']} label={t('hr.lunchAllowance')}>
                      <InputNumber
                        min={0}
                        disabled={!canWriteCompensation}
                        className={styles.salaryInput}
                      />
                    </Form.Item>
                    <Form.Item name={['allowances', 'fuel']} label={t('hr.fuelAllowance')}>
                      <InputNumber
                        min={0}
                        disabled={!canWriteCompensation}
                        className={styles.salaryInput}
                      />
                    </Form.Item>
                    <Form.Item name={['allowances', 'other']} label={t('hr.otherAllowance')}>
                      <InputNumber
                        min={0}
                        disabled={!canWriteCompensation}
                        className={styles.salaryInput}
                      />
                    </Form.Item>
                    <Form.Item
                      name="responsibilityAllowance"
                      label={t('hr.responsibilityAllowance')}
                    >
                      <InputNumber
                        min={0}
                        disabled={!canWriteCompensation}
                        className={styles.salaryInput}
                      />
                    </Form.Item>
                  </>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(isCreate
      ? [
          {
            key: 'access',
            label: t('hr.accessInformation'),
            children: (
              <Form.Item name="roleId" label={t('hr.role')} rules={required}>
                <Radio.Group className={styles.roleChoices}>
                  {(roles.data ?? []).map((role) => (
                    <Radio key={role.id} value={role.id}>
                      <strong>{role.name}</strong>
                      {role.description && <small>{role.description}</small>}
                    </Radio>
                  ))}
                </Radio.Group>
              </Form.Item>
            ),
          },
        ]
      : []),
  ]

  const loading = !isCreate && detail.isLoading
  const loadError = detail.error || departments.error || teams.error || roles.error
  const createColumns = [
    ['identity', 'compensation'],
    ['employment', 'access'],
  ]

  return (
    <DetailModal
      open
      allowMaximize
      title={isCreate ? t('hr.addStaff') : readOnly ? t('hr.profile') : t('hr.editProfile')}
      width={isCreate ? 1180 : 1024}
      wrapClassName={isCreate ? styles.staffCreateModal : undefined}
      footer={null}
      afterOpenChange={(isOpen: boolean) => isOpen && setContentReady(true)}
      onCancel={onClose}
    >
      {!contentReady || loading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <Form
          className={isCreate ? styles.createForm : styles.profileForm}
          form={form}
          layout="vertical"
          disabled={readOnly}
          onFinish={readOnly ? undefined : (values) => save.mutate(values)}
          onFinishFailed={({ errorFields }) => {
            if (isCreate) return
            const field = errorFields[0]?.name[0]
            const tab = typeof field === 'string' ? EDITOR_VALIDATION_TABS[field] : undefined
            if (tab) setActiveTab(tab)
          }}
        >
          {loadError && <FeedbackAlert type="error" title={t('hr.profileUnavailable')} />}
          {isCreate ? (
            <div className={styles.editorMatrix}>
              {createColumns.map((column) => (
                <div className={styles.editorColumn} key={column.join('-')}>
                  {column.map((key) => {
                    const item = items.find((candidate) => candidate.key === key)
                    return item ? (
                      <section className={styles.editorSection} key={key}>
                        <h3>{item.label}</h3>
                        {item.children}
                      </section>
                    ) : null
                  })}
                </div>
              ))}
            </div>
          ) : (
            <Tabs
              activeKey={activeTab}
              className={styles.profileTabs}
              onChange={setActiveTab}
              items={items.map((item) => ({ ...item, forceRender: true }))}
              size="small"
              tabBarGutter={20}
              type="line"
            />
          )}
          {readOnly ? (
            <div className={styles.profileActions}>
              <Button disabled={false} onClick={onClose}>
                {t('common.close')}
              </Button>
            </div>
          ) : (
            <Form.Item shouldUpdate noStyle>
              {() => (
                <FormActions
                  cancelLabel={t('hr.cancel')}
                  dirty={form.isFieldsTouched()}
                  onCancel={onClose}
                  saving={save.isPending}
                  submitLabel={t('hr.save')}
                />
              )}
            </Form.Item>
          )}
        </Form>
      )}
      {!isCreate && (
        <StaffAvatarPreviewModal
          open={avatarPreviewOpen}
          source={avatarSource}
          original={avatarImage}
          saving={saveAvatar.isPending}
          error={saveAvatar.error?.message}
          onSave={readOnly ? undefined : (adjustment) => saveAvatar.mutate(adjustment)}
          onClose={closeAvatarEditor}
        />
      )}
    </DetailModal>
  )
}
