import type { Asset, Project } from '../types.ts'
import { projectDuration } from '../types.ts'

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0')
}

export function secondsToTimecode(sec: number, fps = 30): string {
  const safeFps = Math.max(1, Math.round(fps || 30))
  const totalFrames = Math.max(0, Math.round(sec * safeFps))
  const frames = totalFrames % safeFps
  const totalSec = Math.floor(totalFrames / safeFps)
  const s = totalSec % 60
  const totalMin = Math.floor(totalSec / 60)
  const m = totalMin % 60
  const h = Math.floor(totalMin / 60)
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}:${pad2(frames)}`
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * CMX 3600 EDL çıktısı — Premiere Pro ve DaVinci Resolve ile uyumlu.
 */
export function exportProjectToEDL(project: Project, assets: Asset[]): string {
  const fps = Math.max(1, Math.round(project.fps || 30))
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const lines: string[] = [
    `TITLE: ${(project.name || 'CHESTER_PROJECT').toUpperCase().slice(0, 64)}`,
    'FCM: NON-DROP FRAME',
    '',
  ]

  const ordered = project.clips
    .filter((c) => c.type === 'video' || c.type === 'audio' || c.type === 'image')
    .slice()
    .sort((a, b) => a.start - b.start)

  let eventIdx = 1
  for (const clip of ordered) {
    const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined
    const num = String(eventIdx).padStart(3, '0')
    const trackCode = clip.type === 'audio' ? 'A' : 'V'
    const reel = (asset?.name || clip.name || 'AX')
      .replace(/\.[^.]+$/, '')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8)
      .padEnd(8, ' ') || 'AX      '

    const srcIn = secondsToTimecode(clip.inPoint, fps)
    const srcOut = secondsToTimecode(clip.inPoint + clip.duration * (clip.speed || 1), fps)
    const recIn = secondsToTimecode(clip.start, fps)
    const recOut = secondsToTimecode(clip.start + clip.duration, fps)

    lines.push(`${num}  ${reel} ${trackCode}     C        ${srcIn} ${srcOut} ${recIn} ${recOut}`)
    if (asset?.name || clip.name) {
      lines.push(`* FROM CLIP NAME: ${asset?.name ?? clip.name}`)
    }
    if (Math.abs((clip.speed || 1) - 1) > 0.005) {
      lines.push(`M2   ${reel} ${((clip.speed || 1) * fps).toFixed(1)} ${srcIn}`)
    }
    lines.push('')
    eventIdx++
  }

  return lines.join('\n')
}

function toRational(sec: number, fps = 30): string {
  const safeFps = Math.max(1, Math.round(fps || 30))
  const frames = Math.max(0, Math.round(sec * safeFps))
  return `${frames}/${safeFps}s`
}

/**
 * FCPXML 1.9 çıktısı — Final Cut Pro ve DaVinci Resolve ile uyumlu.
 */
export function exportProjectToFCPXML(project: Project, assets: Asset[]): string {
  const fps = Math.max(1, Math.round(project.fps || 30))
  const totalDur = projectDuration(project)
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const usedAssets = new Map<string, { id: string; asset: Asset }>()

  let resIdx = 2
  for (const clip of project.clips) {
    if (!clip.assetId || usedAssets.has(clip.assetId)) continue
    const asset = assetMap.get(clip.assetId)
    if (!asset) continue
    usedAssets.set(clip.assetId, { id: `r${resIdx++}`, asset })
  }

  const formatLine = `<format id="r1" name="FFVideoFormat${project.height}p${fps}" frameDuration="1/${fps}s" width="${project.width}" height="${project.height}"/>`
  const assetLines = Array.from(usedAssets.values()).map(({ id, asset }) => {
    const src = asset.path
      ? `file://${encodeURI(asset.path.replace(/\\/g, '/'))}`
      : asset.url || ''
    const dur = toRational(asset.duration || 5, fps)
    return `    <asset id="${id}" name="${escapeXml(asset.name)}" src="${escapeXml(src)}" start="0s" duration="${dur}" hasVideo="${asset.kind !== 'audio' ? '1' : '0'}" hasAudio="${asset.hasAudio ? '1' : '0'}" format="r1"/>`
  })

  const videoClips = project.clips
    .filter((c) => c.type === 'video' || c.type === 'image')
    .slice()
    .sort((a, b) => a.start - b.start)

  const spineLines = videoClips.map((c) => {
    const ref = c.assetId ? usedAssets.get(c.assetId)?.id : undefined
    if (!ref) return ''
    return `            <asset-clip name="${escapeXml(c.name)}" ref="${ref}" offset="${toRational(c.start, fps)}" start="${toRational(c.inPoint, fps)}" duration="${toRational(c.duration, fps)}"/>`
  }).filter(Boolean)

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE fcpxml>',
    '<fcpxml version="1.9">',
    '  <resources>',
    `    ${formatLine}`,
    ...assetLines,
    '  </resources>',
    `  <library>`,
    `    <event name="${escapeXml(project.name || 'Chester')}">`,
    `      <project name="${escapeXml(project.name || 'Chester')}">`,
    `        <sequence format="r1" duration="${toRational(totalDur, fps)}" tcStart="0s" tcFormat="NDF">`,
    '          <spine>',
    ...spineLines,
    '          </spine>',
    '        </sequence>',
    '      </project>',
    '    </event>',
    '  </library>',
    '</fcpxml>',
    '',
  ].join('\n')
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
