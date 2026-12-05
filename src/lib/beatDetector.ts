/**
 * Ses tamponundaki vuruş / ritim (beat) noktalarını lokal RMS enerji tepe noktalarına göre bulur.
 */
export function detectBeats(
  buffer: AudioBuffer,
  opts?: { minGapSec?: number; sensitivity?: number; maxBeats?: number },
): number[] {
  const minGapSec = opts?.minGapSec ?? 0.28
  const sensitivity = opts?.sensitivity ?? 1.42
  const maxBeats = opts?.maxBeats ?? 200

  const sr = buffer.sampleRate
  const ch0 = buffer.getChannelData(0)
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null
  const winSize = Math.max(256, Math.round(sr * 0.02)) // ~20ms pencere
  const totalWins = Math.floor(buffer.length / winSize)
  if (totalWins < 4) return []

  const energies = new Float32Array(totalWins)
  for (let w = 0; w < totalWins; w++) {
    const start = w * winSize
    let sum = 0
    for (let i = 0; i < winSize; i += 2) {
      const idx = start + i
      const v0 = ch0[idx] ?? 0
      const v = ch1 ? (v0 + (ch1[idx] ?? 0)) * 0.5 : v0
      sum += v * v
    }
    energies[w] = Math.sqrt(sum / (winSize / 2))
  }

  // ~0.8 saniyelik hareketli ortalama ile eşik hesabı (40 pencere)
  const halfAvg = 20
  const beats: number[] = []
  let lastBeatTime = -minGapSec

  for (let w = 2; w < totalWins - 2; w++) {
    const e = energies[w]
    if (e < 0.03) continue
    // Yerel maksimum kontrolü
    if (e < energies[w - 1] || e < energies[w + 1]) continue

    const lo = Math.max(0, w - halfAvg)
    const hi = Math.min(totalWins - 1, w + halfAvg)
    let localSum = 0
    for (let k = lo; k <= hi; k++) localSum += energies[k]
    const localAvg = localSum / (hi - lo + 1)

    if (e > localAvg * sensitivity) {
      const timeSec = ((w + 0.5) * winSize) / sr
      if (timeSec - lastBeatTime >= minGapSec) {
        beats.push(Number(timeSec.toFixed(3)))
        lastBeatTime = timeSec
        if (beats.length >= maxBeats) break
      }
    }
  }

  return beats
}
