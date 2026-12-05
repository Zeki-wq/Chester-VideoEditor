const { app, ipcMain } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

let server = null
let activePort = 0
let activeToken = ''
let getWindow = () => null
let wired = false
const pending = new Map()

function bridgeFilePath() {
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'Chester', 'bridge.json')
  }
  return path.join(app.getPath('appData'), 'Chester', 'bridge.json')
}

function bridgeSettingsPath() {
  return path.join(app.getPath('userData'), 'ai-bridge-settings.json')
}

function readAutoStartPref() {
  try {
    const raw = JSON.parse(fs.readFileSync(bridgeSettingsPath(), 'utf8'))
    return !!raw?.enabled
  } catch {
    return false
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

function infoPayload() {
  return {
    enabled: !!server,
    port: activePort,
    url: server ? `http://127.0.0.1:${activePort}` : '',
    bridgePath: bridgeFilePath(),
    mcpScriptPath: mcpScriptPath(),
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
        if (total > 2 * 1024 * 1024) {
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

  app.on('will-quit', () => {
    removeBridgeFile()
  })

  if (readAutoStartPref()) {
    void enableBridge(false).catch(() => {})
  }
}

module.exports = { setupAIBridge }
