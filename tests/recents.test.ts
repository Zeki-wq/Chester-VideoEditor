import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

let recents: typeof import('../src/lib/recents')

const memory = new Map<string, string>()
const localStorage = {
  getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
  setItem: (key: string, value: string) => {
    memory.set(key, String(value))
  },
  removeItem: (key: string) => {
    memory.delete(key)
  },
  clear: () => {
    memory.clear()
  },
}

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chester-recents-test-'))
  const out = join(dir, 'recents.mjs')
  buildSync({
    entryPoints: ['src/lib/recents.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
  })
  ;(globalThis as any).localStorage = localStorage
  ;(globalThis as any).window = { localStorage }
  recents = await import(pathToFileURL(out).href)
})

test('v1 recents are migrated to v2 and legacy key is removed', () => {
  localStorage.clear()
  const v1 = [
    { id: 'video:C:\\a\\clip.mp4', kind: 'video', name: 'clip.mp4', path: 'C:\\a\\clip.mp4', size: 2048, openedAt: 100 },
    { id: 'project:C:\\a\\film.chester', kind: 'project', name: 'film', path: 'C:\\a\\film.chester', openedAt: 300 },
    { id: 'video:C:\\a\\clip.mp4', kind: 'video', path: 'C:\\a\\clip.mp4', openedAt: 200 },
  ]
  localStorage.setItem('chester.recents.v1', JSON.stringify(v1))
  const list = recents.loadRecents()
  assert.equal(list.length, 3)
  // en yeni açılan önce
  assert.equal(list[0].name, 'film')
  assert.equal(localStorage.getItem('chester.recents.v1'), null)
  const v2 = JSON.parse(localStorage.getItem('chester.recents.v2') || '[]')
  assert.equal(v2.length, 3)
  assert.equal(v2[2].size, 2048)
})

test('normalization drops data URLs and oversized thumbnail strings', () => {
  localStorage.clear()
  const raw = [
    { id: 'video:a', kind: 'video', name: 'a', path: 'C:/a.mp4', openedAt: 5, thumbnail: 'data:image/png;base64,AAAA', size: 'nope' },
    { id: 'project:b', kind: 'project', name: 'b', path: 'C:/b.chester', openedAt: 4, thumbnail: 'idb', duration: 12.5, width: 1920, height: 1080, fps: 30, clipCount: 7 },
    { id: 'project:c', kind: 'project', name: 'c', path: 'C:/c.chester', openedAt: 3, thumbnail: 'x'.repeat(80) },
    null,
    { kind: 'video', path: 'C:/no-id.mp4', openedAt: 2 },
    { kind: 'other', path: 'C:/bad', openedAt: 1 },
  ]
  localStorage.setItem('chester.recents.v2', JSON.stringify(raw))
  const list = recents.loadRecents()
  assert.deepEqual(
    list.map((r) => r.id),
    ['video:a', 'project:b', 'project:c', 'video:c:/no-id.mp4'],
  )
  assert.equal(list[0].thumbnail, undefined)
  assert.equal(list[0].size, undefined)
  assert.equal(list[1].thumbnail, 'idb')
  assert.equal(list[1].duration, 12.5)
  assert.equal(list[1].clipCount, 7)
  assert.equal(list[2].thumbnail, undefined)
  assert.equal(list[3].name, 'C:/no-id.mp4')
})

test('addRecent dedupes by lowercased path id, merges metadata, keeps path casing', () => {
  localStorage.clear()
  recents.addRecent('video', 'C:/Users/Zeki/Clip.MP4', { size: 1000, duration: 4.2, width: 1920, height: 1080, thumbnail: 'idb' })
  recents.addRecent('project', 'C:/Users/Zeki/Film.chester', { size: 500, clipCount: 3 }, 'Film')
  const list = recents.addRecent('video', 'C:/Users/Zeki/Clip.MP4', { size: 2000, duration: 4.2, thumbnail: 'idb' })
  assert.equal(list.length, 2)
  const video = list.find((r) => r.kind === 'video')!
  assert.equal(video.id, 'video:c:/users/zeki/clip.mp4')
  assert.equal(video.path, 'C:/Users/Zeki/Clip.MP4')
  assert.equal(video.name, 'Clip.MP4')
  assert.equal(video.size, 2000)
  assert.equal(video.duration, 4.2)
  assert.equal(video.width, 1920)
  assert.equal(video.thumbnail, 'idb')
  assert.ok(video.updatedAt && video.updatedAt >= video.openedAt)

  const project = list.find((r) => r.kind === 'project')!
  assert.equal(project.name, 'Film')
  assert.equal(project.size, 500)
  assert.equal(project.clipCount, 3)
})

