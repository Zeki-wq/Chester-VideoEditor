const fs = require('node:fs')
const path = require('node:path')

const RELINK_EXT = new Set([
  'mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'ogv',
  'mp3', 'wav', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'flac', 'opus', 'weba', 'wma',
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif',
])

/**
 * Bir klasördeki medya dosyalarını (en fazla 3 seviye derin) toplar.
 * Relink, dosya adına göre eşleştiği için yol değil ad + boyut döner.
 */
function scanMediaDir(dir, depth = 0, out = [], limit = 4000) {
  if (out.length >= limit || depth > 3) return out
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (out.length >= limit) return out
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.')) continue
      scanMediaDir(full, depth + 1, out, limit)
      continue
    }
    if (!entry.isFile()) continue
    const ext = path.extname(entry.name).slice(1).toLowerCase()
    if (!RELINK_EXT.has(ext)) continue
    let size = 0
    try {
      size = fs.statSync(full).size
    } catch {}
    out.push({ name: entry.name, path: full, size })
  }
  return out
}

module.exports = { scanMediaDir, RELINK_EXT }
