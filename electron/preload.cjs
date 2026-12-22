const { contextBridge, ipcRenderer, webUtils } = require('electron')
const path = require('node:path')

const bundleDir = path.join(__dirname, '..', 'dist')

contextBridge.exposeInMainWorld('kurgu', {
  isDesktop: true,
  platform: process.platform,
  mediaUrl: (filePath) => 'kurgu-media://local/' + encodeURIComponent(filePath),
  bundledMediaUrl: (rel) => 'kurgu-media://local/' + encodeURIComponent(path.join(bundleDir, rel)),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },
  openMedia: () => ipcRenderer.invoke('dialog:open-media'),
  chooseSavePath: (name) => ipcRenderer.invoke('dialog:save-video', name),
  chooseExportPath: (name, kind) => ipcRenderer.invoke('dialog:save-export', name, kind),
  relinkFolder: () => ipcRenderer.invoke('media:relink-folder'),
  createProxy: (sourcePath) => ipcRenderer.invoke('media:create-proxy', sourcePath),
  whisperAvailable: () => ipcRenderer.invoke('captions:whisper-available'),
  transcribeCaptions: (opts) => ipcRenderer.invoke('captions:transcribe', opts),
  writeFileBuffer: (p, data) => ipcRenderer.invoke('file:write-buffer', p, data),
  ffmpegAvailable: () => ipcRenderer.invoke('export:ffmpeg-available'),
  ffmpegStart: (opts) => ipcRenderer.invoke('export:ffmpeg-start', opts),
  ffmpegFrame: (id, data) => ipcRenderer.invoke('export:frame', id, data),
  ffmpegFinish: (id) => ipcRenderer.invoke('export:ffmpeg-finish', id),
  ffmpegCancel: (id) => ipcRenderer.invoke('export:ffmpeg-cancel', id),
  writeStart: (p) => ipcRenderer.invoke('file:begin', p),
  writeChunk: (p, chunk, position) => ipcRenderer.invoke('file:chunk', p, chunk, position),
  writeEnd: (p) => ipcRenderer.invoke('file:end', p),
  writeAbort: (p) => ipcRenderer.invoke('file:abort', p),
  saveProject: (json) => ipcRenderer.invoke('project:save', json),
  collectPackProject: (json) => ipcRenderer.invoke('project:collect-pack', json),
  openProject: () => ipcRenderer.invoke('project:open'),
  readProject: (p) => ipcRenderer.invoke('project:read', p),
  fileStat: (p) => ipcRenderer.invoke('file:stat', p),
  showInFolder: (p) => ipcRenderer.invoke('shell:show', p),
  version: () => ipcRenderer.invoke('app:version'),
  updateState: () => ipcRenderer.invoke('update:state'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateDownload: () => ipcRenderer.invoke('update:download'),
  updateInstall: () => ipcRenderer.invoke('update:install'),
  updateOpenRelease: () => ipcRenderer.invoke('update:open-release'),
  onUpdateStatus: (cb) => {
    const handler = (_e, st) => cb(st)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  },
  aiInfo: () => ipcRenderer.invoke('ai:info'),
  aiEnable: () => ipcRenderer.invoke('ai:enable'),
  aiDisable: () => ipcRenderer.invoke('ai:disable'),
  aiInstallClient: (target) => ipcRenderer.invoke('ai:install-client', target),
  aiTestBridge: () => ipcRenderer.invoke('ai:test-bridge'),
  aiProviderConfig: () => ipcRenderer.invoke('ai:provider-config'),
  aiProviderSave: (config) => ipcRenderer.invoke('ai:provider-save', config),
  aiProviderChat: (input) => ipcRenderer.invoke('ai:provider-chat', input),
  aiProviderTest: () => ipcRenderer.invoke('ai:provider-test'),
  onAiInvoke: (cb) => {
    const handler = (_e, req) => cb(req)
    ipcRenderer.on('ai:invoke', handler)
    return () => ipcRenderer.removeListener('ai:invoke', handler)
  },
  sendAiResult: (payload) => ipcRenderer.send('ai:result', payload),
})
