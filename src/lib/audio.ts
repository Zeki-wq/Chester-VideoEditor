import type { Asset, AudioEq, AudioFx, Project } from '../types'
import { clamp } from './time'
import { evaluateSpeedAt, mapTimelineToSourceTime } from './speedRamp'

const dbToGain = (db: number) => Math.pow(10, db / 20)

/**
 * Ses tamponunun entegre RMS seviyesini dBFS cinsinden ölçüp hedef dB'ye (-14 LUFS)
 * ulaşmak için gereken kazanç çarpanını döner.
 */
export function measureLoudnessGain(buffer: AudioBuffer, targetDb = -14): number {
  const ch0 = buffer.getChannelData(0)
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null
  const len = buffer.length
  if (len <= 0) return 1
  const step = Math.max(1, Math.floor(len / 120_000))
  let sum = 0
  let count = 0
  for (let i = 0; i < len; i += step) {
    const v0 = ch0[i] ?? 0
    const v = ch1 ? (v0 + (ch1[i] ?? 0)) * 0.5 : v0
    sum += v * v
    count++
  }
  const rms = Math.sqrt(sum / Math.max(1, count))
  if (rms < 0.0005) return 1
  const currentDb = 20 * Math.log10(rms)
  return clamp(dbToGain(targetDb - currentDb), 0.15, 2.0)
}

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
      if (!decodeCtx || decodeCtx.state === 'closed') decodeCtx = new AudioContext()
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
  audioFx?: AudioFx
  pan?: number
  duckIntervals?: Array<{ start: number; end: number }>
}

function mergeIntervals(raw: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  if (!raw.length) return []
  const sorted = [...raw].sort((a, b) => a.start - b.start)
  const out: Array<{ start: number; end: number }> = [{ ...sorted[0] }]
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1]
    const cur = sorted[i]
    if (cur.start <= prev.end + 0.08) {
      prev.end = Math.max(prev.end, cur.end)
    } else {
      out.push({ ...cur })
    }
  }
  return out
}

export function buildPlans(project: Project, assets: Asset[], fromTime: number): AudioPlan[] {
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const plans: AudioPlan[] = []
  const hasSolo = project.tracks.some((t) => !!t.solo)

  // Auto-ducking için konuşma/diğer aktif sesli kliplerin aralıklarını topla
  const nonDuckTracks = new Set(
    project.tracks
      .filter((t) => t.type !== 'text' && !t.muted && !t.ducking && (!hasSolo || !!t.solo))
      .map((t) => t.id),
  )
  const speechSpansRaw: Array<{ start: number; end: number }> = []
  for (const c of project.clips) {
    if (!nonDuckTracks.has(c.trackId) || c.type === 'text' || c.muted || !c.assetId) continue
    const a = assetMap.get(c.assetId)
    if (!a || !a.hasAudio) continue
    if (c.volume <= 0.01) continue
    const end = c.start + c.duration
    if (end <= fromTime + 0.005) continue
    speechSpansRaw.push({
      start: Math.max(0, c.start - fromTime),
      end: Math.max(0, end - fromTime),
    })
  }
  const speechSpans = mergeIntervals(speechSpansRaw)

  for (const track of project.tracks) {
    if (track.type === 'text' || track.muted) continue
    if (hasSolo && !track.solo) continue
    const trackGain = typeof track.gain === 'number' ? clamp(track.gain, 0, 2) : 1
    const trackPan = typeof track.pan === 'number' ? clamp(track.pan, -1, 1) : 0
    const trackDuck = !!track.ducking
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

      const full = clip.volume * trackGain * project.masterVolume
      if (full <= 0.0001) continue

      const fadeIn = Math.max(0, clip.audioFadeIn)
      const fadeOut = Math.max(0, clip.audioFadeOut)
      let startGain = 1
      if (fadeIn > 0 && localStart < fadeIn) startGain = localStart / fadeIn
      const foLocal = clip.duration - fadeOut
      if (fadeOut > 0 && localStart > foLocal) {
        startGain = Math.min(startGain, (clip.duration - localStart) / fadeOut)
      }

      const duckIntervals = trackDuck
        ? speechSpans
            .map((sp) => ({
              start: Math.max(when, sp.start),
              end: Math.min(when + duration, sp.end),
            }))
            .filter((sp) => sp.end > sp.start + 0.02)
        : undefined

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
        audioFx: clip.audioFx,
        pan: trackPan,
        duckIntervals,
      })
    }
  }
  return plans
}

