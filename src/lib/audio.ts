import type { Asset, Project } from '../types'
import { clamp } from './time'
import { evaluateSpeedAt, mapTimelineToSourceTime } from './speedRamp'

const cache = new Map<string, AudioBuffer | null>()
const pending = new Map<string, Promise<AudioBuffer | null>>()
let decodeCtx: AudioContext | null = null

export function cachedBuffer(assetId: string): AudioBuffer | null {
  return cache.get(assetId) ?? null
}

export function ensureAudioBuffer(asset: Asset): Promise<AudioBuffer | null> {
  if (!asset.url || !asset.hasAudio) return Promise.resolve(null)
  if (cache.has(asset.id)) return Promise.resolve(cache.get(asset.id) ?? null)
  const existing = pending.get(asset.id)
  if (existing) return existing

  const job = (async () => {
    try {
      if (!decodeCtx) decodeCtx = new AudioContext()
      const res = await fetch(asset.url)
      if (!res.ok) throw new Error('Ses verisi alınamadı')
      const bytes = await res.arrayBuffer()
      const buffer = await decodeCtx.decodeAudioData(bytes)
      cache.set(asset.id, buffer)
      return buffer
    } catch (err) {
      console.warn('Ses çözülemedi', asset.name, err)
      cache.set(asset.id, null)
      return null
    } finally {
      pending.delete(asset.id)
    }
  })()

  pending.set(asset.id, job)
  return job
}

let queue: Promise<void> = Promise.resolve()

export function ensureAllAudioBuffers(assets: Asset[]): void {
  for (const a of assets) {
    if (!a.hasAudio || !a.url || cache.has(a.id) || pending.has(a.id)) continue
    // Tek tek çöz: aynı anda birden fazla büyük dosya belleğe alınmasın.
    queue = queue.then(() => ensureAudioBuffer(a)).then(
      () => {},
      () => {},
    )
  }
}

export interface AudioPlan {
  buffer: AudioBuffer
  when: number
  offset: number
  duration: number
  rate: number
  gain: number
  startGain: number
  fadeInRemaining: number
  fadeOutAt: number
  fadeOutDur: number
}

export function buildPlans(project: Project, assets: Asset[], fromTime: number): AudioPlan[] {
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const plans: AudioPlan[] = []

  for (const track of project.tracks) {
    if (track.type === 'text' || track.muted) continue
    for (const clip of project.clips) {
      if (clip.trackId !== track.id) continue
      if (clip.type === 'text' || clip.muted) continue
      if (!clip.assetId) continue
      const asset = assetMap.get(clip.assetId)
      if (!asset || !asset.hasAudio) continue
      const buffer = cachedBuffer(asset.id)
      if (!buffer) continue

      const clipEnd = clip.start + clip.duration
      if (clipEnd <= fromTime + 0.005) continue

      const localStart = Math.max(0, fromTime - clip.start)
      if (localStart >= clip.duration) continue

      const when = Math.max(0, clip.start - fromTime)
      const ramp = clip.speedRamp && clip.speedRamp.length > 1
      const offset = ramp
        ? clip.inPoint + mapTimelineToSourceTime(clip.speedRamp!, localStart, clip.duration)
        : clip.inPoint + localStart * clip.speed
      const rate = ramp
        ? clamp(evaluateSpeedAt(clip.speedRamp!, localStart / Math.max(0.001, clip.duration)), 0.0625, 16)
        : clamp(clip.speed, 0.0625, 16)
      if (offset >= buffer.duration - 0.01) continue

      let duration = clip.duration - localStart
      const available = (buffer.duration - offset) / rate
      duration = Math.min(duration, available)
      if (duration <= 0.01) continue

      const full = clip.volume * project.masterVolume
      if (full <= 0.0001) continue

      const fadeIn = Math.max(0, clip.audioFadeIn)
      const fadeOut = Math.max(0, clip.audioFadeOut)
      let startGain = 1
      if (fadeIn > 0 && localStart < fadeIn) startGain = localStart / fadeIn
      const foLocal = clip.duration - fadeOut
      if (fadeOut > 0 && localStart > foLocal) {
        startGain = Math.min(startGain, (clip.duration - localStart) / fadeOut)
      }

      plans.push({
        buffer,
        when,
        offset,
        duration,
        rate,
        gain: full,
        startGain: clamp(startGain, 0, 1),
        fadeInRemaining: Math.max(0, fadeIn - localStart),
        fadeOutAt: when + Math.max(0, foLocal - localStart),
        fadeOutDur: fadeOut,
      })
    }
  }
  return plans
}

