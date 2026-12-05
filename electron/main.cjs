const { app, BrowserWindow, protocol, dialog, ipcMain, shell, screen, safeStorage } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { Readable } = require('node:stream')
const { scanMediaDir } = require('./relink.cjs')
const { setupUpdater } = require('./updater.cjs')
const { setupAIBridge } = require('./bridge.cjs')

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

/* ── FFmpeg (ProRes / PNG dizisi) ───────────────────────────── */

function ffmpegPath() {
  try {
    let p = require('ffmpeg-static')
    if (typeof p !== 'string' || !p) return null
    if (app.isPackaged) p = p.replace('app.asar', 'app.asar.unpacked')
    return fs.existsSync(p) ? p : null
  } catch {
    return null
  }
}

const ffmpegSessions = new Map()

function aiProviderConfigPath() {
  return path.join(app.getPath('userData'), 'ai-providers.json')
}

function readAiProviderConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(aiProviderConfigPath(), 'utf8'))
    return {
      provider: raw.provider || 'openai',
      model: raw.model || '',
      baseUrl: raw.baseUrl || '',
      hasApiKey: typeof raw.encryptedApiKey === 'string' && raw.encryptedApiKey.length > 0,
    }
  } catch {
    return { provider: 'openai', model: '', baseUrl: '', hasApiKey: false }
  }
}

function readAiProviderSecret() {
  try {
    const raw = JSON.parse(fs.readFileSync(aiProviderConfigPath(), 'utf8'))
    if (!raw.encryptedApiKey || !safeStorage.isEncryptionAvailable()) return ''
    return safeStorage.decryptString(Buffer.from(raw.encryptedApiKey, 'base64'))
  } catch {
    return ''
  }
}

ipcMain.handle('ai:provider-config', () => readAiProviderConfig())

ipcMain.handle('ai:provider-chat', async (_event, input) => {
  const config = readAiProviderConfig()
  const secret = readAiProviderSecret()
  const messages = Array.isArray(input?.messages)
    ? input.messages
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant' || m.role === 'system') && typeof m.content === 'string')
        .slice(-40)
    : []
  if (!messages.length) throw new Error('AI mesajı gerekli')
  if (config.provider !== 'local' && !secret) throw new Error('Önce AI API anahtarını kaydet')
  const model = config.model || (config.provider === 'anthropic' ? 'claude-3-5-haiku-latest' : 'gpt-4.1-mini')
  let url
  let headers = { 'Content-Type': 'application/json' }
  let body
  if (config.provider === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages'
    headers = { ...headers, 'x-api-key': secret, 'anthropic-version': '2023-06-01' }
    const system = messages.find((m) => m.role === 'system')
    body = { model, max_tokens: 2048, ...(system ? { system: system.content } : {}), messages: messages.filter((m) => m.role !== 'system') }
  } else {
    const base = (config.baseUrl || (config.provider === 'local' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1')).replace(/\/$/, '')
    url = `${base}/chat/completions`
    if (secret) headers.Authorization = `Bearer ${secret}`
    body = { model, messages, temperature: 0.2 }
  }
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data?.error?.message || data?.error || `AI isteği başarısız (${response.status})`)
  const text = config.provider === 'anthropic' ? data?.content?.find((part) => part.type === 'text')?.text : data?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw new Error('AI boş yanıt döndürdü')
  return { text, provider: config.provider, model }
})

ipcMain.handle('ai:provider-save', async (_event, input) => {
  if (!input || typeof input !== 'object') throw new Error('AI sağlayıcı ayarı geçersiz')
  const provider = ['openai', 'anthropic', 'local'].includes(input.provider) ? input.provider : 'openai'
  const model = typeof input.model === 'string' ? input.model.trim().slice(0, 160) : ''
  const baseUrl = typeof input.baseUrl === 'string' ? input.baseUrl.trim().slice(0, 500) : ''
  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  const previous = (() => {
    try {
      return JSON.parse(fs.readFileSync(aiProviderConfigPath(), 'utf8'))
    } catch {
      return {}
    }
  })()
  let encryptedApiKey = previous.encryptedApiKey || ''
  if (apiKey) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows güvenli anahtar deposu kullanılamıyor')
    encryptedApiKey = safeStorage.encryptString(apiKey).toString('base64')
  }
  if (input.clearApiKey === true) encryptedApiKey = ''
  await fs.promises.mkdir(path.dirname(aiProviderConfigPath()), { recursive: true })
  await fs.promises.writeFile(
    aiProviderConfigPath(),
    JSON.stringify({ provider, model, baseUrl, encryptedApiKey }, null, 2),
    'utf8',
  )
  return readAiProviderConfig()
})

