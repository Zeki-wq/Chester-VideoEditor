import type { Asset, AudioEq, Project } from '../types'
import { clamp } from './time'
import { evaluateSpeedAt, mapTimelineToSourceTime } from './speedRamp'

const dbToGain = (db: number) => Math.pow(10, db / 20)

const cache = new Map<string, AudioBuffer | null>()
const pending = new Map<string, Promise<AudioBuffer | null>>()
let decodeCtx: AudioContext | null = null

export function cachedBuffer(assetId: string): AudioBuffer | null {
  return cache.get(assetId) ?? null
}

/** Relink sonrası eski çözülmüş sesi unut. */
export function clearAudioCache(assetId?: string): void {
  if (assetId) {
    cache.delete(assetId)
    pending.delete(assetId)
  } else {
    cache.clear()
    pending.clear()
  }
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
  eq?: AudioEq
  comp?: number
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
        eq: clip.audioEq,
        comp: clip.audioComp,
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

  // Kaynak → EQ → kompresör → fader → hedef
  let tail: AudioNode = src

  const eq = plan.eq
  if (eq && (eq.low || eq.mid || eq.high)) {
    const low = ctx.createBiquadFilter()
    low.type = 'lowshelf'
    low.frequency.value = 200
    low.gain.value = clamp(eq.low ?? 0, -18, 18)
    tail.connect(low)
    tail = low

    const mid = ctx.createBiquadFilter()
    mid.type = 'peaking'
    mid.frequency.value = 1200
    mid.Q.value = 1
    mid.gain.value = clamp(eq.mid ?? 0, -18, 18)
    tail.connect(mid)
    tail = mid

    const high = ctx.createBiquadFilter()
    high.type = 'highshelf'
    high.frequency.value = 6000
    high.gain.value = clamp(eq.high ?? 0, -18, 18)
    tail.connect(high)
    tail = high
  }

  const comp = clamp(plan.comp ?? 0, 0, 1)
  if (comp > 0.01) {
    const node = ctx.createDynamicsCompressor()
    node.threshold.value = -18 - 12 * comp
    node.knee.value = 6 + 18 * comp
    node.ratio.value = 1 + 7 * comp
    node.attack.value = 0.01 - 0.006 * comp
    node.release.value = 0.25
    tail.connect(node)
    tail = node

    const makeup = ctx.createGain()
    makeup.gain.value = dbToGain(comp * 4)
    tail.connect(makeup)
    tail = makeup
  }

  const gain = ctx.createGain()
  tail.connect(gain)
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

/** Ana çıkışa yumuşak limiter ekler (tepe -1.5 dB). */
function createLimiter(ctx: BaseAudioContext): DynamicsCompressorNode {
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -1.5
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.003
  limiter.release.value = 0.25
  return limiter
}

/** Stereo AudioBuffer'ı 16-bit PCM WAV'a çevirir. */
export function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const channels = Math.min(2, buffer.numberOfChannels)
  const frames = buffer.length
  const sampleRate = buffer.sampleRate
  const blockAlign = channels * 2
  const dataSize = frames * blockAlign
  const ab = new ArrayBuffer(44 + dataSize)
  const view = new DataView(ab)
  const str = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  str(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  str(36, 'data')
  view.setUint32(40, dataSize, true)
  const chans: Float32Array[] = []
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c))
  let off = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const s = clamp(chans[c][i], -1, 1)
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      off += 2
    }
  }
  return ab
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
  const limiter = createLimiter(ctx)
  master.connect(limiter)
  limiter.connect(ctx.destination)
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
      const limiter = createLimiter(this.ctx)
      this.master.connect(limiter)
      limiter.connect(this.ctx.destination)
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
