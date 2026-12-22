import assert from 'node:assert/strict'
import test from 'node:test'
import { projectContentRange, projectDuration, type Asset, type Clip, type Project } from '../src/types.ts'
import { exportProjectToEDL, exportProjectToFCPXML, secondsToTimecode } from '../src/lib/interchange.ts'
import { formatYouTubeChapters } from '../src/lib/brandKit.ts'
import relinkPkg from '../electron/relink.cjs'

const { RELINK_EXT } = relinkPkg

function makeProject(clips: Partial<Clip>[]): Project {
  return {
    name: 'Test',
    width: 1920,
    height: 1080,
    fps: 30,
    background: '#000000',
    masterVolume: 1,
    tracks: [
      { id: 'trk_v1', type: 'video', name: 'Video 1', muted: false, hidden: false, locked: false },
      { id: 'trk_a1', type: 'audio', name: 'Ses 1', muted: false, hidden: false, locked: false },
    ],
    clips: clips.map((c, i) => ({
      id: c.id ?? `c${i}`,
      trackId: c.trackId ?? 'trk_v1',
      type: c.type ?? 'video',
      assetId: c.assetId,
      name: c.name ?? `Clip ${i}`,
      start: c.start ?? 0,
      duration: c.duration ?? 5,
      inPoint: c.inPoint ?? 0,
      speed: c.speed ?? 1,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      flipH: false,
      flipV: false,
      filterId: 'none',
      filterAmount: 1,
      fadeIn: 0,
      fadeOut: 0,
      volume: 1,
      audioFadeIn: 0,
      audioFadeOut: 0,
      muted: false,
      transitionIn: { kind: 'none', duration: 0 },
      transitionOut: { kind: 'none', duration: 0 },
      adjust: {
        brightness: 1,
        contrast: 1,
        saturation: 1,
        exposure: 0,
        highlights: 0,
        shadows: 0,
        whites: 0,
        blacks: 0,
        temperature: 0,
        tint: 0,
        sharpness: 0,
        vignette: 0,
        grain: 0,
      },
      crop: { top: 0, right: 0, bottom: 0, left: 0 },
      chroma: { enabled: false, color: '#00ff00', similarity: 0.32, smoothness: 0.12, spill: 0.3 },
      blendMode: 'normal',
      effects: [],
    })),
  }
}

test('projectDuration and projectContentRange handle empty project', () => {
  const p = makeProject([])
  assert.equal(projectDuration(p), 0)
  assert.deepEqual(projectContentRange(p), { start: 0, end: 0, duration: 0 })
})

test('projectContentRange excludes leading gap after trimming clip start', () => {
  const p = makeProject([{ start: 5, duration: 15 }])
  assert.equal(projectDuration(p), 20)
  assert.deepEqual(projectContentRange(p), { start: 5, end: 20, duration: 15 })
})

test('projectContentRange spans multiple clips across tracks', () => {
  const p = makeProject([
    { trackId: 'trk_v1', start: 2, duration: 4 },
    { trackId: 'trk_a1', type: 'audio', start: 1, duration: 8 },
  ])
  assert.equal(projectDuration(p), 9)
  assert.deepEqual(projectContentRange(p), { start: 1, end: 9, duration: 8 })
})

test('RELINK_EXT recognizes all supported audio, video, and image formats', () => {
  for (const ext of ['mp3', 'wav', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'flac', 'opus', 'weba', 'wma', 'ogv', 'avif']) {
    assert.equal(RELINK_EXT.has(ext), true, `Expected ${ext} in RELINK_EXT`)
  }
})

test('secondsToTimecode formats HH:MM:SS:FF accurately', () => {
  assert.equal(secondsToTimecode(0, 30), '00:00:00:00')
  assert.equal(secondsToTimecode(1.5, 30), '00:00:01:15')
  assert.equal(secondsToTimecode(65.2, 25), '00:01:05:05')
})

test('exportProjectToEDL and exportProjectToFCPXML emit valid timeline interchange output', () => {
  const assets: Asset[] = [
    {
      id: 'a1',
      name: 'intro.mp4',
      kind: 'video',
      url: 'blob:intro',
      path: '/videos/intro.mp4',
      duration: 10,
      width: 1920,
      height: 1080,
      hasAudio: true,
      size: 1024,
    },
  ]
  const p = makeProject([{ id: 'c1', assetId: 'a1', name: 'intro', start: 2, duration: 4, inPoint: 1, speed: 1.5 }])
  const edl = exportProjectToEDL(p, assets)
  assert.match(edl, /TITLE: TEST/)
  assert.match(edl, /FROM CLIP NAME: intro\.mp4/)
  assert.match(edl, /00:00:01:00 00:00:07:00 00:00:02:00 00:00:06:00/)
  assert.match(edl, /M2\s+INTRO\s+45\.0/)

  const xml = exportProjectToFCPXML(p, assets)
  assert.match(xml, /<fcpxml version="1\.9">/)
  assert.match(xml, /<asset id="r2" name="intro\.mp4"/)
  assert.match(xml, /<asset-clip name="intro" ref="r2" offset="60\/30s" start="30\/30s" duration="120\/30s"\/>/)
})

test('formatYouTubeChapters sorts markers and prepends 00:00 intro when needed', () => {
  const out = formatYouTubeChapters([
    { time: 85, label: 'Kapanış' },
    { time: 12, label: 'Ana Konu' },
  ])
  assert.equal(out, '00:00 Giriş\n00:12 Ana Konu\n01:25 Kapanış')
})
