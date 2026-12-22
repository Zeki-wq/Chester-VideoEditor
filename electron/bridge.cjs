const { app, ipcMain } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')

let server = null
let activePort = 0
let activeToken = ''
let getWindow = () => null
let wired = false
const pending = new Map()

function bridgeFilePath() {
  if (process.env.CHESTER_BRIDGE_PATH) {
    return path.resolve(process.env.CHESTER_BRIDGE_PATH)
  }
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'Chester', 'bridge.json')
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Chester', 'bridge.json')
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Chester', 'bridge.json')
}

function bridgeSettingsPath() {
  return path.join(app.getPath('userData'), 'ai-bridge-settings.json')
}

function readAutoStartPref() {
  try {
    if (!fs.existsSync(bridgeSettingsPath())) return true
    const raw = JSON.parse(fs.readFileSync(bridgeSettingsPath(), 'utf8'))
    return raw?.enabled !== false
  } catch {
    return true
  }
}

function writeAutoStartPref(enabled) {
  try {
    const p = bridgeSettingsPath()
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, JSON.stringify({ enabled: !!enabled }, null, 2), 'utf8')
  } catch {}
}

function mcpScriptPath() {
  let p = path.join(__dirname, '..', 'mcp', 'chester-mcp.mjs')
  if (app.isPackaged) {
    p = p.replace('app.asar', 'app.asar.unpacked')
  }
  return p
}

let cachedNodeBin = undefined
function resolveNodeCommand() {
  if (cachedNodeBin !== undefined) return cachedNodeBin
  const candidates = process.platform === 'win32' ? ['node.exe', 'node'] : ['node']
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore', timeout: 2500 })
      cachedNodeBin = bin
      return bin
    } catch {}
  }
  cachedNodeBin = ''
  return ''
}

function resolveMcpSpawnSpec() {
  const script = mcpScriptPath()
  const nodeBin = resolveNodeCommand()
  const bridgeFile = bridgeFilePath()
  if (nodeBin) {
    return {
      command: nodeBin === 'node.exe' ? 'node' : nodeBin,
      args: [script],
      env: { CHESTER_BRIDGE_PATH: bridgeFile },
      usesElectronNode: false,
    }
  }
  return {
    command: process.execPath,
    args: [script],
    env: { ELECTRON_RUN_AS_NODE: '1', CHESTER_BRIDGE_PATH: bridgeFile },
    usesElectronNode: true,
  }
}

function clientConfigPaths() {
  const home = os.homedir()
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  return {
    'claude-desktop':
      process.platform === 'win32'
        ? path.join(appData, 'Claude', 'claude_desktop_config.json')
        : process.platform === 'darwin'
          ? path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
          : path.join(xdg, 'Claude', 'claude_desktop_config.json'),
    cursor: path.join(home, '.cursor', 'mcp.json'),
    windsurf: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'),
    antigravity: path.join(home, '.gemini', 'antigravity', 'mcp_config.json'),
    codex: path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'config.toml'),
    opencode: path.join(xdg, 'opencode', 'opencode.json'),
  }
}

function infoPayload() {
  const spec = resolveMcpSpawnSpec()
  const paths = clientConfigPaths()
  const installedClients = {}
  for (const [id, filePath] of Object.entries(paths)) {
    try {
      if (!fs.existsSync(filePath)) {
        installedClients[id] = false
        continue
      }
      const txt = fs.readFileSync(filePath, 'utf8')
      installedClients[id] = txt.includes('"chester"') || txt.includes('[mcp_servers.chester]')
    } catch {
      installedClients[id] = false
    }
  }
  return {
    enabled: !!server,
    port: activePort,
    url: server ? `http://127.0.0.1:${activePort}` : '',
    bridgePath: bridgeFilePath(),
    mcpScriptPath: mcpScriptPath(),
    nodeAvailable: !!resolveNodeCommand(),
    spawnCommand: spec.command,
    spawnArgs: spec.args,
    spawnEnv: spec.env,
    installedClients,
  }
}

function removeBridgeFile() {
  const file = bridgeFilePath()
  try {
    if (!fs.existsSync(file)) return
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!raw || raw.pid === process.pid) {
      fs.unlinkSync(file)
    }
  } catch {
    try {
      fs.unlinkSync(file)
    } catch {}
  }
}

