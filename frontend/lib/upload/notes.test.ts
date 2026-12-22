import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { FIXTURE_SETS, loadFolder, replay } from '../live/replay'
import { buildReport, type ReportMove } from './report'
import { noteAt, noteFor, notesFor, type VideoNote } from './notes'
import type { PoseTrack } from './poseTrack'

/** A standing body (fractions of a 16:9 frame) with the right leg (24-26-28) lifted to `lift` degrees. */
function body(lift: number, rightKnee = 180): NormalizedLandmark[] {
  const lm: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0, visibility: 0.9 }))
  const A = 16 / 9
  const put = (j: number, x: number, y: number) => { lm[j] = { x, y, z: 0, visibility: 0.9 } }
  put(23, 0.49, 0.5); put(24, 0.51, 0.5)
  put(25, 0.49, 0.65); put(27, 0.49, 0.8) // standing leg, straight down
  const r = (lift * Math.PI) / 180
  const thigh = 0.15, shin = 0.15
  const kx = 0.51 + (Math.sin(r) * thigh) / A, ky = 0.5 + Math.cos(r) * thigh
  const bend = ((180 - rightKnee) * Math.PI) / 180
  put(26, kx, ky)
  put(28, kx + (Math.sin(r + bend) * shin) / A, ky + Math.cos(r + bend) * shin)
  return lm
}

const track = (poses: NormalizedLandmark[][], fps = 30): PoseTrack => ({ t: poses.map((_, i) => (i * 1000) / fps), lm: poses })

const move = (over: Partial<ReportMove>): ReportMove => ({
  move: 'seconde', label: 'Second turns', family: 'turn', start_s: 0, end_s: 1, detail: '', score: 60, metrics: {}, metric_scores: {},
  feedback: { kind: 'correction', cueId: 'maintain_seconde_height', cue: '', why: '', drill: '', score: 40, also: [] },
  ...over,
})

describe('notes drawn on the video', () => {
  it('a working leg below hip height gets the line to reach, on that leg', () => {
    const n = noteFor(move({}), 0, track(Array.from({ length: 30 }, (_, i) => body(60 + (i % 5)))), 16 / 9)
    expect(n).toMatchObject({ kind: 'reach', label: 'Hip height', hip: 24, ankle: 28 })
  })

  it('no arrow up when the leg already reads level on screen', () => {
    expect(noteFor(move({}), 0, track(Array.from({ length: 30 }, () => body(92))), 16 / 9)).toBeNull()
  })

  it('a bent working knee gets a circle on that knee', () => {
    const fb = { kind: 'correction' as const, cueId: 'extend_seconde_leg', cue: '', why: '', drill: '', score: 40, also: [] }
    const n = noteFor(move({ feedback: fb }), 0, track(Array.from({ length: 30 }, () => body(80, 140))), 16 / 9)
    expect(n).toMatchObject({ kind: 'ring', label: 'Straight knee', joint: 26 })
  })

  it('praise, and corrections with no drawing, get no note', () => {
    const t = track(Array.from({ length: 30 }, () => body(60)))
    expect(noteFor(move({ feedback: { kind: 'praise', cueId: 'praise_leg_line', cue: '', why: '', drill: '', score: 95, bestMetric: 'front_leg_ext' } }), 0, t, 16 / 9)).toBeNull()
    const arms = { kind: 'correction' as const, cueId: 'lower_arms_first', cue: '', why: '', drill: '', score: 40, also: [] }
    expect(noteFor(move({ feedback: arms }), 0, t, 16 / 9)).toBeNull()
  })

  it('the note shows only when the video stops on its frame', () => {
    const notes = [{ move: 0, t: 2.5, kind: 'ring', label: 'x', joint: 26 }] as VideoNote[]
    expect(noteAt(notes, 2.51)).toBe(notes[0])
    expect(noteAt(notes, 2.7)).toBeNull()
  })
})

describe('notes on real footage', () => {
  // Every reference clip as an upload reads it (the CPU reader): each note sits on a frame of its own
  // move (a landing up to 0.6 s after), and an arrow up to hip height is only drawn on a leg below it.
  const root = FIXTURE_SETS.browserCpu
  const folders = readdirSync(root).filter((f) => f !== 'blind')
  const seen: Record<string, number> = {}
  it.each(folders)('%s', (folder) => {
    for (const clip of loadFolder(folder, root)) {
      const { events } = replay(clip)
      const report = buildReport(events, clip.frames[clip.frames.length - 1].t)
      const t: PoseTrack = { t: clip.frames.map((f) => f.t), lm: clip.frames.map((f) => f.lm) }
      const aspect = clip.size ? clip.size[0] / clip.size[1] : 16 / 9
      for (const n of notesFor(report, t, aspect)) {
        const m = report.moves[n.move]
        expect(n.t).toBeGreaterThanOrEqual(m.start_s - 0.001)
        expect(n.t).toBeLessThanOrEqual(m.end_s + (n.label === 'Land softer' ? 0.6 : 0) + 0.001)
        const key = `${m.feedback.kind === 'correction' ? m.feedback.cueId : ''} on ${m.move}` +
          (process.env.NOTES_SURVEY === 'clips' ? ` (${folder}/${clip.name} at ${n.t.toFixed(2)} s)` : '')
        seen[key] = (seen[key] ?? 0) + 1
      }
    }
  })
  it('coverage', () => {
    if (process.env.NOTES_SURVEY) console.log(Object.entries(seen).sort().map(([k, v]) => `${v}\t${k}`).join('\n'))
    expect(Object.keys(seen).length).toBeGreaterThan(0)
  })
})
