// Notes drawn on the results video (the user's idea from the /preview design board, 2026-12-22): for a
// move's correction, the frame that shows it, and on that frame a circle around the joint to fix, or the
// line the leg should reach with an arrow up to it, and a short label ("Hip height").
//
// Everything is read off the saved pose track, so it works on every saved session with a skeleton, and
// nothing about the analysis changes. The label is the cue's `mark` in shared/cues.json; a cue without a
// mark, or without a rule here, gets no drawing (its words still show). A note is only drawn where the
// picture agrees with it: no "lift your leg" arrow on a frame where the leg already reads level.
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import cuesData from '../live/shared/cues.json'
import type { ReportMove, SessionReport } from './report'
import type { PoseTrack } from './poseTrack'

/**
 * - reach: the line at hip height the leg should reach, a circle at the foot and an arrow up to the line;
 * - raise: a circle at the foot and an arrow showing the leg going higher (the goal is above hip height);
 * - ring: a circle around a joint.
 */
export type NoteKind = 'reach' | 'raise' | 'ring'

export interface VideoNote {
  /** The move it is about (index into report.moves). */
  move: number
  /** Seconds into the video: an analysed frame's time. */
  t: number
  kind: NoteKind
  label: string
  /** reach / raise: the leg's hip and ankle. ring: the joint. Landmark indices. */
  hip?: number
  ankle?: number
  joint?: number
}

/** Which leg a note is about, chosen on its frame. */
type Leg =
  | 'high' // the higher leg: the working leg of a kick, an arabesque, a second turn; a tilt's or switch arabesque's lifted leg
  | 'low' // the lower leg: the standing leg, or a leap's dropping back leg
  | 'bent' // the more bent of the two (a leap's front or back knee)
  | 'straight' // the straighter of the two (a stiff landing)

/** Which frame shows it. */
type At =
  | 'top' // a jump's highest point
  | 'peak' // the leg at its highest (kicks)
  | 'typical' // the leg out and fully seen, at its median height (holds and turns)
  | 'land' // the lowest point of the landing after a jump

interface Rule { kind: NoteKind; leg: Leg; at?: At }

const LEAP_TOP: Partial<Rule> = { at: 'top' }
/** A leap's lifted leg: where it is highest, which can come after the hips' top. */
const LEG_PEAK: Partial<Rule> = { at: 'peak' }
/** How each cue is drawn. `at` left out: by the move (a jump's top, a kick's peak, else typical). */
const RULES: Record<string, Rule> = {
  maintain_seconde_height: { kind: 'reach', leg: 'high' },
  // The goal is above hip height (scored best at 95 degrees), so an arrow, not the hip line.
  lift_arabesque_leg: { kind: 'raise', leg: 'high' },
  level_the_leap: { kind: 'reach', leg: 'low', ...LEAP_TOP },
  arabesque_leap_higher: { kind: 'reach', leg: 'high', ...LEG_PEAK },
  russian_lift_legs: { kind: 'reach', leg: 'low', ...LEAP_TOP },
  kick_higher: { kind: 'raise', leg: 'high' },
  tilt_kick_higher: { kind: 'raise', leg: 'high', ...LEG_PEAK },
  illusion_leg_higher: { kind: 'raise', leg: 'high', at: 'peak' },
  extend_seconde_leg: { kind: 'ring', leg: 'high' },
  straighten_arabesque_leg: { kind: 'ring', leg: 'high' },
  kick_straight_knee: { kind: 'ring', leg: 'high' },
  tilt_straight_knee: { kind: 'ring', leg: 'high', ...LEG_PEAK },
  arabesque_leap_straight_back: { kind: 'ring', leg: 'high', ...LEG_PEAK },
  straighten_back_leg: { kind: 'ring', leg: 'bent', ...LEAP_TOP },
  straighten_front_leg: { kind: 'ring', leg: 'bent', ...LEAP_TOP },
  straighten_standing_leg: { kind: 'ring', leg: 'low' },
  floater_straight_leg: { kind: 'ring', leg: 'low' },
  land_through_plie: { kind: 'ring', leg: 'straight', at: 'land' },
}

const MARKS: Record<string, string | undefined> = Object.fromEntries(
  Object.entries(cuesData as Record<string, { mark?: string }>).map(([k, v]) => [k, v.mark]),
)

const KICKS = new Set(['frontBattement', 'sideBattement', 'fanKick'])

// MediaPipe landmarks: [hip, knee, ankle] per side.
const LEGS = [[23, 25, 27], [24, 26, 28]] as const
const SEEN = 0.5
const deg = (r: number) => (r * 180) / Math.PI

interface Frame { i: number; t: number; lm: NormalizedLandmark[] }