export function connectAudioFx(
  ctx: BaseAudioContext,
  input: AudioNode,
  output: AudioNode,
  fx?: AudioFx,
): AudioNode[] {
  if (!fx || !fx.enabled) {
    input.connect(output)
    return []
  }

  const eqLow = clamp(fx.eqLow ?? 0, -24, 24)
  const eqMid = clamp(fx.eqMid ?? 0, -24, 24)
  const eqHigh = clamp(fx.eqHigh ?? 0, -24, 24)
  const comp = clamp(fx.compressor ?? 0, 0, 1)
  const denoise = clamp(fx.denoise ?? 0, 0, 1)
  const voiceEnhance = !!fx.voiceEnhance

  if (
    Math.abs(eqLow) < 0.01 &&
    Math.abs(eqMid) < 0.01 &&
    Math.abs(eqHigh) < 0.01 &&
    comp <= 0.01 &&
    denoise <= 0.01 &&
    !voiceEnhance
  ) {
    input.connect(output)
    return []
  }

  const created: AudioNode[] = []
  let tail: AudioNode = input

  if (denoise > 0.01) {
    const rumbleCut = ctx.createBiquadFilter()
    rumbleCut.type = 'highpass'
    rumbleCut.frequency.value = 60 + denoise * 85
    rumbleCut.Q.value = 0.7
    tail.connect(rumbleCut)
    tail = rumbleCut
    created.push(rumbleCut)

    const hissCut = ctx.createBiquadFilter()
    hissCut.type = 'lowpass'
    hissCut.frequency.value = 14500 - denoise * 7000
    hissCut.Q.value = 0.65
    tail.connect(hissCut)
    tail = hissCut
    created.push(hissCut)
  }

  if (voiceEnhance) {
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 85
    hp.Q.value = 0.7
    tail.connect(hp)
    tail = hp
    created.push(hp)

    const mudCut = ctx.createBiquadFilter()
    mudCut.type = 'peaking'
    mudCut.frequency.value = 260
    mudCut.Q.value = 1.4
    mudCut.gain.value = -3.0
    tail.connect(mudCut)
    tail = mudCut
    created.push(mudCut)

    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 2900
    presence.Q.value = 1.1
    presence.gain.value = 3.5
    tail.connect(presence)
    tail = presence
    created.push(presence)
  }

  const low = ctx.createBiquadFilter()
  low.type = 'lowshelf'
  low.frequency.value = 120
  low.gain.value = eqLow
  tail.connect(low)
  tail = low
  created.push(low)

  const mid = ctx.createBiquadFilter()
  mid.type = 'peaking'
  mid.frequency.value = 1200
  mid.Q.value = 1.0
  mid.gain.value = eqMid
  tail.connect(mid)
  tail = mid
  created.push(mid)

  const high = ctx.createBiquadFilter()
  high.type = 'highshelf'
  high.frequency.value = 6500
  high.gain.value = eqHigh
  tail.connect(high)
  tail = high
  created.push(high)

  if (comp > 0.01) {
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -6 - comp * 26
    compressor.ratio.value = 1.5 + comp * 6.5
    compressor.knee.value = 12
    compressor.attack.value = 0.006
    compressor.release.value = 0.16
    tail.connect(compressor)
    tail = compressor
    created.push(compressor)

    const makeup = ctx.createGain()
    makeup.gain.value = 1 + comp * 0.45
    tail.connect(makeup)
    tail = makeup
    created.push(makeup)
  }

  tail.connect(output)
  return created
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

  // Kaynak → EQ → kompresör → fader → hedef
  if (plan.audioFx?.enabled) {
    connectAudioFx(ctx, src, gain, plan.audioFx)
  } else {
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

    tail.connect(gain)
  }

  const duckGain = ctx.createGain()
  let outputNode: AudioNode = duckGain

  if (plan.pan && Math.abs(plan.pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner()
    panner.pan.value = clamp(plan.pan, -1, 1)
    duckGain.connect(panner)
    panner.connect(dest)
  } else {
    duckGain.connect(dest)
  }

  gain.connect(outputNode)

  const t0 = base + plan.when
  const end = t0 + plan.duration
  const full = plan.gain

  duckGain.gain.setValueAtTime(1, t0)
  if (plan.duckIntervals && plan.duckIntervals.length) {
    const rampDur = 0.22
    const duckLevel = 0.32
    for (const iv of plan.duckIntervals) {
      const ds = Math.max(t0, base + iv.start)
      const de = Math.min(end, base + iv.end)
      if (de <= ds + 0.02) continue
      const rampInStart = Math.max(t0, ds - 0.08)
      const rampInEnd = Math.min(de, ds + rampDur)
      const rampOutEnd = Math.min(end, de + rampDur)
      duckGain.gain.setValueAtTime(1, rampInStart)
      duckGain.gain.linearRampToValueAtTime(duckLevel, rampInEnd)
      duckGain.gain.setValueAtTime(duckLevel, Math.max(rampInEnd, de - 0.04))
      duckGain.gain.linearRampToValueAtTime(1, rampOutEnd)
    }
  }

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
  fromTime = 0,
): Promise<AudioBuffer | null> {
  const used = new Set(project.clips.map((c) => c.assetId).filter((id): id is string => !!id))
  const needed = assets.filter((a) => used.has(a.id) && a.hasAudio && a.url)
  if (needed.length) {
    await Promise.race([
      Promise.all(needed.map((a) => ensureAudioBuffer(a))),
      new Promise((r) => setTimeout(r, 30000)),
    ])
  }

  const plans = buildPlans(project, assets, fromTime)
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
  private analyserL: AnalyserNode | null = null
  private analyserR: AnalyserNode | null = null
  private timeData = new Float32Array(256)
  private nodes: AudioBufferSourceNode[] = []
  private token = 0

  private context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.master = this.ctx.createGain()
      const limiter = createLimiter(this.ctx)
      this.master.connect(limiter)
      limiter.connect(this.ctx.destination)

      const splitter = this.ctx.createChannelSplitter(2)
      const aL = this.ctx.createAnalyser()
      const aR = this.ctx.createAnalyser()
      aL.fftSize = 256
      aR.fftSize = 256
      limiter.connect(splitter)
      splitter.connect(aL, 0)
      splitter.connect(aR, 1)
      this.analyserL = aL
      this.analyserR = aR
    }
    return this.ctx
  }

  getLevels(): { left: number; right: number; clip: boolean } {
    if (!this.ctx || !this.analyserL || !this.analyserR || this.nodes.length === 0) {
      return { left: 0, right: 0, clip: false }
    }
    const readPeak = (a: AnalyserNode) => {
      a.getFloatTimeDomainData(this.timeData)
      let peak = 0
      let sum = 0
      for (let i = 0; i < this.timeData.length; i++) {
        const v = Math.abs(this.timeData[i])
        if (v > peak) peak = v
        sum += v * v
      }
      const rms = Math.sqrt(sum / this.timeData.length)
      const val = Math.max(peak * 0.72, rms * 1.45)
      if (val <= 0.0005) return { norm: 0, over: false }
      const db = 20 * Math.log10(val)
      const norm = clamp((db + 54) / 54, 0, 1)
      return { norm, over: peak >= 0.985 }
    }
    const l = readPeak(this.analyserL)
    const r = readPeak(this.analyserR)
    return { left: l.norm, right: r.norm, clip: l.over || r.over }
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

  private scrubTimer: number | null = null
  private lastScrubAt = 0

  scrub(project: Project, assets: Asset[], fromTime: number, grainSec = 0.07): void {
    const now = performance.now()
    if (now - this.lastScrubAt < 45) return
    this.lastScrubAt = now
    const hasCached = assets.some((a) => a.hasAudio && !!cachedBuffer(a.id))
    if (!hasCached) return

    const plans = buildPlans(project, assets, fromTime)
    if (!plans.length) return

    const ctx = this.context()
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    this.stop()
    const base = ctx.currentTime + 0.008
    for (const plan of plans) {
      if (plan.when > grainSec) continue
      const clippedDur = Math.min(plan.duration, Math.max(0.02, grainSec - plan.when))
      try {
        const node = schedulePlan(
          ctx,
          this.master!,
          {
            ...plan,
            duration: clippedDur,
            fadeInRemaining: Math.min(plan.fadeInRemaining, 0.012),
            fadeOutAt: Math.max(0, clippedDur - 0.016),
            fadeOutDur: 0.016,
            duckIntervals: undefined,
          },
          base,
        )
        this.nodes.push(node)
      } catch {}
    }
    if (this.scrubTimer !== null) window.clearTimeout(this.scrubTimer)
    this.scrubTimer = window.setTimeout(() => {
      this.scrubTimer = null
      this.stop()
    }, Math.round(grainSec * 1000) + 45)
  }

  stop(): void {
    if (this.scrubTimer !== null) {
      window.clearTimeout(this.scrubTimer)
      this.scrubTimer = null
    }
    this.token += 1
    for (const n of this.nodes) {
      try {
        n.stop()
      } catch {}
    }
    this.nodes = []
  }
}
