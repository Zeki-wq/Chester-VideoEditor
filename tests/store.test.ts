import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

let useEditor: any

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chester-store-test-'))
  const out = join(dir, 'store.mjs')
  buildSync({
    entryPoints: ['src/store.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
  })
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
  ;(globalThis as any).localStorage = localStorage
  ;(globalThis as any).window = {
    localStorage,
    addEventListener() {},
    removeEventListener() {},
    location: { protocol: 'file:' },
  }
  const mod = await import(pathToFileURL(out).href)
  useEditor = mod.useEditor
})

function resetHistory() {
  useEditor.setState({ history: [], future: [], lastHistoryAt: 0, selected: [] })
}

test('setTrack mutations are undoable and redoable in one step', () => {
  resetHistory()
  const track = useEditor.getState().project.tracks[0]
  const initialGain = track.gain
  const initialPan = track.pan
  useEditor.getState().setTrack(track.id, { gain: 1.5 })
  assert.equal(useEditor.getState().project.tracks[0].gain, 1.5)
  assert.equal(useEditor.getState().history.length, 1)
  useEditor.getState().undo()
  assert.equal(useEditor.getState().project.tracks[0].gain, initialGain)
  assert.equal(useEditor.getState().future.length, 1)
  useEditor.getState().redo()
  assert.equal(useEditor.getState().project.tracks[0].gain, 1.5)

  resetHistory()
  useEditor.getState().pushHistory(true)
  useEditor.getState().setTrack(track.id, { gain: 0.4 }, false)
  useEditor.getState().setTrack(track.id, { pan: -0.5 }, false)
  assert.equal(useEditor.getState().history.length, 1)
  assert.equal(useEditor.getState().project.tracks[0].gain, 0.4)
  useEditor.getState().undo()
  assert.equal(useEditor.getState().project.tracks[0].gain, 1.5)
  assert.equal(useEditor.getState().project.tracks[0].pan, initialPan)
})

test('master volume changes coalesce into a single undo step', () => {
  resetHistory()
  const initialMaster = useEditor.getState().project.masterVolume
  useEditor.getState().setProjectSettings({ masterVolume: 0.6 })
  assert.equal(useEditor.getState().project.masterVolume, 0.6)
  assert.equal(useEditor.getState().history.length, 1)
  useEditor.getState().undo()
  assert.equal(useEditor.getState().project.masterVolume, initialMaster)
  useEditor.getState().redo()
  assert.equal(useEditor.getState().project.masterVolume, 0.6)

  // Live slider drag: snapshot once, update without recording, one undo returns to 0.6.
  resetHistory()
  useEditor.getState().pushHistory(true)
  for (const value of [0.8, 0.5, 0.3]) {
    useEditor.getState().setProjectSettings({ masterVolume: value }, false)
  }
  assert.equal(useEditor.getState().project.masterVolume, 0.3)
  assert.equal(useEditor.getState().history.length, 1)
  useEditor.getState().undo()
  assert.equal(useEditor.getState().project.masterVolume, 0.6)
  useEditor.getState().redo()
  assert.equal(useEditor.getState().project.masterVolume, 0.3)
})

test('clip fade drag coalesces into one undo entry', () => {
  resetHistory()
  useEditor.getState().addTextClip()
  const clip = useEditor.getState().project.clips.at(-1)
  assert.ok(clip)
  resetHistory()
  useEditor.getState().pushHistory(true)
  useEditor.getState().updateClip(clip.id, { audioFadeIn: 0.5 }, false)
  useEditor.getState().updateClip(clip.id, { audioFadeIn: 1 }, false)
  useEditor.getState().updateClip(clip.id, { audioFadeOut: 0.4 }, false)
  assert.equal(useEditor.getState().history.length, 1)
  const edited = useEditor.getState().project.clips.find((c: any) => c.id === clip.id)
  assert.equal(edited.audioFadeIn, 1)
  assert.equal(edited.audioFadeOut, 0.4)
  useEditor.getState().undo()
  const undone = useEditor.getState().project.clips.find((c: any) => c.id === clip.id)
  assert.equal(undone.audioFadeIn, 0)
  assert.equal(undone.audioFadeOut, 0)
  useEditor.getState().redo()
  const redone = useEditor.getState().project.clips.find((c: any) => c.id === clip.id)
  assert.equal(redone.audioFadeIn, 1)
  assert.equal(redone.audioFadeOut, 0.4)
})
