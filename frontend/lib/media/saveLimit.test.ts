import { describe, expect, it } from 'vitest'
import { SAVE_LIMIT_BYTES, fitBitrate } from './saveLimit'

const bytesAt = (bps: number, seconds: number) => (bps * seconds) / 8

describe('fitBitrate', () => {
  it('keeps the full bitrate when the video is short enough', () => {
    expect(fitBitrate(30, 2_500_000)).toBe(2_500_000)
  })

  it('lowers the bitrate so a long video fits the limit, with room to spare', () => {
    const bps = fitBitrate(300, 2_500_000)
    expect(bps).toBeLessThan(2_500_000)
    expect(bytesAt(bps, 300)).toBeLessThanOrEqual(SAVE_LIMIT_BYTES * 0.9 + 1)
  })

  it('leaves room for the sound', () => {
    const audio = 128_000
    const bps = fitBitrate(90, 8_000_000, audio)
    expect(bytesAt(bps + audio, 90)).toBeLessThanOrEqual(SAVE_LIMIT_BYTES * 0.9 + 1)
  })

  it('never goes below a watchable bitrate', () => {
    expect(fitBitrate(60 * 60, 2_500_000)).toBe(500_000)
  })

  it('falls back to the full bitrate when the length is unknown', () => {
    expect(fitBitrate(NaN, 2_500_000)).toBe(2_500_000)
    expect(fitBitrate(0, 2_500_000)).toBe(2_500_000)
  })
})
