import { type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Button } from 'antd'

export type CoreButtonColor = 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info'
export type CoreButtonVariant = 'solid' | 'outlined' | 'subtle' | 'rounded' | 'text'

// Props dùng chung cho nút Core, giữ API độc lập với Ant Design.
export type CoreButtonProps = Readonly<{
  children: ReactNode
  color?: CoreButtonColor
  variant?: CoreButtonVariant
  onClick?: (event: ReactMouseEvent<HTMLElement>) => void
  loading?: boolean
  disabled?: boolean
  size?: 'small' | 'middle' | 'large'
  startIcon?: ReactNode
  endIcon?: ReactNode
  fullWidth?: boolean
  type?: 'button' | 'submit' | 'reset'
  'aria-label'?: string
  className?: string
}>

type AntdButtonColor = 'primary' | 'orange' | 'green' | 'danger' | 'gold' | 'cyan'

const antdButtonColors: Record<CoreButtonColor, AntdButtonColor> = {
  primary: 'primary',
  secondary: 'orange',
  success: 'green',
  error: 'danger',
  warning: 'gold',
  info: 'cyan',
}

// Chuyển variant Core sang loại button mà Ant Design hỗ trợ.
function getAntdVariant(variant: CoreButtonVariant) {
  if (variant === 'subtle' || variant === 'rounded') return 'filled'
  return variant
}

export function CoreButton({
  children,
  color = 'primary',
  variant = 'solid',
  onClick,
  loading,
  disabled,
  size,
  startIcon,
  endIcon,
  fullWidth,
  type,
  'aria-label': ariaLabel,
  className,
}: CoreButtonProps) {
  return (
    <Button
      aria-label={ariaLabel}
      block={fullWidth}
      className={className}
      color={antdButtonColors[color]}
      disabled={disabled || loading}
      htmlType={type}
      icon={startIcon ?? endIcon}
      iconPlacement={endIcon && !startIcon ? 'end' : 'start'}
      loading={loading}
      shape={variant === 'rounded' ? 'round' : 'default'}
      size={size}
      variant={getAntdVariant(variant)}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
