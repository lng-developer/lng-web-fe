import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { EllipsisOutlined } from '@ant-design/icons'
import { Button, Dropdown, type MenuProps, Space } from 'antd'

interface TableRowActionsProps {
  readonly children: ReactNode
  readonly more?: MenuProps['items']
}

export function TableRowActions({ children, more }: TableRowActionsProps) {
  const { t } = useTranslation()
  return (
    <Space size={4} onClick={(event) => event.stopPropagation()}>
      {children}
      {more?.length ? (
        <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: more }}>
          <Button size="small" icon={<EllipsisOutlined />} aria-label={t('common.moreActions')} />
        </Dropdown>
      ) : null}
    </Space>
  )
}
