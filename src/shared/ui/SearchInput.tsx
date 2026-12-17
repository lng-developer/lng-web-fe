import { memo, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  DownOutlined,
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
  type InputRef,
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
  inputRef,
  ...props
}: SearchInputProps & { inputRef?: React.Ref<InputRef> }) {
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
      ref={inputRef}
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
  const inputRef = useRef<InputRef>(null)
  useImperativeHandle(batch.editor, () =>
    query ? edit : () => inputRef.current?.focus({ cursor: 'all' }),
  )
  const timeScope = batch.allTime && (
    <span className={styles.scope} title={t('batchSearch.allTime')}>
      <ClockCircleOutlined aria-hidden />
      <span>{t('batchSearch.allTime')}</span>
    </span>
  )
  const total = query?.values.length ?? 0
  const count = total - (missing?.length ?? 0)
  const summary = t('batchSearch.results', { matched: count, missing: missing?.length ?? 0 })
  return (
    <div className={styles.search}>
      {query ? (
        <div className={styles.batch}>
          <button
            type="button"
            id={props.id}
            className={styles.edit}
            aria-label={t('batchSearch.edit')}
            aria-haspopup="dialog"
            title={t('batchSearch.edit')}
            onClick={edit}
          >
            <UnorderedListOutlined aria-hidden />
            <span>{t('batchSearch.fields.' + query.field)}</span>
            {!missing && <span>{total}</span>}
          </button>
          {timeScope}
          <span aria-live="polite">
            {missing &&
              (missing.length ? (
                <Popover
                  trigger="click"
                  title={summary}
                  content={
                    <Flex vertical gap={8}>
                      <Input.TextArea
                        readOnly
                        aria-label={t('batchSearch.missing')}
                        value={missing.join('\n')}
                        autoSize={{ minRows: 2, maxRows: 10 }}
                        style={{ width: 'min(300px, 75vw)' }}
                      />
                      <Button
                        icon={<CopyOutlined aria-hidden />}
                        onClick={async () => {
                          if (await copyText(missing.join('\n')))
                            message.success(t('batchSearch.copied'))
                          else message.error(t('common.copyFailed'))
                        }}
                      >
                        {t('batchSearch.copy')}
                      </Button>
                    </Flex>
                  }
                >
                  <button
                    type="button"
                    className={styles.incomplete}
                    aria-label={t('batchSearch.viewMissing')}
                    title={summary}
                  >
                    {count}/{total}
                    <DownOutlined aria-hidden />
                  </button>
                </Popover>
              ) : (
                <span className={styles.complete} title={summary} aria-label={summary} role="img">
                  <CheckOutlined aria-hidden />
                  {count}/{total}
                </span>
              ))}
          </span>
          <button
            type="button"
            className={styles.clear}
            aria-label={t('batchSearch.clear')}
            title={t('batchSearch.clear')}
            onClick={batch.restore}
          >
            <CloseOutlined aria-hidden />
          </button>
        </div>
      ) : (
        <div className={styles.row}>
          <SingleInput
            inputRef={inputRef}
            delay={300}
            {...props}
            suffix={
              <>
                {props.suffix}
                {timeScope}
              </>
            }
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
