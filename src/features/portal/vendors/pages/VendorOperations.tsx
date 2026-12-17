import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Collapse, Flex, Form, Input, Select, Table, Typography } from 'antd'
import { useMutation } from '@tanstack/react-query'

import { vendorOperationPermissions } from '@/shared/auth/pageAccess'
import { useActionAccess } from '@/shared/auth/permissions'

import * as api from '../api/vendorApi'

type Operation = keyof typeof vendorOperationPermissions
type Choice = { value: string; label: string }
const imports = ['merchize', 'mangotee', 'printway', 'burgerprints', 'twinklprint', 'beeful']
const providers: Record<Operation, string[]> = {
  catalog: [...imports, 'lenful', 'beefulStyles'],
  importCatalog: imports,
  order: ['lenful', 'beeful'],
  tracking: ['lenful'],
  lines: ['mangotee'],
  refresh: ['printway', 'lenful'],
  sync: [],
  details: [],
  test: [],
}

async function catalog(id: string, provider: string, q: string) {
  switch (provider) {
    case 'merchize':
      return api.fetchMerchizeCatalog(id, { q })
    case 'mangotee':
      return api.fetchMangoteeCatalog(id, { q })
    case 'burgerprints':
      return api.fetchBurgerprintsCatalog(id, 1, q)
    case 'twinklprint':
      return api.fetchTwinklprintCatalog(id, 1, q)
    case 'printway':
      return api.fetchPrintwayCatalog(id, { q })
    case 'beefulStyles':
      return api.fetchBeefulProducts(id)
    case 'beeful':
    case 'lenful':
      return api.fetchVendorCatalog(id, provider, q)
    default:
      throw new Error('Unsupported provider')
  }
}

async function importCatalog(
  id: string,
  provider: string,
  file: File | undefined,
  invalid: string,
) {
  if (!file) throw new Error(invalid)
  const data: unknown = await file
    .text()
    .then((s) => JSON.parse(s))
    .catch(() => null)
  const products = data && typeof data === 'object' && 'items' in data ? data.items : data
  if (
    !Array.isArray(products) ||
    !products.length ||
    products.length > 100 ||
    !products.every((item) =>
      provider === 'beeful'
        ? typeof item === 'string'
        : item && typeof item === 'object' && !Array.isArray(item),
    )
  )
    throw new Error(invalid)
  switch (provider) {
    case 'merchize':
      return api.importMerchizeCatalogProducts(id, { products })
    case 'mangotee':
      return api.importMangoteeCatalogProducts(id, { products })
    case 'printway':
      return api.importPrintwayCatalogProducts(id, { products })
    case 'burgerprints':
      return api.importBurgerprintsCatalogProducts(id, products)
    case 'twinklprint':
      return api.importTwinklprintCatalogProducts(id, products)
    case 'beeful':
      return api.importBeefulCatalogProducts(id, products)
    default:
      throw new Error(invalid)
  }
}

