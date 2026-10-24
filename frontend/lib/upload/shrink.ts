// An upload too big to store (SAVE_LIMIT_BYTES) is re-encoded in the browser before it is saved:
// H.264 at most 1280 px on its long side, at a bitrate that fits its length, with AAC sound when the
// browser can encode it. The timing is untouched, so the pose track drawn over it still lines up.
// Mediabunny (WebCodecs) does this faster than real time; it is only loaded when a video needs it.
import { SAVE_LIMIT_BYTES, fitBitrate } from '../media/saveLimit'

const MAX_SIDE = 1280
const MAX_VIDEO_BPS = 4_000_000
const AUDIO_BPS = 128_000

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/** The video could not be made small enough to save; the message says so in the app's words. */
export class ShrinkError extends Error {}

const TOO_BIG = 'I could not make this video small enough to save. Try a shorter clip.'

/**
 * `file` itself when it already fits, else a smaller MP4 of it. `onProgress` gets 0..1 for each try
 * (a rare second, lower-bitrate try starts the bar again).
 */
export async function shrinkForSaving(file: File, onProgress?: (fraction: number) => void): Promise<File> {
  if (file.size <= SAVE_LIMIT_BYTES) return file
  const mb = await import('mediabunny')
  const name = file.name.replace(/\.[^.]+$/, '') + '.mp4'

  // The first try aims for the limit from the video's length; if the encoder overshoots, the second
  // aims 40% lower.
  let bitrate: number | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) })
    try {
      const track = await input.getPrimaryVideoTrack()
      if (!track || !(await track.canDecode())) throw new ShrinkError(TOO_BIG)
      const scale = Math.min(1, MAX_SIDE / Math.max(track.displayWidth, track.displayHeight))
      const width = even(track.displayWidth * scale)
      const height = even(track.displayHeight * scale)
      const sound = await mb.canEncodeAudio('aac', { bitrate: AUDIO_BPS })
      bitrate ??= fitBitrate(await input.computeDuration(), MAX_VIDEO_BPS, sound ? AUDIO_BPS : 0)
      if (!(await mb.canEncodeVideo('avc', { width, height, bitrate }))) throw new ShrinkError(TOO_BIG)

      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() })
      const conversion = await mb.Conversion.init({
        input,
        output,
        video: { width, height, fit: 'fill', codec: 'avc', bitrate, forceTranscode: true },
        audio: sound ? { codec: 'aac', bitrate: AUDIO_BPS } : { discard: true },
      })
      if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.isVideoTrack())) throw new ShrinkError(TOO_BIG)
      conversion.onProgress = (p) => onProgress?.(Math.min(1, p))
      await conversion.execute()

      const buffer = output.target.buffer
      if (buffer && buffer.byteLength <= SAVE_LIMIT_BYTES) {
        onProgress?.(1)
        return new File([buffer], name, { type: 'video/mp4' })
      }
      bitrate = Math.round(bitrate * 0.6)
    } catch (e) {
      if (e instanceof ShrinkError) throw e
      console.error('[upload] shrinking the video failed', e)
      throw new ShrinkError(TOO_BIG)
    } finally {
      input.dispose()
    }
  }
  throw new ShrinkError(TOO_BIG)
}
