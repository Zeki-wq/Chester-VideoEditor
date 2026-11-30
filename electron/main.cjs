const { app, BrowserWindow, protocol, dialog, ipcMain, shell, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { Readable } = require('node:stream')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'kurgu-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
      corsEnabled: true,
    },
  },
])

const MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
}

async function handleMedia(request) {
  try {
    const url = new URL(request.url)
    const filePath = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    const stat = await fs.promises.stat(filePath)
    const total = stat.size
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
    const range = request.headers.get('range')

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range)
      let start = match && match[1] ? parseInt(match[1], 10) : 0
      let end = match && match[2] ? parseInt(match[2], 10) : total - 1
      if (Number.isNaN(start)) start = 0
      if (Number.isNaN(end) || end >= total) end = total - 1
      if (start > end) start = Math.max(0, end - 1)
      const stream = fs.createReadStream(filePath, { start, end })
      return new Response(Readable.toWeb(stream), {
        status: 206,
        headers: {
          'Content-Type': type,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          ...CORS,
        },
      })
    }

    return new Response(Readable.toWeb(fs.createReadStream(filePath)), {
      status: 200,
      headers: {
        'Content-Type': type,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
        ...CORS,
      },
    })
  } catch (err) {
    return new Response(String(err && err.message), { status: 404, headers: CORS })
  }
}

const writers = new Map()

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize
  const width = Math.min(1520, Math.max(1120, area.width - 40))
  const height = Math.min(960, Math.max(680, area.height - 40))

  const win = new BrowserWindow({
    width,
    height,
    minWidth: 1120,
    minHeight: 680,
    backgroundColor: '#0e0f11',
    title: 'Chester',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  })

  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => win.show())

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    win.loadURL(devUrl)
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.KURGU_SHOT && !app.isPackaged) {
    win.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 2500))
      try {
        const img = await win.webContents.capturePage()
        fs.writeFileSync(process.env.KURGU_SHOT, img.toPNG())
      } catch (err) {
        console.error('Screenshot hatası', err)
      }
      app.quit()
    })
  }

  if (process.env.KURGU_TEST && !app.isPackaged) {
    win.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 1800))
      try {
        const code = fs.readFileSync(process.env.KURGU_TEST, 'utf8')
        const result = await win.webContents.executeJavaScript(code, true)
        console.log('TEST_RESULT', typeof result === 'string' ? result : JSON.stringify(result))
        if (process.env.KURGU_TEST_SHOT) {
          await new Promise((r) => setTimeout(r, 1600))
          const img = await win.webContents.capturePage()
          fs.writeFileSync(process.env.KURGU_TEST_SHOT, img.toPNG())
        }
      } catch (err) {
        console.error('TEST_ERROR', err)
      }
      app.quit()
    })
  }

  return win
}

app.whenReady().then(() => {
  protocol.handle('kurgu-media', handleMedia)

  ipcMain.handle('dialog:open-media', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Medya Seç',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Medya', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] },
        { name: 'Video', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi'] },
        { name: 'Ses', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] },
        { name: 'Görsel', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] },
      ],
    })
    if (res.canceled) return []
    return res.filePaths.map((p) => ({ path: p, name: path.basename(p) }))
  })

  ipcMain.handle('dialog:save-video', async (_e, suggested) => {
    const res = await dialog.showSaveDialog({
      title: 'Videoyu Kaydet',
      defaultPath: suggested || 'chester.mp4',
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    })
    if (res.canceled || !res.filePath) return null
    return res.filePath
  })

  ipcMain.handle('file:begin', async (_e, filePath) => {
    const prev = writers.get(filePath)
    if (prev) {
      writers.delete(filePath)
      try {
        await prev.fh.close()
      } catch {}
    }
    const fh = await fs.promises.open(filePath, 'w')
    writers.set(filePath, { fh, pos: 0 })
    return true
  })

  ipcMain.handle('file:chunk', async (_e, filePath, chunk, position) => {
    const entry = writers.get(filePath)
    if (!entry) return false
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
    const at = Number.isFinite(position) ? Math.max(0, Math.floor(position)) : entry.pos
    await entry.fh.write(buf, 0, buf.length, at)
    entry.pos = Math.max(entry.pos, at + buf.length)
    return true
  })

  ipcMain.handle('file:end', async (_e, filePath) => {
    const entry = writers.get(filePath)
    if (!entry) return false
    writers.delete(filePath)
    try {
      await entry.fh.sync()
    } catch {}
    await entry.fh.close()
    return true
  })

  ipcMain.handle('file:abort', async (_e, filePath) => {
    const entry = writers.get(filePath)
    if (entry) {
      writers.delete(filePath)
      try {
        await entry.fh.close()
      } catch {}
    }
    try {
      await fs.promises.unlink(filePath)
    } catch {}
    return true
  })

  ipcMain.handle('project:save', async (_e, json) => {
    const res = await dialog.showSaveDialog({
      title: 'Projeyi Kaydet',
      defaultPath: 'proje.chester',
      filters: [{ name: 'Chester Projesi', extensions: ['chester'] }],
    })
    if (res.canceled || !res.filePath) return null
    await fs.promises.writeFile(res.filePath, json, 'utf8')
    return res.filePath
  })

  ipcMain.handle('project:open', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Proje Aç',
      properties: ['openFile'],
      filters: [{ name: 'Chester Projesi', extensions: ['chester', 'kurgu', 'json'] }],
    })
    if (res.canceled || !res.filePaths[0]) return null
    const data = await fs.promises.readFile(res.filePaths[0], 'utf8')
    return { path: res.filePaths[0], data }
  })

  ipcMain.handle('shell:show', async (_e, filePath) => {
    shell.showItemInFolder(filePath)
  })

  ipcMain.handle('app:version', () => app.getVersion())

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