function safeEqualToken(authHeader, expectedToken) {
  if (typeof authHeader !== 'string' || !expectedToken) return false
  const prefix = 'Bearer '
  if (!authHeader.startsWith(prefix)) return false
  const got = authHeader.slice(prefix.length).trim()
  const a = Buffer.from(got, 'utf8')
  const b = Buffer.from(expectedToken, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

function invokeRenderer(method, params) {
  const win = getWindow()
  if (!win || win.isDestroyed()) {
    return Promise.reject(new Error('Chester penceresi açık değil'))
  }
  const id = crypto.randomUUID()
  const timeoutMs = method === 'export_project' ? 600_000 : 60_000
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`Komut zaman aşımına uğradı: ${method}`))
    }, timeoutMs)
    pending.set(id, { resolve, reject, timer })
    win.webContents.send('ai:invoke', { id, method, params: params ?? {} })
  })
}

async function enableBridge(persist = true) {
  if (persist) writeAutoStartPref(true)
  if (server) return infoPayload()
  const token = crypto.randomBytes(32).toString('hex')
  const srv = http.createServer((req, res) => {
    if (!safeEqualToken(req.headers.authorization, activeToken)) {
      sendJson(res, 401, { ok: false, error: 'Yetkisiz istek (geçersiz Bearer token)' })
      return
    }
    const url = req.url || '/'
    if (req.method === 'GET' && url === '/health') {
      const win = getWindow()
      sendJson(res, 200, {
        ok: true,
        pid: process.pid,
        version: app.getVersion(),
        rendererReady: !!(win && !win.isDestroyed() && !win.webContents.isLoading()),
      })
      return
    }
    if (req.method === 'POST' && url === '/rpc') {
      const chunks = []
      let total = 0
      let tooBig = false
      req.on('data', (c) => {
        total += c.length
        if (total > 4 * 1024 * 1024) {
          tooBig = true
          req.destroy()
          return
        }
        chunks.push(c)
      })
      req.on('end', async () => {
        if (tooBig) {
          sendJson(res, 413, { ok: false, error: 'İstek boyutu çok büyük' })
          return
        }
        try {
          const raw = Buffer.concat(chunks).toString('utf8')
          const payload = raw ? JSON.parse(raw) : {}
          const method = typeof payload.method === 'string' ? payload.method : ''
          if (!method) {
            sendJson(res, 400, { ok: false, error: 'method alanı gerekli' })
            return
          }
          const result = await invokeRenderer(method, payload.params)
          sendJson(res, 200, { ok: true, result })
        } catch (err) {
          sendJson(res, 200, {
            ok: false,
            error: err && err.message ? String(err.message) : 'Komut çalıştırılamadı',
          })
        }
      })
      return
    }
    sendJson(res, 404, { ok: false, error: 'Bulunamadı' })
  })

  await new Promise((resolve, reject) => {
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      srv.removeListener('error', reject)
      resolve()
    })
  })

  const addr = srv.address()
  activePort = addr && typeof addr === 'object' ? addr.port : 0
  activeToken = token
  server = srv

  const file = bridgeFilePath()
  await fs.promises.mkdir(path.dirname(file), { recursive: true })
  const meta = {
    url: `http://127.0.0.1:${activePort}`,
    port: activePort,
    token: activeToken,
    pid: process.pid,
    version: app.getVersion(),
    startedAt: new Date().toISOString(),
  }
  await fs.promises.writeFile(file, JSON.stringify(meta, null, 2), { encoding: 'utf8', mode: 0o600 })
  return infoPayload()
}

async function disableBridge(persist = true) {
  if (persist) writeAutoStartPref(false)
  for (const [id, entry] of pending.entries()) {
    clearTimeout(entry.timer)
    entry.reject(new Error('AI Köprüsü kapatıldı'))
    pending.delete(id)
  }
  if (server) {
    const srv = server
    server = null
    activePort = 0
    activeToken = ''
    await new Promise((resolve) => srv.close(() => resolve()))
  }
  removeBridgeFile()
  return infoPayload()
}

function mergeJsonConfig(filePath, mutator) {
  let obj = {}
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf8').trim()
    if (raw) {
      fs.copyFileSync(filePath, `${filePath}.bak`)
      obj = JSON.parse(raw)
    }
  }
  mutator(obj)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8')
}

