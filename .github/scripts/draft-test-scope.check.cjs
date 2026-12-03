const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('./draft-test-scope.cjs');

test('targets only ordinary feature and test source edits', () => {
  assert.equal(classify([['M', 'src/features/portal/reports/Report.tsx'], ['A', 'src/test/portal/reports/Report.test.tsx']]), 'targeted');
});
test('fails closed for deletions, shared code, configuration and unknown files', () => {
  for (const change of [['D', 'src/features/order/a.tsx'], ['M', 'src/shared/ui/a.tsx'], ['M', 'src/test/setup.ts'], ['M', 'package-lock.json'], ['M', 'vite.config.ts'], ['M', '.github/workflows/quality-gate.yml'], ['M', 'README.md']]) {
    assert.equal(classify([change]), 'full');
  }
  assert.equal(classify([]), 'full');
});
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

test('classifies a real committed git diff and fails closed on an invalid base', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-draft-scope-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const run = (base) => execFileSync(process.execPath, [join(__dirname, 'draft-test-scope.cjs'), base], { cwd: dir, encoding: 'utf8' });
  try {
    git('init', '-q'); git('config', 'user.name', 'CI test'); git('config', 'user.email', 'ci@example.invalid');
    mkdirSync(join(dir, 'src', 'features', 'reports'), { recursive: true });
    writeFileSync(join(dir, 'src', 'features', 'reports', 'a.ts'), 'export const value = 1;');
    git('add', '.'); git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD');
    writeFileSync(join(dir, 'src', 'features', 'reports', 'a.ts'), 'export const value = 2;');
    git('add', '.'); git('commit', '-qm', 'change');
    assert.equal(run(base), 'targeted');
    assert.equal(run('invalid'), 'full');
    git('rm', '-q', 'src/features/reports/a.ts'); git('commit', '-qm', 'delete');
    assert.equal(run(base), 'full');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
