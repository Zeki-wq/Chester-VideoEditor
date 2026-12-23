#!/usr/bin/env node
/**
 * Chester Electron UI QA runner.
 *
 * Kullanım:
 *   node scripts/qa/runner.mjs all
 *   node scripts/qa/runner.mjs faz0-interactions --theme=studio --shot
 *   node scripts/qa/runner.mjs faz0-interactions --theme=light --shot=out/light.png
 *
 * Senaryolar `scripts/qa/scenarios/*.js` altında `window.__kurgu` kullanan
 * IIFE script'leridir ve `TEST_RESULT` olarak JSON döndürürler.
 * Dönen JSON içinde `failures: []` varsa boş olması zorunludur.
 */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..', '..')
const scenariosDir = path.join(here, 'scenarios')
const outDir = path.join(here, 'out')
fs.mkdirSync(outDir, { recursive: true })

const argv = process.argv.slice(2)
const flags = new Map()
const names = []
for (const arg of argv) {
  if (arg.startsWith('--')) {
    const [key, ...rest] = arg.slice(2).split('=')
    flags.set(key, rest.length ? rest.join('=') : 'true')
  } else if (arg) {
    names.push(arg)
  }
}

const scenarioFiles = fs
  .readdirSync(scenariosDir)
  .filter((f) => f.endsWith('.js'))
  .sort()
const allNames = scenarioFiles.map((f) => f.replace(/\.js$/, ''))
const selected = names.length && !names.includes('all') ? names : allNames
if (!selected.length) {
  console.error('Senaryo bulunamadı')
  process.exit(1)
}

const themeFlag = flags.get('theme')
const shotFlag = flags.get('shot')
const outFlag = flags.get('out')
let failed = 0

for (const name of selected) {
  const file = path.join(scenariosDir, `${name}.js`)
  if (!fs.existsSync(file)) {
    console.error(`✗ ${name}: senaryo dosyası yok`)
    failed++
    continue
  }
  let src = fs.readFileSync(file, 'utf8')
  const theme = themeFlag || (src.match(/const THEME = '([a-z]+)'/) || [])[1] || 'studio'
  src = src.replaceAll('__THEME__', theme).replace(/const THEME = '[a-z]+'/, `const THEME = '${theme}'`)

  const tempDir = path.join(os.tmpdir(), 'chester-qa')
  fs.mkdirSync(tempDir, { recursive: true })
  const suffix = theme !== 'studio' ? `-${theme}` : ''
  const scriptPath = path.join(tempDir, `${name}${suffix}.js`)
  fs.writeFileSync(scriptPath, src, 'utf8')

  const label = `${name}${suffix}`
  const screenshotPath = shotFlag
    ? path.resolve(shotFlag !== 'true' ? shotFlag : path.join(outDir, `${label}.png`))
    : null
  const env = { ...process.env, KURGU_TEST: scriptPath }
  if (flags.get('width')) env.KURGU_WIDTH = flags.get('width')
  if (flags.get('height')) env.KURGU_HEIGHT = flags.get('height')
  delete env.KURGU_TEST_SHOT
  if (screenshotPath) env.KURGU_TEST_SHOT = screenshotPath

  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  const run = spawnSync(npx, ['electron', '.'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 50 * 1024 * 1024,
  })
  const combined = `${run.stdout || ''}\n${run.stderr || ''}`
  fs.writeFileSync(path.join(outDir, `${label}.log`), combined, 'utf8')

  const line = combined.split(/\r?\n/).find((l) => /^(TEST_RESULT |TEST_ERROR|ERR )/.test(l))
  if (!line || line.startsWith('TEST_ERROR') || line.startsWith('ERR ')) {
    failed++
    console.error(`✗ ${label}: ${line ? line.slice(0, 1600) : 'TEST_RESULT yok'}`)
    continue
  }
  const raw = line.slice('TEST_RESULT '.length)
  let result
  try {
    result = JSON.parse(raw)
  } catch {
    console.error(`✗ ${label}: TEST_RESULT JSON değil: ${raw.slice(0, 400)}`)
    failed++
    continue
  }
  if (outFlag !== 'false') {
    fs.writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(result, null, 2), 'utf8')
  }
  const failures = Array.isArray(result.failures) ? result.failures : []
  if (failures.length) {
    failed++
    console.error(`✗ ${label}: ${failures.length} başarısız assertion`)
    for (const f of failures) console.error(`   - ${f.name}: ${JSON.stringify(f.detail)}`)
  } else {
    console.log(`✓ ${label}${screenshotPath ? ` → ${screenshotPath}` : ''}`)
  }
}

if (failed) {
  console.error(`${failed} senaryo başarısız`)
  process.exit(1)
}
console.log(`${selected.length} senaryo geçti`)
