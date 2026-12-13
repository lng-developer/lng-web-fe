import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { App, type FormInstance, type FormRule } from 'antd'

import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { copyText } from '@/shared/ui/copyText'

const initialValues = { environment: 'production' } satisfies Partial<ExtensionTokenInput>
const defaultExpiresInDays = 365
const millisecondsPerDay = 24 * 60 * 60 * 1000

const environmentOptions = [
  { value: 'production', label: 'Production (Default)' },
  { value: 'development', label: 'Development' },
  { value: 'local', label: 'Local (Testing)' },
] satisfies Array<{ value: ExtensionTokenInput['environment']; label: string }>

const expiryOptions = [
  { value: 30, label: '30 Days' },
  { value: 90, label: '90 Days' },
  { value: 180, label: '180 Days' },
  { value: 365, label: '1 Year (Recommended)' },
  { value: 0, label: 'Never Expires' },
]

const validationRules = {
  shopId: [{ required: true, message: 'Please select a shop' }],
  name: [{ required: true, message: 'Please enter client name or label' }],
} satisfies Partial<Record<keyof ExtensionTokenInput, FormRule[]>>

type ExtensionTokenFormValues = Omit<ExtensionTokenInput, 'expiresAt'> & {
  readonly expiresInDays?: number
}

interface UseExtensionTokenModalOptions {
  readonly form: FormInstance<ExtensionTokenInput>
  readonly createdToken?: string
  readonly onClose: () => void
  readonly onClearCreatedToken: () => void
  readonly onCreateToken: (values: ExtensionTokenInput) => void
}

export const useExtensionTokenModal = ({
  form,
  createdToken,
  onClose,
  onClearCreatedToken,
  onCreateToken,
}: UseExtensionTokenModalOptions) => {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const { message } = App.useApp()
  const handleCopy = async () => {
    if (!createdToken) return
    const success = await copyText(createdToken)
    setCopied(success)
    if (success) setTimeout(() => setCopied(false), 2000)
    else void message.error(t('common.copyFailed'))
  }

  const handleClose = () => {
    setCopied(false)
    form.resetFields()
    onClearCreatedToken()
    onClose()
  }

  const handleSubmit = () => form.submit()

  const handleFinish = ({
    expiresInDays = defaultExpiresInDays,
    ...tokenInput
  }: ExtensionTokenFormValues) => {
    const expiresAt =
      expiresInDays === 0
        ? null
        : new Date(Date.now() + expiresInDays * millisecondsPerDay).toISOString()

    onCreateToken({ ...tokenInput, expiresAt })
  }

  const filterShops = (input: string, option?: { label: string }) =>
    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())

  return [
    {
      copied,
      initialValues,
      defaultExpiresInDays,
      environmentOptions,
      expiryOptions,
      validationRules,
    },
    { t, handleClose, handleCopy, handleSubmit, handleFinish, filterShops },
  ] as const
}
