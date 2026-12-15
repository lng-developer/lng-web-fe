#!/usr/bin/env bash
set -euo pipefail

# The PR merge commit has the exact base as its first parent. Do not compare
# against a newer develop build or against a manually maintained size.
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
git archive "${1:?base commit required}" | tar -x -C "$base"
if cmp -s package-lock.json "$base/package-lock.json" && cmp -s package.json "$base/package.json"; then
  ln -s "$PWD/node_modules" "$base/node_modules"
else
  (cd "$base" && HUSKY=0 npm ci --prefer-offline --no-audit --no-fund)
fi
(cd "$base" && node_modules/.bin/vite build --mode development --logLevel error)
base_kb=$(node scripts/performance/bundle-report.mjs --dir "$base/dist" --json |
  node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).totalGzipKb')
echo "Base gzip: $base_kb KB"
node scripts/performance/bundle-report.mjs --base-kb "$base_kb"
