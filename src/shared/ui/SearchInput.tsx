import { memo, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CloseOutlined,
  CopyOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons'
import {
  App,
  Button,
  Flex,
  Input,
  type InputProps,
  Popover,
  Select,
  Tooltip,
  Typography,
} from 'antd'

import { copyText } from './copyText'
import { PopupModal } from './PopupModal'
import styles from './SearchInput.module.scss'
import {
  BATCH_LIMIT,
  VALUE_LIMIT,
  parseBatchSearch,
  type BatchSearchControl,
  type BatchSearchField,
} from './useBatchSearch'

export interface SearchInputProps extends Omit<InputProps, 'defaultValue' | 'onChange' | 'value'> {
  /** Use zero when the parent already debounces its query. */
  readonly delay?: number
  readonly onSearchChange: (value: string) => void
  readonly value?: string
  readonly batch?: BatchSearchControl
  readonly batchMatched?: readonly string[]
}

export const SearchInput = memo(function SearchInput({
  batch,
  batchMatched,
  ...props
}: SearchInputProps) {
  return batch ? (
    <BatchInput {...props} batch={batch} batchMatched={batchMatched} />
  ) : (
    <SingleInput {...props} />
  )
})

function SingleInput({
  allowClear = true,
  prefix = <SearchOutlined aria-hidden />,
  delay = 200,
  onSearchChange,
  value = '',
  ...props
}: SearchInputProps) {
  const [draft, setDraft] = useState({ source: value, text: value })
  if (draft.source !== value) setDraft({ source: value, text: value })
  const onSearchChangeRef = useRef(onSearchChange)

  useEffect(() => {
    onSearchChangeRef.current = onSearchChange
  }, [onSearchChange])

  useEffect(() => {
    if (delay === 0 || draft.text === value) return
    const timer = window.setTimeout(() => onSearchChangeRef.current(draft.text), delay)
    return () => window.clearTimeout(timer)
  }, [delay, draft, value])

  return (
    <Input
      {...props}
      allowClear={allowClear}
      prefix={prefix}
      value={delay === 0 ? value : draft.text}
      onChange={(event) => {
        if (delay === 0) onSearchChange(event.target.value)
        else setDraft({ source: value, text: event.target.value })
      }}
    />
  )
}

function BatchInput({
  batch,
  batchMatched,
  ...props
}: SearchInputProps & { batch: BatchSearchControl }) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const [draft, setDraft] = useState<string>()
  const [field, setField] = useState<BatchSearchField>(batch.fields[0])
  const query = batch.params.batchSearch
  const parsed = parseBatchSearch(draft ?? '')
  const tooMany = parsed.values.length > BATCH_LIMIT
  const invalid = tooMany || parsed.invalid > 0
  const matched = new Set(batchMatched)
  const missing = batchMatched && query?.values.filter((value) => !matched.has(value))
  const edit = () => {
    setField(query?.field ?? batch.fields[0])
    setDraft(query?.values.join('\n') ?? props.value ?? '')
  }
  return (
    <div className={styles.search}>
      <div className={styles.row}>
        {query ? (
          <>
            <Button
              id={props.id}
              className={styles.edit}
              type="primary"
              ghost
              aria-label={t('batchSearch.edit')}
              aria-haspopup="dialog"
              onClick={edit}
            >
              {t('batchSearch.fields.' + query.field)} · {query.values.length}
            </Button>
            <Button
              icon={<CloseOutlined />}
              aria-label={t('batchSearch.clear')}
              onClick={batch.restore}
            />
          </>
        ) : (
          <>
            <SingleInput
              delay={300}
              {...props}
              onPaste={(event) => {
                props.onPaste?.(event)
                if (event.defaultPrevented) return
                const text = event.clipboardData.getData('text')
                if (/[\r\n\t,;]/.test(text.trim()) || text.trim().length > VALUE_LIMIT) {
                  event.preventDefault()
                  setField(batch.fields[0])
                  setDraft(text)
                }
              }}
            />
            <Tooltip title={t('batchSearch.title')}>
              <Button
                aria-label={t('batchSearch.title')}
                disabled={props.disabled || props.readOnly}
                aria-haspopup="dialog"
                icon={<UnorderedListOutlined />}
                onClick={edit}
              />
            </Tooltip>
          </>
        )}
      </div>
      {(batch.allTime || missing) && (
        <div className={styles.status} aria-live="polite">
          {batch.allTime && <span>{t('batchSearch.allTime')}</span>}
          {query && missing && (
            <>
              {missing.length ? (
                <Popover
                  trigger="click"
                  title={t('batchSearch.missing')}
                  content={
                    <Input.TextArea
                      readOnly
                      aria-label={t('batchSearch.missing')}
                      value={missing.join('\n')}
                      autoSize={{ minRows: 2, maxRows: 10 }}
                      style={{ width: 'min(300px, 75vw)' }}
                    />
                  }
                >
                  <Button type="link" size="small" aria-label={t('batchSearch.viewMissing')}>
                    {t('batchSearch.results', {
                      matched: query.values.length - missing.length,
                      missing: missing.length,
                    })}
                  </Button>
                </Popover>
              ) : (
                <span>
                  {t('batchSearch.results', { matched: query.values.length, missing: 0 })}
                </span>
              )}
              {missing.length > 0 && (
                <Tooltip title={t('batchSearch.copy')}>
                  <Button
                    size="small"
                    type="text"
                    aria-label={t('batchSearch.copy')}
                    icon={<CopyOutlined />}
                    onClick={async () => {
                      if (await copyText(missing.join('\n')))
                        message.success(t('batchSearch.copied'))
                      else message.error(t('common.copyFailed'))
                    }}
                  />
                </Tooltip>
              )}
            </>
          )}
        </div>
      )}
      {draft !== undefined && (
        <PopupModal
          open
          title={t('batchSearch.title')}
          onCancel={() => setDraft(undefined)}
          okText={t('batchSearch.apply')}
          okButtonProps={{ disabled: invalid || !parsed.values.length }}
          onOk={() => {
            batch.apply({ field, values: parsed.values })
            setDraft(undefined)
          }}
        >
          <Flex vertical gap={8}>
            <Select
              aria-label={t('batchSearch.field')}
              value={field}
              onChange={setField}
              options={batch.fields.map((value) => ({
                value,
                label: t('batchSearch.fields.' + value),
              }))}
            />
            <Typography.Text>{t('batchSearch.hint')}</Typography.Text>
            <Input.TextArea
              rows={7}
              aria-label={t('batchSearch.values')}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              status={invalid ? 'error' : undefined}
            />
            <Typography.Text aria-live="polite" type={invalid ? 'danger' : 'secondary'}>
              {t('batchSearch.stats', {
                unique: parsed.values.length,
                duplicates: parsed.duplicates,
                invalid: parsed.invalid,
              })}
              {tooMany && <> {t('batchSearch.limit', { count: BATCH_LIMIT })}</>}
              {parsed.invalid > 0 && <> {t('batchSearch.invalid', { count: VALUE_LIMIT })}</>}
            </Typography.Text>
          </Flex>
        </PopupModal>
      )}
    </div>
  )
}
