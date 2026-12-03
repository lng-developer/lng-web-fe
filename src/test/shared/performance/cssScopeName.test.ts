import { describe, expect, it } from 'vitest'
import type { UserConfigFn } from 'vite'

import viteConfig from '../../../../vite.config'

describe('CSS module production names', () => {
  it('keeps names readable, stable and scoped to their file', async () => {
    const config = await (viteConfig as UserConfigFn)({
      command: 'build',
      mode: 'development',
      isSsrBuild: false,
      isPreview: false,
    })
    const modules = config.css?.modules
    const generate = modules && modules.generateScopedName
    if (typeof generate !== 'function') throw new Error('Missing CSS module name generator')

    const first = generate('metricValue', '/app/reports/one.module.scss', '')
    expect(first).toMatch(/^_metricValue_[A-Za-z0-9_-]{8}$/)
    expect(generate('metricValue', '/app/reports/one.module.scss', '')).toBe(first)
    expect(generate('metricValue', '/app/reports/two.module.scss', '')).not.toBe(first)
    expect(generate('metricLabel', '/app/reports/one.module.scss', '')).not.toBe(first)
  })
})
