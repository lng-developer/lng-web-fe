/* global console, process */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const LIMITS = {
  entryGzipKb: 400,
  initialGzipKb: 705,
  totalGzipKb: 1500,
}

const args = process.argv.slice(2)
const json = args.includes('--json')
const directoryIndex = args.indexOf('--dir')
if (directoryIndex !== -1 && !args[directoryIndex + 1]) {
  throw new Error('Missing value for --dir')
}
const directory = resolve(directoryIndex === -1 ? 'dist' : args[directoryIndex + 1])

const assetsDirectory = existsSync(resolve(directory, 'assets'))
  ? resolve(directory, 'assets')
  : directory
const indexPath = resolve(directory, 'index.html')
const html = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : ''
const referencedEntry = html.match(/<script\b[^>]*\bsrc=["']\/assets\/([^"']+\.js)["']/i)?.[1]
const preloaded = Array.from(
  html.matchAll(
    /<link\b(?=[^>]*\brel=["']modulepreload["'])[^>]*\bhref=["']\/assets\/([^"']+\.js)["']/gi,
  ),
  (match) => match[1],
)

const files = readdirSync(assetsDirectory)
  .map((name) => ({ name, path: resolve(assetsDirectory, name) }))
  .filter(({ path }) => statSync(path).isFile())
  .map(({ name, path }) => {
    const content = readFileSync(path)
    return {
      name,
      rawKb: Number((content.length / 1024).toFixed(1)),
      gzipKb: Number((gzipSync(content, { level: 9 }).length / 1024).toFixed(1)),
    }
  })

const entry = referencedEntry
  ? files.find(({ name }) => name === referencedEntry)
  : files.find(({ name }) => /^(?:index|app)-.*\.js$/.test(name))
if (!entry) throw new Error(`No JavaScript entry found in ${assetsDirectory}`)

const initialAssets = new Set([entry.name, ...preloaded])
const initialGzipKb = Number(
  files
    .filter(({ name }) => initialAssets.has(name))
    .reduce((total, file) => total + file.gzipKb, 0)
    .toFixed(1),
)
const totalGzipKb = Number(files.reduce((total, file) => total + file.gzipKb, 0).toFixed(1))
const baseIndex = args.indexOf('--base-kb')
if (baseIndex !== -1) {
  const base = Number(args[baseIndex + 1])
  if (!Number.isFinite(base) || base <= 0) throw new Error('Invalid --base-kb')
  const growth = Number((totalGzipKb - base).toFixed(1))
  if (growth > 30)
    console.warn(
      `::warning title=Bundle growth::Total gzip grew by ${growth} KB (${base} to ${totalGzipKb} KB)`,
    )
}
const failures = [
  entry.gzipKb > LIMITS.entryGzipKb &&
    `Entry gzip bundle exceeds ${LIMITS.entryGzipKb} KB (${entry.gzipKb} KB)`,
  initialGzipKb > LIMITS.initialGzipKb &&
    `Initial gzip bundle exceeds ${LIMITS.initialGzipKb} KB (${initialGzipKb} KB)`,
  totalGzipKb > LIMITS.totalGzipKb &&
    `Total gzip bundle exceeds ${LIMITS.totalGzipKb} KB (${totalGzipKb} KB)`,
].filter(Boolean)

const report = {
  assetCount: files.length,
  initialGzipKb,
  totalGzipKb,
  entry,
  largestAssets: [...files].sort((left, right) => right.gzipKb - left.gzipKb).slice(0, 5),
  budgetPassed: failures.length === 0,
}

if (json) {
  process.stdout.write(`${JSON.stringify(report)}\n`)
} else {
  console.table(report.largestAssets)
  console.log(
    `Assets: ${report.assetCount}; total gzip: ${report.totalGzipKb} KB; initial gzip: ${initialGzipKb} KB; entry gzip: ${entry.gzipKb} KB`,
  )
}

if (failures.length) throw new Error(failures.join('\n'))
