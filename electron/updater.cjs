const { app, ipcMain, shell } = require('electron')
const { autoUpdater } = require('electron-updater')

const GITHUB_OWNER = 'Zeki-wq'
const GITHUB_REPO = 'Chester-VideoEditor'
const GITHUB_LATEST_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000

let state = {
  status: app.isPackaged ? 'idle' : 'dev',
  version: '',
  currentVersion: app.getVersion(),
  releaseNotes: '',
  releaseUrl: '',
  downloadUrl: '',
  lastCheckedAt: 0,
  progress: 0,
  error: '',
}

let getWindow = () => null
let wired = false

function broadcast(patch) {
  state = { ...state, ...patch }
  const win = getWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send('update:status', state)
  }
}

function normalizeNotes(notes) {
  if (!notes) return ''
  if (typeof notes === 'string') return notes.replace(/<[^>]+>/g, '').trim()
  if (Array.isArray(notes)) {
    return notes
      .map((n) => (typeof n === 'string' ? n : `${n.version || ''}: ${String(n.note || '').replace(/<[^>]+>/g, '')}`))
      .join('\n')
      .trim()
  }
  return ''
}

function parseVersion(v) {
  return String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0)
}

function isNewerVersion(remote, current) {
  const a = parseVersion(remote)
  const b = parseVersion(current)
  const len = Math.max(a.length, b.length, 3)
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0
    const bv = b[i] || 0
    if (av > bv) return true
    if (av < bv) return false
  }
  return false
}

async function checkGithubReleaseFallback() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const res = await fetch(GITHUB_LATEST_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Chester/${app.getVersion()}`,
      },
      signal: controller.signal,
    })
    if (!res.ok) {
      if (res.status === 404) {
        broadcast({
          status: 'not-available',
          version: app.getVersion(),
          releaseNotes: '',
          releaseUrl: '',
          downloadUrl: '',
          lastCheckedAt: Date.now(),
          error: '',
        })
        return { ok: true, state }
      }
      throw new Error(`GitHub yanıtı: ${res.status}`)
    }
    const data = await res.json()
    const tag = String(data?.tag_name || data?.name || '').replace(/^v/i, '').trim()
    const notes = normalizeNotes(data?.body || '')
    const releaseUrl = typeof data?.html_url === 'string' ? data.html_url : `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`
    const assets = Array.isArray(data?.assets) ? data.assets : []
    const winAsset = assets.find((a) => typeof a?.name === 'string' && /\.exe$/i.test(a.name))
    const downloadUrl = typeof winAsset?.browser_download_url === 'string' ? winAsset.browser_download_url : ''
    const current = app.getVersion()

    if (tag && isNewerVersion(tag, current)) {
      broadcast({
        status: 'available',
        version: tag,
        releaseNotes: notes,
        releaseUrl,
        downloadUrl,
        lastCheckedAt: Date.now(),
        progress: 0,
        error: '',
      })
    } else {
      broadcast({
        status: 'not-available',
        version: tag || current,
        releaseNotes: '',
        releaseUrl,
        downloadUrl: '',
        lastCheckedAt: Date.now(),
        progress: 0,
        error: '',
      })
    }
    return { ok: true, state }
  } catch (err) {
    const msg = err?.name === 'AbortError' ? 'Bağlantı zaman aşımına uğradı' : err?.message ? String(err.message) : 'Güncelleme kontrolü başarısız'
    broadcast({ status: 'error', error: msg, lastCheckedAt: Date.now() })
    return { ok: false, reason: 'error', state }
  } finally {
    clearTimeout(timer)
  }
}

function setupUpdater(windowGetter) {
  getWindow = typeof windowGetter === 'function' ? windowGetter : () => windowGetter
  if (wired) return
  wired = true

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    broadcast({ status: 'checking', error: '', progress: 0 })
  })

  autoUpdater.on('update-available', (info) => {
    broadcast({
      status: 'available',
      version: info?.version || '',
      releaseNotes: normalizeNotes(info?.releaseNotes),
      releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
      downloadUrl: '',
      lastCheckedAt: Date.now(),
      progress: 0,
      error: '',
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    broadcast({
      status: 'not-available',
      version: info?.version || app.getVersion(),
      releaseNotes: '',
      downloadUrl: '',
      lastCheckedAt: Date.now(),
      progress: 0,
      error: '',
    })
  })

  autoUpdater.on('download-progress', (prog) => {
    broadcast({
      status: 'downloading',
      progress: Math.max(0, Math.min(100, Math.round(prog?.percent ?? 0))),
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    broadcast({
      status: 'downloaded',
      version: info?.version || state.version,
      progress: 100,
      error: '',
    })
  })

  autoUpdater.on('error', (err) => {
    broadcast({
      status: 'error',
      error: err?.message ? String(err.message) : 'Güncelleme denetlenemedi',
    })
  })

  ipcMain.handle('update:state', () => state)

  ipcMain.handle('update:check', async () => {
    broadcast({ status: 'checking', error: '', progress: 0 })
    if (!app.isPackaged) {
      return checkGithubReleaseFallback()
    }
    try {
      await autoUpdater.checkForUpdates()
      return { ok: true, state }
    } catch {
      return checkGithubReleaseFallback()
    }
  })

  ipcMain.handle('update:download', async () => {
    if (!app.isPackaged || state.downloadUrl) {
      const target = state.downloadUrl || state.releaseUrl || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`
      await shell.openExternal(target)
      return { ok: true, state }
    }
    try {
      broadcast({ status: 'downloading', progress: 0, error: '' })
      await autoUpdater.downloadUpdate()
      return { ok: true, state }
    } catch (err) {
      if (state.releaseUrl) {
        await shell.openExternal(state.releaseUrl)
        return { ok: true, state }
      }
      broadcast({
        status: 'error',
        error: err?.message ? String(err.message) : 'İndirme başarısız',
      })
      return { ok: false, reason: 'error', state }
    }
  })

  ipcMain.handle('update:open-release', async () => {
    const target = state.releaseUrl || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`
    await shell.openExternal(target)
    return true
  })

  ipcMain.handle('update:install', () => {
    if (!app.isPackaged) return false
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true)
    })
    return true
  })

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => checkGithubReleaseFallback())
    }, 6000)
    setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {})
    }, CHECK_INTERVAL_MS)
  }
}

function getUpdateState() {
  return state
}

module.exports = { setupUpdater, getUpdateState }
