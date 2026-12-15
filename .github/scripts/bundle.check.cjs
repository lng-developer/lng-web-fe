const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomBytes } = require('node:crypto')
const { spawnSync } = require('node:child_process')

test('bundle growth warns only above 30 KB, hard limits still block', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-budget-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const asset = (name, kb) => writeFileSync(join(dir, name), randomBytes(1024 * kb))
  const run = (base) =>
    spawnSync(
      process.execPath,
      [
        'scripts/performance/bundle-report.mjs',
        '--dir',
        dir,
        '--json',
        ...(base == null ? [] : ['--base-kb', String(base)]),
      ],
      { encoding: 'utf8' },
    )
  asset('app-test.js', 100)
  asset('lazy.js', 1300)
  const ok = run()
  assert.equal(ok.status, 0, ok.stderr)
  const size = JSON.parse(ok.stdout).totalGzipKb
  assert.doesNotMatch(run(size - 30).stderr, /::warning/)
  const warn = run(size - 30.1)
  assert.equal(warn.status, 0)
  assert.match(warn.stderr, /::warning/)
  asset('lazy.js', 1450)
  assert.match(run().stderr, /exceeds 1500 KB/)
  asset('app-test.js', 405)
  asset('lazy.js', 310)
  writeFileSync(join(dir, 'index.html'), '<link rel="modulepreload" href="/assets/lazy.js">')
  const failed = run()
  assert.match(failed.stderr, /exceeds 400 KB/)
  assert.match(failed.stderr, /exceeds 705 KB/)
})
