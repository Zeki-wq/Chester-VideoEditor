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
  writeStart: (p) => ipcRenderer.invoke('file:begin', p),
  writeChunk: (p, chunk, position) => ipcRenderer.invoke('file:chunk', p, chunk, position),
  writeEnd: (p) => ipcRenderer.invoke('file:end', p),
  writeAbort: (p) => ipcRenderer.invoke('file:abort', p),
  saveProject: (json) => ipcRenderer.invoke('project:save', json),
  openProject: () => ipcRenderer.invoke('project:open'),
  showInFolder: (p) => ipcRenderer.invoke('shell:show', p),
  version: () => ipcRenderer.invoke('app:version'),
})