function upsertCodexToml(filePath, spec) {
  let content = ''
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, 'utf8')
    fs.copyFileSync(filePath, `${filePath}.bak`)
  }
  const envEntries = Object.entries(spec.env || {})
    .map(([k, v]) => `${k} = ${JSON.stringify(v)}`)
    .join(', ')
  const block = [
    '[mcp_servers.chester]',
    `command = ${JSON.stringify(spec.command)}`,
    `args = ${JSON.stringify(spec.args)}`,
    ...(envEntries ? [`env = { ${envEntries} }`] : []),
    '',
  ].join('\n')

  if (/^\[mcp_servers\.chester\]/m.test(content)) {
    content = content.replace(/^\[mcp_servers\.chester\][\s\S]*?(?=^\[|(?![\s\S]))/m, block)
  } else {
    content = (content ? content.trimEnd() + '\n\n' : '') + block
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content, 'utf8')
}

async function installClientConfig(target) {
  if (!server) await enableBridge(true)
  const spec = resolveMcpSpawnSpec()
  const paths = clientConfigPaths()
  const targets =
    target === 'all'
      ? ['claude-desktop', 'cursor', 'windsurf', 'antigravity', 'codex', 'opencode']
      : [target]
  const updated = []

  for (const id of targets) {
    const filePath = paths[id]
    if (!filePath) continue
    if (id === 'codex') {
      upsertCodexToml(filePath, spec)
      updated.push({ client: id, path: filePath })
    } else if (id === 'opencode') {
      mergeJsonConfig(filePath, (obj) => {
        if (!obj.$schema) obj.$schema = 'https://opencode.ai/config.json'
        obj.mcp = obj.mcp || {}
        obj.mcp.chester = {
          type: 'local',
          command: [spec.command, ...spec.args],
          environment: spec.env,
          enabled: true,
        }
      })
      updated.push({ client: id, path: filePath })
    } else {
      mergeJsonConfig(filePath, (obj) => {
        obj.mcpServers = obj.mcpServers || {}
        obj.mcpServers.chester = {
          command: spec.command,
          args: spec.args,
          env: spec.env,
        }
      })
      updated.push({ client: id, path: filePath })
    }
  }

  return { ok: true, updated, info: infoPayload() }
}

async function testBridgeConnection() {
  if (!server) await enableBridge(true)
  const t0 = Date.now()
  const file = bridgeFilePath()
  if (!fs.existsSync(file)) throw new Error(`bridge.json bulunamadı: ${file}`)
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
  const healthRes = await fetch(`${cfg.url}/health`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
  })
  const health = await healthRes.json()
  if (!healthRes.ok || !health?.ok) {
    throw new Error(health?.error || `Sağlık kontrolü başarısız (${healthRes.status})`)
  }
  const project = await invokeRenderer('get_project_state', {})
  return {
    ok: true,
    latencyMs: Date.now() - t0,
    url: cfg.url,
    bridgePath: file,
    projectName: project?.name || 'Proje',
    clipCount: Array.isArray(project?.clips) ? project.clips.length : 0,
    info: infoPayload(),
  }
}

function setupAIBridge(windowGetter) {
  getWindow = typeof windowGetter === 'function' ? windowGetter : () => windowGetter
  if (wired) return
  wired = true

  ipcMain.on('ai:result', (_e, payload) => {
    if (!payload || typeof payload.id !== 'string') return
    const entry = pending.get(payload.id)
    if (!entry) return
    pending.delete(payload.id)
    clearTimeout(entry.timer)
    if (payload.ok) entry.resolve(payload.result)
    else entry.reject(new Error(payload.error || 'Bilinmeyen hata'))
  })

  ipcMain.handle('ai:info', () => infoPayload())
  ipcMain.handle('ai:enable', () => enableBridge(true))
  ipcMain.handle('ai:disable', () => disableBridge(true))
  ipcMain.handle('ai:install-client', (_e, target) => installClientConfig(String(target || '')))
  ipcMain.handle('ai:test-bridge', () => testBridgeConnection())

  app.on('will-quit', () => {
    removeBridgeFile()
  })

  if (readAutoStartPref()) {
    void enableBridge(false).catch(() => {})
  }
}

module.exports = { setupAIBridge }