function buildFfmpegArgs(opts, audioPath) {
  const { outputPath, width, height, fps, format } = opts
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-y',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${width}x${height}`,
    '-r', String(fps),
    '-i', 'pipe:0',
  ]
  if (audioPath && format !== 'pngseq') args.push('-i', audioPath)

  if (format === 'pngseq') {
    args.push('-c:v', 'png', '-pix_fmt', 'rgba', '-start_number', '1', path.join(outputPath, 'frame_%05d.png'))
    return args
  }

  args.push('-map', '0:v:0')
  if (audioPath) {
    args.push('-map', '1:a:0', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-shortest')
  }
  if (format === 'prores4444') {
    args.push('-c:v', 'prores_ks', '-profile:v', '4', '-vendor', 'apl0', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16')
  } else {
    args.push('-c:v', 'prores_ks', '-profile:v', '3', '-vendor', 'apl0', '-pix_fmt', 'yuv422p10le')
  }
  args.push(outputPath)
  return args
}

ipcMain.handle('export:ffmpeg-available', () => !!ffmpegPath())

ipcMain.handle('export:ffmpeg-start', async (_e, opts) => {
  const exe = ffmpegPath()
  if (!exe) throw new Error('FFmpeg bulunamadı (kurulum eksik)')

  let audioPath = null
  if (opts.audioData && opts.format !== 'pngseq') {
    const bytes = Buffer.isBuffer(opts.audioData) ? opts.audioData : Buffer.from(opts.audioData)
    if (bytes.length > 44) {
      audioPath = path.join(os.tmpdir(), `chester-audio-${crypto.randomUUID()}.wav`)
      await fs.promises.writeFile(audioPath, bytes)
    }
  }
  if (opts.format === 'pngseq') {
    await fs.promises.mkdir(opts.outputPath, { recursive: true })
  }

  const args = buildFfmpegArgs(opts, audioPath)
  const child = spawn(exe, args, { stdio: ['pipe', 'ignore', 'pipe'] })
  const id = crypto.randomUUID()
  const session = { child, stderr: '', audioPath, closed: false, opts }
  session.exit = new Promise((resolve) => {
    child.on('error', (err) => {
      session.stderr += `\n${err.message}`
      resolve(-1)
    })
    child.on('close', (code) => resolve(code ?? -1))
  })
  child.stderr.on('data', (d) => {
    session.stderr = (session.stderr + d.toString()).slice(-6000)
  })
  child.stdin.on('error', () => {})
  ffmpegSessions.set(id, session)
  return id
})

ipcMain.handle('export:frame', async (_e, id, data) => {
  const session = ffmpegSessions.get(id)
  if (!session || session.closed) throw new Error('Dışa aktarma oturumu kapandı')
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data)
  if (!buf.length) return false
  try {
    if (!session.child.stdin.write(buf)) await once(session.child.stdin, 'drain')
  } catch (err) {
    throw new Error(session.stderr || err.message)
  }
  return true
})

ipcMain.handle('export:ffmpeg-finish', async (_e, id) => {
  const session = ffmpegSessions.get(id)
  if (!session) return { ok: false, error: 'Oturum bulunamadı' }
  session.closed = true
  try {
    session.child.stdin.end()
  } catch {}
  const code = await session.exit
  ffmpegSessions.delete(id)
  if (session.audioPath) await fs.promises.unlink(session.audioPath).catch(() => {})
  if (code !== 0) return { ok: false, error: session.stderr.trim() || `FFmpeg çıkış kodu ${code}` }
  let size = 0
  try {
    if (session.opts?.format === 'pngseq') {
      const dir = session.opts.outputPath
      for (const name of fs.readdirSync(dir)) {
        if (!name.startsWith('frame_')) continue
        size += fs.statSync(path.join(dir, name)).size
      }
    } else {
      size = fs.statSync(session.opts.outputPath).size
    }
  } catch {}
  return { ok: true, size }
})

ipcMain.handle('export:ffmpeg-cancel', async (_e, id) => {
  const session = ffmpegSessions.get(id)
  if (!session) return true
  session.closed = true
  try {
    session.child.kill('SIGKILL')
  } catch {}
  ffmpegSessions.delete(id)
  if (session.audioPath) await fs.promises.unlink(session.audioPath).catch(() => {})
  return true
})

/* ── Medya yeniden bağlama & Proxy ─────────────────────────── */

function toMediaUrl(filePath) {
  return 'kurgu-media://local/' + encodeURIComponent(filePath)
}

const proxyJobs = new Map()