function schedulePlan(
  ctx: BaseAudioContext,
  dest: AudioNode,
  plan: AudioPlan,
  base: number,
): AudioBufferSourceNode {
  const src = ctx.createBufferSource()
  src.buffer = plan.buffer
  src.playbackRate.value = plan.rate
  const gain = ctx.createGain()
  src.connect(gain)
  gain.connect(dest)

  const t0 = base + plan.when
  const end = t0 + plan.duration
  const full = plan.gain

  gain.gain.setValueAtTime(Math.max(0.0001, full * plan.startGain), t0)
  if (plan.fadeInRemaining > 0.01) {
    gain.gain.linearRampToValueAtTime(full, Math.min(end, t0 + plan.fadeInRemaining))
  }

  if (plan.fadeOutDur > 0.01) {
    const fo = Math.min(end, Math.max(t0, base + plan.fadeOutAt))
    if (fo < end - 0.01) {
      if (fo > t0 + plan.fadeInRemaining + 0.01) {
        gain.gain.setValueAtTime(full, fo)
      }
      gain.gain.linearRampToValueAtTime(0.0001, end)
    }
  }

  src.start(t0, plan.offset)
  src.stop(end + 0.02)
  return src
}

export async function renderMix(
  project: Project,
  assets: Asset[],
  duration: number,
  sampleRate = 48000,
): Promise<AudioBuffer | null> {
  const used = new Set(project.clips.map((c) => c.assetId).filter((id): id is string => !!id))
  const needed = assets.filter((a) => used.has(a.id) && a.hasAudio && a.url)
  if (needed.length) {
    await Promise.race([
      Promise.all(needed.map((a) => ensureAudioBuffer(a))),
      new Promise((r) => setTimeout(r, 30000)),
    ])
  }

  const plans = buildPlans(project, assets, 0)
  if (!plans.length) return null
  const frames = Math.max(1, Math.ceil(duration * sampleRate))
  const ctx = new OfflineAudioContext(2, frames, sampleRate)
  const master = ctx.createGain()
  master.gain.value = 1
  master.connect(ctx.destination)
  for (const plan of plans) schedulePlan(ctx, master, plan, 0)
  return ctx.startRendering()
}

export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private nodes: AudioBufferSourceNode[] = []
  private token = 0

  private context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.master = this.ctx.createGain()
      this.master.connect(this.ctx.destination)
    }
    return this.ctx
  }

  async play(project: Project, assets: Asset[], fromTime: number): Promise<void> {
    this.stop()
    const token = this.token
    const ctx = this.context()
    try {
      await ctx.resume()
    } catch {}

    const used = new Set(project.clips.map((c) => c.assetId).filter((id): id is string => !!id))
    const needed = assets.filter((a) => used.has(a.id) && a.hasAudio && a.url)
    if (needed.some((a) => !cachedBuffer(a.id))) {
      await Promise.race([
        Promise.all(needed.map((a) => ensureAudioBuffer(a))),
        new Promise((r) => setTimeout(r, 8000)),
      ])
      if (token !== this.token) return
    }

    const plans = buildPlans(project, assets, fromTime)
    if (!plans.length) return
    const base = ctx.currentTime + 0.07
    for (const plan of plans) {
      try {
        const node = schedulePlan(ctx, this.master!, plan, base)
        this.nodes.push(node)
      } catch {}
    }
  }

  stop(): void {
    this.token += 1
    for (const n of this.nodes) {
      try {
        n.stop()
      } catch {}
    }
    this.nodes = []
  }
}
