const { app, ipcMain } = require('electron')
const { autoUpdater } = require('electron-updater')

let state = {
  status: app.isPackaged ? 'idle' : 'dev',
  version: '',
  currentVersion: app.getVersion(),
  releaseNotes: '',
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
      progress: 0,
      error: '',
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    broadcast({
      status: 'not-available',
      version: info?.version || app.getVersion(),
      releaseNotes: '',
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
    if (!app.isPackaged) {
      broadcast({ status: 'dev', error: '' })
      return { ok: false, reason: 'dev', state }
    }
    try {
      broadcast({ status: 'checking', error: '' })
      await autoUpdater.checkForUpdates()
      return { ok: true, state }
    } catch (err) {
      broadcast({
        status: 'error',
        error: err?.message ? String(err.message) : 'Güncelleme kontrolü başarısız',
      })
      return { ok: false, reason: 'error', state }
    }
  })

  ipcMain.handle('update:download', async () => {
    if (!app.isPackaged) return { ok: false, reason: 'dev', state }
    try {
      broadcast({ status: 'downloading', progress: 0, error: '' })
      await autoUpdater.downloadUpdate()
      return { ok: true, state }
    } catch (err) {
      broadcast({
        status: 'error',
        error: err?.message ? String(err.message) : 'İndirme başarısız',
      })
      return { ok: false, reason: 'error', state }
    }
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
      autoUpdater.checkForUpdates().catch(() => {})
    }, 8000)
  }
}

function getUpdateState() {
  return state
}

module.exports = { setupUpdater, getUpdateState }
