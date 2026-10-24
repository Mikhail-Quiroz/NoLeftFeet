// Saved videos go to Supabase Storage, whose free plan takes files up to 50 MB. Everything the app
// saves aims under this lower limit, with room to spare: a bitrate is a target, not a promise, and
// the container adds a little.
export const SAVE_LIMIT_BYTES = 45 * 1024 * 1024

/** Below this a dance video turns to mush, so a video too long for the limit is not squeezed further. */
const MIN_VIDEO_BPS = 500_000

/**
 * The video bitrate that fits `seconds` of video, plus `audioBps` of sound, into SAVE_LIMIT_BYTES
 * with a tenth to spare: never above `maxBps`, never below MIN_VIDEO_BPS.
 */
export function fitBitrate(seconds: number, maxBps: number, audioBps = 0): number {
  if (!(seconds > 0)) return maxBps
  const fit = (SAVE_LIMIT_BYTES * 8 * 0.9) / seconds - audioBps
  // Rounded down: rounding up could overshoot the budget by a few bytes.
  return Math.floor(Math.max(MIN_VIDEO_BPS, Math.min(maxBps, fit)))
}