ipcMain.handle('media:create-proxy', async (_evt, sourcePath) => {
  if (typeof sourcePath !== 'string' || !sourcePath) {
    throw new Error('Geçersiz kaynak dosya yolu')
  }
  const exe = ffmpegPath()
  if (!exe) throw new Error('FFmpeg bulunamadı (kurulum eksik)')

  const stat = await fs.promises.stat(sourcePath)
  const hash = crypto
    .createHash('md5')
    .update(`${sourcePath}|${stat.mtimeMs}|${stat.size}`)
    .digest('hex')

  const proxyDir = path.join(app.getPath('userData'), 'proxies')
  await fs.promises.mkdir(proxyDir, { recursive: true })
  const proxyPath = path.join(proxyDir, `${hash}.mp4`)

  try {
    const existing = await fs.promises.stat(proxyPath)
    if (existing.isFile() && existing.size > 0) {
      return { path: proxyPath, url: toMediaUrl(proxyPath) }
    }
  } catch {}

  const inflight = proxyJobs.get(proxyPath)
  if (inflight) return inflight

  const job = (async () => {
    const tmpPath = path.join(proxyDir, `${hash}.${crypto.randomUUID().slice(0, 8)}.tmp.mp4`)
    const args = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', sourcePath,
      '-vf', 'scale=-2:540',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '24',
      '-g', '15',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '96k',
      '-movflags', '+faststart',
      tmpPath,
    ]

    let stderr = ''
    const code = await new Promise((resolve) => {
      const child = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] })
      child.stderr.on('data', (d) => {
        stderr = (stderr + d.toString()).slice(-6000)
      })
      child.on('error', (err) => {
        stderr += `\n${err.message}`
        resolve(-1)
      })
      child.on('close', (c) => resolve(c ?? -1))
    })

    if (code !== 0) {
      await fs.promises.unlink(tmpPath).catch(() => {})
      throw new Error(stderr.trim() || `Proxy FFmpeg çıkış kodu ${code}`)
    }

    await fs.promises.rename(tmpPath, proxyPath)
    return { path: proxyPath, url: toMediaUrl(proxyPath) }
  })()

  proxyJobs.set(proxyPath, job)
  try {
    return await job
  } finally {
    proxyJobs.delete(proxyPath)
  }
})

ipcMain.handle('media:relink-folder', async () => {
  const res = await dialog.showOpenDialog({
    title: 'Medya klasörünü seç',
    properties: ['openDirectory'],
  })
  if (res.canceled || !res.filePaths[0]) return []
  return scanMediaDir(res.filePaths[0])
})

/* ── Yardımcı dosya yazımı ─────────────────────────────────── */

ipcMain.handle('file:write-buffer', async (_e, filePath, data) => {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data)
  await fs.promises.writeFile(filePath, buf)
  return true
})

let mainWin = null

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
  mainWin = win
  win.on('closed', () => {
    if (mainWin === win) mainWin = null
  })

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

  ipcMain.handle('dialog:save-export', async (_e, suggested, kind) => {
    if (kind === 'pngseq') {
      const res = await dialog.showOpenDialog({
        title: 'PNG dizisi için klasör seç',
        properties: ['openDirectory', 'createDirectory'],
      })
      if (res.canceled || !res.filePaths[0]) return null
      return res.filePaths[0]
    }
    const filters =
      kind === 'wav'
        ? [{ name: 'WAV Ses', extensions: ['wav'] }]
        : kind === 'mov'
          ? [{ name: 'ProRes (MOV)', extensions: ['mov'] }]
          : [{ name: 'MP4 Video', extensions: ['mp4'] }]
    const res = await dialog.showSaveDialog({
      title: kind === 'wav' ? 'Sesi Kaydet' : 'Videoyu Kaydet',
      defaultPath: suggested,
      filters,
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

  ipcMain.handle('project:read', async (_e, filePath) => {
    try {
      if (typeof filePath !== 'string' || !filePath) return null
      const stat = await fs.promises.stat(filePath)
      const data = await fs.promises.readFile(filePath, 'utf8')
      return { path: filePath, data, size: stat.size, mtimeMs: stat.mtimeMs }
    } catch {
      return null
    }
  })

  ipcMain.handle('file:stat', async (_e, filePath) => {
    try {
      const stat = await fs.promises.stat(filePath)
      return { exists: true, size: stat.size, mtimeMs: stat.mtimeMs }
    } catch {
      return { exists: false, size: 0, mtimeMs: 0 }
    }
  })

  ipcMain.handle('app:version', () => app.getVersion())

  createWindow()
  setupUpdater(() => mainWin)
  setupAIBridge(() => mainWin)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