/** The leg's angle from straight down, degrees: 0 hanging, 90 level with the hip, 180 straight up. */
function elevation(lm: NormalizedLandmark[], leg: number, aspect: number) {
  const [h, , a] = LEGS[leg]
  return deg(Math.atan2(Math.abs((lm[a].x - lm[h].x) * aspect), lm[a].y - lm[h].y))
}
/** Hip to ankle, in frame heights. */
function legLength(lm: NormalizedLandmark[], leg: number, aspect: number) {
  const [h, , a] = LEGS[leg]
  return Math.hypot((lm[a].x - lm[h].x) * aspect, lm[a].y - lm[h].y)
}
/** The knee's angle on screen, degrees (180 straight). */
function kneeAngle(lm: NormalizedLandmark[], leg: number, aspect: number) {
  const [h, k, a] = LEGS[leg]
  const ux = (lm[h].x - lm[k].x) * aspect, uy = lm[h].y - lm[k].y
  const vx = (lm[a].x - lm[k].x) * aspect, vy = lm[a].y - lm[k].y
  const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
  return deg(Math.acos(Math.max(-1, Math.min(1, c))))
}
const legSeen = (lm: NormalizedLandmark[], leg: number) => LEGS[leg].every((j) => (lm[j].visibility ?? 0) >= SEEN)
const hipY = (lm: NormalizedLandmark[]) => (lm[23].y + lm[24].y) / 2
/** The higher leg on this frame, 0 or 1. */
const higher = (lm: NormalizedLandmark[], aspect: number) => (elevation(lm, 0, aspect) >= elevation(lm, 1, aspect) ? 0 : 1)

/** The analysed frames from `fromS` to `toS` with both legs seen. */
function framesIn(track: PoseTrack, fromS: number, toS: number): Frame[] {
  const out: Frame[] = []
  for (let i = 0; i < track.t.length; i++) {
    const t = track.t[i] / 1000
    if (t < fromS) continue
    if (t > toS) break
    const lm = track.lm[i]
    if (lm && lm.length >= 33 && legSeen(lm, 0) && legSeen(lm, 1)) out.push({ i, t, lm })
  }
  return out
}

/** The frame that shows the move's fault. */
function pickFrame(frames: Frame[], at: At, aspect: number): Frame | null {
  if (!frames.length) return null
  if (at === 'top' || at === 'land') {
    let top = frames[0]
    for (const f of frames) if (hipY(f.lm) < hipY(top.lm)) top = f
    if (at === 'top') return top
    // The landing: the hips' lowest point in the half second after the top.
    let low: Frame | null = null
    for (const f of frames) if (f.t > top.t && f.t <= top.t + 0.6 && (!low || hipY(f.lm) > hipY(low.lm))) low = f
    return low
  }
  const lift = (f: Frame) => elevation(f.lm, higher(f.lm, aspect), aspect)
  if (at === 'peak') return frames.reduce((a, b) => (lift(b) > lift(a) ? b : a))
  // Typical: the leg out (45+ degrees) and seen at nearly its full length (not pointing at the camera),
  // then the median height among those frames.
  const len = (f: Frame) => legLength(f.lm, higher(f.lm, aspect), aspect)
  const longest = Math.max(...frames.map(len))
  const out = frames.filter((f) => lift(f) >= 45 && len(f) >= 0.85 * longest).sort((a, b) => lift(a) - lift(b))
  return out.length ? out[Math.floor(out.length / 2)] : null
}

function pickLeg(lm: NormalizedLandmark[], leg: Leg, aspect: number): number {
  const hi = higher(lm, aspect)
  if (leg === 'high') return hi
  if (leg === 'low') return 1 - hi
  const k0 = kneeAngle(lm, 0, aspect), k1 = kneeAngle(lm, 1, aspect)
  if (leg === 'bent') return k0 <= k1 ? 0 : 1
  return k0 >= k1 ? 0 : 1
}

/** The note for one move, or null when its correction has no drawing or the picture doesn't show it. */
export function noteFor(move: ReportMove, index: number, track: PoseTrack, aspect: number): VideoNote | null {
  const fb = move.feedback
  if (fb.kind !== 'correction' || !move.move) return null
  const rule = RULES[fb.cueId]
  const label = MARKS[fb.cueId]
  if (!rule || !label) return null
  const at: At = rule.at ?? (move.family === 'leap' ? 'top' : KICKS.has(move.move) ? 'peak' : 'typical')
  // A landing runs past the move's end.
  const frames = framesIn(track, move.start_s, move.end_s + (at === 'land' ? 0.6 : 0))
  const f = pickFrame(frames, at, aspect)
  if (!f) return null
  const leg = pickLeg(f.lm, rule.leg, aspect)
  const [hip, knee, ankle] = LEGS[leg]
  const lift = elevation(f.lm, leg, aspect)
  if (rule.kind === 'reach') {
    // Already level on screen (the score may be read in 3-D): an arrow up would contradict the picture.
    if (lift >= 85) return null
    return { move: index, t: f.t, kind: 'reach', label, hip, ankle }
  }
  if (rule.kind === 'raise') {
    if (lift >= 165) return null
    return { move: index, t: f.t, kind: 'raise', label, hip, ankle }
  }
  return { move: index, t: f.t, kind: 'ring', label, joint: knee }
}

/**
 * The notes for a session: one per move whose correction can be drawn. `aspect` is the video's width
 * over its height (the track's points are fractions of the frame).
 */
export function notesFor(report: SessionReport, track: PoseTrack | null, aspect: number): VideoNote[] {
  if (!track || report.legacy) return []
  return report.moves.flatMap((m, i) => {
    const n = noteFor(m, i, track, aspect)
    return n ? [n] : []
  })
}

/** The note on screen at `s` seconds, if the video is stopped on one. */
export function noteAt(notes: VideoNote[], s: number): VideoNote | null {
  return notes.find((n) => Math.abs(n.t - s) <= 0.08) ?? null
}
