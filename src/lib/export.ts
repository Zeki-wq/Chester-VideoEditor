import { Muxer, StreamTarget } from 'mp4-muxer'
import type { Asset, Project } from '../types'
import { projectDuration } from '../types'
import { MediaStore, Renderer, syncMediaAt } from './renderer'
import { renderMix } from './audio'
import { bridge } from './media'

const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms))
const MB = 1024 * 1024

export interface ExportSettings {
  width: number
  height: number
  fps: number
  bitrate: number
  filename: string
}

/** Diske sıralı olmayan (position tabanlı) yazma yapan hedef. */
export interface ExportSink {
  open: () => Promise<void>
  write: (data: Uint8Array, position: number) => Promise<void>
  finish: () => Promise<void>
  abort: () => Promise<void>
}

export interface ExportResult {
  size: number
  frames: number
}

export interface ExportProgress {
  phase: 'prepare' | 'audio' | 'video' | 'mux'
  ratio: number
  frame: number
  totalFrames: number
  eta: number
  message: string
}

export class ExportCancelled extends Error {
  constructor() {
    super('Dışa aktarma iptal edildi')
    this.name = 'ExportCancelled'
  }
}

export function estimateBitrate(width: number, height: number, fps: number, quality: number): number {
  const bpp = quality <= 1 ? 0.1 : quality <= 2 ? 0.16 : 0.24
  const raw = width * height * fps * bpp
  return Math.round(Math.min(Math.max(raw, 2_000_000), 120_000_000))
}

async function pickVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig> {
  const codecs = [
    'avc1.640034',
    'avc1.640033',
    'avc1.640032',
    'avc1.64002a',
    'avc1.640028',
    'avc1.4d0028',
    'avc1.42e01e',
  ]
  for (const hw of ['prefer-hardware', 'no-preference'] as const) {
    for (const codec of codecs) {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'quality',
        hardwareAcceleration: hw,
        avc: { format: 'avc' },
      }
      try {
        const res = await VideoEncoder.isConfigSupported(cfg)
        if (res.supported) return cfg
      } catch {}
    }
  }
  throw new Error('H.264 kodlayıcı bu çözünürlükte desteklenmiyor')
}

/**
 * Muxer'ın senkron geri çağrılarını sıraya alıp asenkron diske yazar.
 * Bellek kullanımı `limit` ile sınırlanır, böylece 4K çıktı RAM'i şişirmez.
 */
class WriteQueue {
  private chain: Promise<void> = Promise.resolve()
  private queued = 0
  private failure: Error | null = null
  end = 0

  constructor(private readonly sink: ExportSink) {}

  get pending() {
    return this.queued
  }

  push(data: Uint8Array, position: number) {
    if (this.failure) return
    const copy = data.slice()
    this.queued += copy.byteLength
    this.chain = this.chain
      .then(async () => {
        if (this.failure) return
        await this.sink.write(copy, position)
        this.queued -= copy.byteLength
        this.end = Math.max(this.end, position + copy.byteLength)
      })
      .catch((err: unknown) => {
        this.failure = err instanceof Error ? err : new Error(String(err))
      })
  }

  /** Yazma kuyruğu `limit` baytın altına inene kadar bekler. */
  async drain(limit = 8 * MB) {
    while (!this.failure && this.queued > limit) await tick(4)
    this.check()
  }

  async settle() {
    await this.chain
    this.check()
  }

  check() {
    if (this.failure) throw this.failure
  }
}

export function createFileSink(filePath: string): ExportSink | null {
  const api = bridge
  if (!api) return null
  return {
    open: async () => {
      await api.writeStart(filePath)
    },
    write: async (data, position) => {
      await api.writeChunk(filePath, data, position)
    },
    finish: async () => {
      await api.writeEnd(filePath)
    },
    abort: async () => {
      await api.writeAbort(filePath)
    },
  }
}