function OperationForm({ vendors, operations }: { vendors: Choice[]; operations: Operation[] }) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const [chosen, choose] = useState<Operation>()
  const operation = chosen && operations.includes(chosen) ? chosen : operations[0]
  const [source, setSource] = useState<string>()
  const provider =
    source && providers[operation].includes(source) ? source : providers[operation][0]
  const [file, setFile] = useState<File>()
  const isProduct = operation === 'sync'
  const query =
    operation === 'order' ||
    operation === 'tracking' ||
    (operation === 'catalog' && provider !== 'beefulStyles')
  const run = useMutation({
    mutationFn: async ({ id, filter = '' }: { id: string; filter?: string }) => {
      if (!can(vendorOperationPermissions[operation], false, { scopeType: 'global' }))
        throw new Error(t('vendors.tools.denied'))
      const q = filter.trim()
      switch (operation) {
        case 'details': {
          const vendor = await api.getVendor(id)
          return {
            text: [
              vendor.code,
              vendor.name,
              vendor.providerKey,
              vendor.fulfillmentType,
              vendor.status,
              vendor.id,
            ]
              .filter(Boolean)
              .join(' · '),
          }
        }
        case 'order': {
          const order =
            provider === 'lenful'
              ? await api.getLenfulOrder(id, q)
              : await api.getBeefulOrder(id, q)
          return { text: [order.orderNumber || q, order.status].filter(Boolean).join(' · ') }
        }
        case 'tracking': {
          const track = await api.getLenfulTracking(id, q)
          return {
            text:
              [track?.carrier, track?.trackingNumber].filter(Boolean).join(' · ') ||
              t('vendors.tools.noTracking'),
          }
        }
        case 'test':
          await api.testVendorIntegrationConnection(id)
          break
        case 'refresh':
          await api.refreshVendorIntegrationCredential(id, { providerKey: provider.toUpperCase() })
          break
        case 'sync': {
          const result = await api.syncVendorProduct(id)
          return { text: t('vendors.tools.synced', { count: result.updated }) }
        }
        case 'importCatalog': {
          const result = await importCatalog(id, provider, file, t('vendors.tools.invalidFile'))
          return {
            text: t('vendors.tools.imported', {
              count: result.total,
              failed: result.failed.length,
            }),
          }
        }
        case 'catalog':
        case 'lines': {
          const result =
            operation === 'catalog'
              ? await catalog(id, provider, q)
              : await api.getMangoteeProductionLines(id)
          return {
            rows: result.items.map((item: Record<string, unknown>, index: number) => ({
              key: index,
              code: String(item.sku ?? item.code ?? item.style ?? item.id ?? item._id ?? '—'),
              name: String(
                item.title ?? item.name ?? item.product_name ?? item.catalog_name ?? '—',
              ),
            })),
          }
        }
      }
      return { text: t('vendors.tools.success') }
    },
  })
  return (
    <Form
      layout="vertical"
      key={operation}
      onFinish={(values) => run.mutate(values)}
      disabled={run.isPending}
      onValuesChange={() => run.reset()}
    >
      <Flex gap="middle" align="end" wrap>
        <Form.Item label={t('vendors.tools.action')}>
          <Select
            style={{ width: 220 }}
            value={operation}
            onChange={(value: Operation) => {
              run.reset()
              choose(value)
              setSource(undefined)
              setFile(undefined)
            }}
            options={operations.map((value) => ({ value, label: t('vendors.tools.' + value) }))}
          />
        </Form.Item>
        {provider && (
          <Form.Item label={t('vendors.tools.provider')}>
            <Select
              style={{ width: 180 }}
              value={provider}
              onChange={(value) => {
                run.reset()
                setSource(value)
                setFile(undefined)
              }}
              options={providers[operation].map((value) => ({
                value,
                label: value === 'beefulStyles' ? t('vendors.tools.styles') : value.toUpperCase(),
              }))}
            />
          </Form.Item>
        )}
        <Form.Item
          name="id"
          label={t(isProduct ? 'vendors.tools.productId' : 'vendors.tools.vendorId')}
          rules={[
            { required: true, pattern: /^[a-f\d]{24}$/i, message: t('vendors.tools.invalidId') },
          ]}
        >
          {!isProduct && vendors.length ? (
            <Select showSearch optionFilterProp="label" style={{ width: 270 }} options={vendors} />
          ) : (
            <Input autoComplete="off" style={{ width: 270 }} />
          )}
        </Form.Item>
        {query && (
          <Form.Item
            name="filter"
            label={t(
              operation === 'catalog' ? 'vendors.tools.search' : 'vendors.tools.orderNumber',
            )}
            rules={[{ required: operation !== 'catalog', whitespace: true }]}
          >
            <Input maxLength={160} />
          </Form.Item>
        )}
        {operation === 'importCatalog' && (
          <Form.Item
            label={t('vendors.tools.file')}
            extra={t(
              provider === 'beeful' ? 'vendors.tools.styleFile' : 'vendors.tools.productFile',
            )}
          >
            <input
              key={provider}
              type="file"
              accept=".json"
              disabled={run.isPending}
              onChange={(e) => {
                run.reset()
                setFile(e.target.files?.[0])
              }}
            />
          </Form.Item>
        )}
        <Form.Item>
          <Button
            htmlType="submit"
            type="primary"
            loading={run.isPending}
            disabled={operation === 'importCatalog' && !file}
          >
            {t('vendors.tools.' + operation)}
          </Button>
        </Form.Item>
      </Flex>
      {run.error && <Alert type="error" showIcon title={run.error.message} />}
      {run.data?.text && <Alert type="success" showIcon title={run.data.text} />}
      {run.data?.rows && (
        <Table
          size="small"
          dataSource={run.data.rows}
          columns={[
            { title: t('vendors.tools.code'), dataIndex: 'code' },
            { title: t('vendors.tools.name'), dataIndex: 'name' },
          ]}
        />
      )}
    </Form>
  )
}

export function VendorOperations({ vendors }: { vendors: Choice[] }) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const operations = (Object.keys(vendorOperationPermissions) as Operation[]).filter((op) =>
    can(vendorOperationPermissions[op], false, { scopeType: 'global' }),
  )
  if (!operations.length) return null
  const title = t('vendors.tools.title')
  const content = (
    <OperationForm key={operations.join('-')} vendors={vendors} operations={operations} />
  )
  return can('VENDORS:LIST', true, { scopeType: 'global' }) ? (
    <Collapse items={[{ key: 'tools', label: title, children: content }]} />
  ) : (
    <section>
      <Typography.Title level={4}>{title}</Typography.Title>
      {content}
    </section>
  )
}
