import { useTranslation } from 'react-i18next'
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { Alert, Flex, Tag, Typography } from 'antd'
import type { TFunction } from 'i18next'

import type { RuleConflictResult, RulePreviewResult } from '../api/mappingApi'
import styles from '../pages/MappingWorkspacePage.module.scss'

function sampleDetails(item: Record<string, unknown>, t: TFunction): Array<[string, unknown]> {
  const details: Array<[string, unknown]> = [
    [t('mapping.fields.configCode'), item.configCode],
    [t('mapping.fields.productTypeGroupId'), item.productTypeGroupId],
    [t('mapping.fields.internalTemplateId'), item.internalTemplateId],
    [t('mapping.filters.productType'), item.platformProductType],
    [
      t(item.matchTarget === 'LABEL' ? 'mapping.preview.semanticRole' : 'mapping.preview.role'),
      item.semanticRole,
    ],
    [
      t(
        item.matchTarget === 'LABEL'
          ? 'mapping.preview.matchedLabelAlias'
          : 'mapping.preview.matchedInput',
      ),
      item.matchValue,
    ],
    [t('mapping.fields.normalizedValue'), item.normalizedValue],
    [t('mapping.fields.vendorId'), item.vendorId],
  ]
  const parsedDetails = Array.isArray(item.parsedInputs)
    ? item.parsedInputs.flatMap((parsed) => {
        if (!parsed || typeof parsed !== 'object') return []
        const { semanticRole, value } = parsed as Record<string, unknown>
        return semanticRole && value ? [[String(semanticRole), value] as [string, unknown]] : []
      })
    : []
  return [...details, ...parsedDetails].filter(([, value]) => value != null && value !== '')
}

export function RuleImpactSamples({
  conflicts,
  preview,
}: {
  readonly conflicts?: RuleConflictResult
  readonly preview?: RulePreviewResult
}) {
  const { t } = useTranslation()
  const errors = conflicts?.hasExactConflict
    ? [{ severity: 'ERROR' as const, message: t('mapping.feedback.exactConflict') }]
    : (conflicts?.errors ?? conflicts?.conflicts?.filter((item) => item.severity === 'ERROR') ?? [])
  const warnings =
    conflicts?.warnings ?? conflicts?.conflicts?.filter((item) => item.severity === 'WARNING') ?? []
  const items = preview?.samples ?? preview?.items ?? []

  return (
    <Flex vertical gap={10} style={{ marginTop: 12, marginBottom: 4 }}>
      {errors.length > 0 ? (
        <Alert
          type="error"
          showIcon
          icon={<CloseCircleOutlined />}
          title={t('mapping.feedback.exactConflict')}
          description={
            errors.length > 1 ? (
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {errors.map((e, i) => (
                  <li key={i} style={{ fontSize: 12 }}>
                    {'message' in e ? String(e.message) : JSON.stringify(e)}
                  </li>
                ))}
              </ul>
            ) : undefined
          }
        />
      ) : null}

      {warnings.length > 0 && !errors.length ? (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          title={t('mapping.feedback.scopeOverlap')}
          description={
            warnings.length > 1 ? (
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {warnings.map((w, i) => (
                  <li key={i} style={{ fontSize: 12 }}>
                    {'message' in w ? String(w.message) : JSON.stringify(w)}
                  </li>
                ))}
              </ul>
            ) : undefined
          }
        />
      ) : null}

      {items.length > 0 ? (
        <>
          <Flex align="center" gap={6}>
            <CheckCircleOutlined style={{ color: 'var(--ant-color-success)' }} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('mapping.states.sampled')} -{' '}
              {t('mapping.preview.sampleCount', { count: items.length })}
            </Typography.Text>
          </Flex>
          <ul className={styles.sampleList}>
            {items.map((item, index) => {
              const details = sampleDetails(item, t)
              return (
                <li key={index} className={styles.sampleListItem}>
                  <Flex vertical gap={6} style={{ width: '100%' }}>
                    <Flex align="center" gap={8} wrap="wrap" style={{ width: '100%' }}>
                      <Tag
                        color="default"
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 12,
                          maxWidth: 220,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {String(
                          item.input ??
                            item.sku ??
                            item.orderItemId ??
                            t('mapping.preview.item', { number: index + 1 }),
                        )}
                      </Tag>
                      <ArrowRightOutlined
                        style={{
                          color: 'var(--ant-color-text-secondary)',
                          fontSize: 12,
                          flexShrink: 0,
                        }}
                      />
                      <Tag
                        color={item.matched ? 'green' : 'default'}
                        style={{ fontFamily: 'monospace', fontSize: 12 }}
                      >
                        {item.matched
                          ? String(item.output ?? item.result ?? t('mapping.preview.matched'))
                          : t('mapping.preview.noMatch')}
                      </Tag>
                    </Flex>
                    {details.length ? (
                      <Flex gap={6} wrap="wrap">
                        {details.map(([label, value]) => (
                          <Tag key={label} color="blue" style={{ marginInlineEnd: 0 }}>
                            {label}: {String(value)}
                          </Tag>
                        ))}
                      </Flex>
                    ) : null}
                  </Flex>
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
    </Flex>
  )
}