test('addRecent accepts numeric size signature and caps at 40 entries', () => {
  localStorage.clear()
  recents.addRecent('video', 'C:/old.mp4', 1234)
  for (let i = 0; i < 45; i++) recents.addRecent('project', `C:/p${i}.chester`)
  const list = recents.loadRecents()
  assert.equal(list.length, 40)
  assert.ok(!list.some((r) => r.path === 'C:/old.mp4'))
  assert.equal(list[0].path, 'C:/p44.chester')
  // name türetimi: uzantı ve .chester soneki temizlenir
  assert.equal(recents.addRecent('project', 'C:/x/Belgesel.chester', 10, undefined)[0].name, 'Belgesel')
  recents.addRecent('video', 'C:/x/klip.mp4', 10)
  assert.equal(recents.loadRecents()[0].name, 'klip.mp4')
  assert.equal(recents.baseName('C:/x/klip.mp4'), 'klip.mp4')
})

test('updateRecent patches metadata without altering openedAt or order', () => {
  localStorage.clear()
  recents.addRecent('project', 'C:/a.chester', { clipCount: 1 })
  recents.addRecent('project', 'C:/b.chester', { clipCount: 2 })
  const before = recents.loadRecents()
  const target = before.find((r) => r.path === 'C:/a.chester')!
  const next = recents.updateRecent('project', 'C:/a.chester', { size: 9000, clipCount: 4 })
  const after = next.find((r) => r.path === 'C:/a.chester')!
  assert.equal(after.openedAt, target.openedAt)
  assert.equal(after.size, 9000)
  assert.equal(after.clipCount, 4)
  assert.equal(next[0].path, 'C:/b.chester')
  assert.equal(next[1].path, 'C:/a.chester')
  // olmayan kayıt eklenir
  const added = recents.updateRecent('project', 'C:/yeni.chester', { size: 5 })
  assert.ok(added.some((r) => r.path === 'C:/yeni.chester'))
})

test('removeRecent and clearRecents(kind) prune list', () => {
  localStorage.clear()
  recents.addRecent('video', 'C:/v.mp4')
  recents.addRecent('project', 'C:/p.chester')
  const removed = recents.removeRecent('video:c:/v.mp4')
  assert.equal(removed.length, 1)
  assert.equal(removed[0].kind, 'project')
  recents.addRecent('video', 'C:/v2.mp4')
  const onlyProjects = recents.clearRecents('video')
  assert.equal(onlyProjects.length, 1)
  assert.equal(onlyProjects[0].kind, 'project')
  assert.deepEqual(recents.clearRecents(), [])
  assert.deepEqual(recents.loadRecents(), [])
})

test('loadRecents tolerates corrupt storage', () => {
  localStorage.clear()
  localStorage.setItem('chester.recents.v2', '{bozuk-json')
  assert.deepEqual(recents.loadRecents(), [])
  localStorage.setItem('chester.recents.v2', '{"not":"array"}')
  assert.deepEqual(recents.loadRecents(), [])
})

test('relativeTime and formatSize Turkish formatting', () => {
  const now = 10_000_000_000
  assert.equal(recents.relativeTime(now - 10_000, now), 'az önce')
  assert.equal(recents.relativeTime(now - 5 * 60_000, now), '5 dakika önce')
  assert.equal(recents.relativeTime(now - 3 * 3_600_000, now), '3 saat önce')
  assert.equal(recents.relativeTime(now - 5 * 86_400_000, now), '5 gün önce')
  assert.equal(recents.formatSize(undefined), '—')
  assert.equal(recents.formatSize(0), '—')
  assert.equal(recents.formatSize(512), '512 B')
  assert.equal(recents.formatSize(2048), '2 KB')
  assert.equal(recents.formatSize(5 * 1024 * 1024), '5.0 MB')
  assert.equal(recents.formatSize(3 * 1024 ** 3), '3.00 GB')
})
