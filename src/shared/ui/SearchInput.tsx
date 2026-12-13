import { memo, useEffect, useRef, useState } from 'react'
import { SearchOutlined } from '@ant-design/icons'
import { Input, type InputProps } from 'antd'

export interface SearchInputProps extends Omit<InputProps, 'defaultValue' | 'onChange' | 'value'> {
  /** Use zero when the parent already debounces its query. */
  readonly delay?: number
  readonly onSearchChange: (value: string) => void
  readonly value?: string
}

export const SearchInput = memo(function SearchInput({
  allowClear = true,
  prefix = <SearchOutlined aria-hidden />,
  delay = 200,
  onSearchChange,
  value = '',
  ...props
}: SearchInputProps) {
  const [draft, setDraft] = useState(value)
  const onSearchChangeRef = useRef(onSearchChange)

  useEffect(() => {
    onSearchChangeRef.current = onSearchChange
  }, [onSearchChange])

  useEffect(() => {
    if (delay !== 0) setDraft(value)
  }, [delay, value])

  useEffect(() => {
    if (delay === 0 || draft === value) return
    const timer = window.setTimeout(() => onSearchChangeRef.current(draft), delay)
    return () => window.clearTimeout(timer)
  }, [delay, draft, value])

  return (
    <Input
      {...props}
      allowClear={allowClear}
      prefix={prefix}
      value={delay === 0 ? value : draft}
      onChange={(event) => {
        if (delay === 0) onSearchChange(event.target.value)
        else setDraft(event.target.value)
      }}
    />
  )
})