export async function exportProject(
  project: Project,
  assets: Asset[],
  settings: ExportSettings,
  onProgress: (p: ExportProgress) => void,
  isCancelled: () => boolean,
  sink: ExportSink,
): Promise<ExportResult> {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('Bu sistem WebCodecs desteklemiyor. Windows için güncel Chrome/Electron gerekir.')
  }
  const duration = projectDuration(project)
  if (duration <= 0) throw new Error('Zaman çizelgesinde klip yok')

  const width = Math.max(2, Math.round(settings.width / 2) * 2)
  const height = Math.max(2, Math.round(settings.height / 2) * 2)
  const fps = settings.fps
  const totalFrames = Math.max(1, Math.ceil(duration * fps))

  onProgress({ phase: 'prepare', ratio: 0, frame: 0, totalFrames, eta: 0, message: 'Medya hazırlanıyor...' })

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const renderer = new Renderer(canvas)
  const media = new MediaStore()
  media.ensureAll(assets)
  await media.whenReady(assets)

  if (isCancelled()) throw new ExportCancelled()

  onProgress({ phase: 'audio', ratio: 0.01, frame: 0, totalFrames, eta: 0, message: 'Ses miksleniyor...' })
  const audioBuffer = await renderMix(project, assets, duration, 48000)

  if (isCancelled()) throw new ExportCancelled()

  await sink.open()
  const queue = new WriteQueue(sink)

  const target = new StreamTarget({
    chunked: true,
    chunkSize: 4 * MB,
    onData: (data, position) => queue.push(data, position),
  })

  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: fps },
    audio: audioBuffer ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined,
    fastStart: false,
    firstTimestampBehavior: 'offset',
  })

  let encodeError: Error | null = null

  try {
    if (audioBuffer) {
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          try {
            muxer.addAudioChunk(chunk, meta)
          } catch (err) {
            encodeError = err as Error
          }
        },
        error: (err) => {
          encodeError = err
        },
      })
      const audioConfig: AudioEncoderConfig = {
        codec: 'mp4a.40.2',
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 192_000,
      }
      const support = await AudioEncoder.isConfigSupported(audioConfig)
      if (!support.supported) throw new Error('AAC ses kodlayıcısı desteklenmiyor')
      audioEncoder.configure(audioConfig)

      const channels = Math.min(2, audioBuffer.numberOfChannels)
      const left = audioBuffer.getChannelData(0)
      const right = channels > 1 ? audioBuffer.getChannelData(1) : left
      const total = audioBuffer.length
      const chunkFrames = 2048
      let audioStep = 0
      for (let i = 0; i < total; i += chunkFrames) {
        if (isCancelled()) {
          try {
            audioEncoder.close()
          } catch {}
          throw new ExportCancelled()
        }
        const n = Math.min(chunkFrames, total - i)
        const data = new Float32Array(n * 2)
        data.set(left.subarray(i, i + n), 0)
        data.set(right.subarray(i, i + n), n)
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((i / 48000) * 1e6),
          data,
        })
        audioEncoder.encode(audioData)
        audioData.close()
        if (i % (chunkFrames * 24) === 0) await tick(0)
        if (i >= audioStep * chunkFrames * 64) {
          audioStep += 1
          onProgress({
            phase: 'audio',
            ratio: 0.01 + 0.07 * Math.min(1, i / Math.max(1, total)),
            frame: 0,
            totalFrames,
            eta: 0,
            message: `Ses miksleniyor... (${Math.min(100, Math.round((i / Math.max(1, total)) * 100))}%)`,
          })
        }
        if (encodeError) throw encodeError
        queue.check()
      }
      await audioEncoder.flush()
      audioEncoder.close()
      if (encodeError) throw encodeError
    }

    if (isCancelled()) throw new ExportCancelled()

    const config = await pickVideoConfig(width, height, fps, settings.bitrate)
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta)
        } catch (err) {
          encodeError = err as Error
        }
      },
      error: (err) => {
        encodeError = err
      },
    })
    videoEncoder.configure(config)

    const started = performance.now()
    const keyEvery = Math.max(1, Math.round(fps * 2))

    for (let i = 0; i < totalFrames; i++) {
      if (isCancelled()) {
        try {
          videoEncoder.close()
        } catch {}
        throw new ExportCancelled()
      }
      const t = Math.min(Math.max(0, duration - 0.0005), i / fps)
      await syncMediaAt(media, project, assets, t)
      renderer.draw(project, assets, media, t)

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / fps),
        duration: Math.round(1e6 / fps),
      })
      videoEncoder.encode(frame, { keyFrame: i % keyEvery === 0 })
      frame.close()

      if (i % 3 === 0 || i === totalFrames - 1) {
        const elapsed = (performance.now() - started) / 1000
        const rate = (i + 1) / Math.max(0.001, elapsed)
        const eta = (totalFrames - i - 1) / Math.max(0.001, rate)
        onProgress({
          phase: 'video',
          ratio: 0.08 + 0.82 * ((i + 1) / totalFrames),
          frame: i + 1,
          totalFrames,
          eta,
          message: `Kare ${i + 1} / ${totalFrames}`,
        })
      }

      while (videoEncoder.encodeQueueSize > 4) await tick(1)
      if (queue.pending > 32 * MB) await queue.drain(6 * MB)
      if (i % 8 === 0) await tick(0)
      if (encodeError) throw encodeError
      queue.check()
    }

    onProgress({
      phase: 'mux',
      ratio: 0.92,
      frame: totalFrames,
      totalFrames,
      eta: 0,
      message: 'MP4 dosyası tamamlanıyor...',
    })

    await videoEncoder.flush()
    videoEncoder.close()
    if (encodeError) throw encodeError

    muxer.finalize()
    await queue.settle()
  } catch (err) {
    await sink.abort().catch(() => {})
    media.dispose()
    throw err
  }

  media.dispose()

  onProgress({
    phase: 'mux',
    ratio: 0.99,
    frame: totalFrames,
    totalFrames,
    eta: 0,
    message: 'Dosya diske yazılıyor...',
  })

  await sink.finish()

  onProgress({
    phase: 'mux',
    ratio: 1,
    frame: totalFrames,
    totalFrames,
    eta: 0,
    message: 'Tamamlandı',
  })

  return { size: queue.end, frames: totalFrames }
}
