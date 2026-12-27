// Turn shapes: what the working leg does on each rotation of a turn sequence, so a sequence is named the
// way it was danced, in any order: "3 pencil turns + 3 held attitude turns + 3 leg hold turns",
// "2 leg hold turns", "4 attitude turns + 2 pirouettes". Added 2026-12-22 for leg hold, pencil and
// attitude turns (the user: "these turns don't necessarily have to all be together, they can always be
// put into different combos").
//
// What tells the shapes apart (measured per rotation on the user's six leg hold clips and on every turn of
// the reference footage, 500+ rotations; see videos/reference/turn shapes - research.md):
//   leg hold       the working ankle above the shoulders with a wrist at the shin. Leg hold rotations read
//                  this on 29-94% of frames; no rotation of any other turn on the footage did, once.
//   held attitude  the knee bent, the thigh above hip level and a hand at the foot (the foot held to the
//                  pelvis). Wrist at the foot on 50-58% of frames; other turns at most 13%.
//   attitude       the classic one: the thigh lifted and the leg pointing behind (140 degrees in the chest's
//                  frame, where second turns never read past 110), the foot away from the standing knee
//                  (which a passé's foot touches), the standing leg straight. The knee does not count:
//                  seen while turning, a back attitude's knee reads 155-170 degrees, like a straight leg.
//   front attitude the knee bent (115-150) and the thigh lifted in front (20-40 degrees in the chest's
//                  frame), the foot away from the standing knee, never read as a second turn. The ends of
//                  second turn sequences (the leg coming in) read like it, so it is not named in a
//                  sequence with second turns. Calibrated 2026-12-26 on four attitude clips (two front,
//                  two back) against every turn on the footage, on all three pose readers.
//   pencil         both legs straight and the standing knee never bending (no plié: second turns plié
//                  between turns), the working leg held low and in front, foot off the floor. The few
//                  low, straight-legged rotations of other turns (the start of a second turn, a chaîné
//                  step, a piqué) had the leg out to the side or behind.
//   low pencil     the user's own pencil turns (2026-12-26) hold the working foot just off the floor: the
//                  thigh reads 13-30 degrees, like the end of any turn, a chaîné step or a walk round, so
//                  a rotation alone cannot tell. The whole sequence can (lowPencil): the same foot up all
//                  the way round and never put down, both knees straight, no passé or leg out to the side,
//                  turning in place. On the footage only the pencils passed, plus a walk round right after
//                  a russian landing (which the move engine drops as the spin out of the russian).
// The higher pencil (thigh 35-58) is from one dancer's 3 rotations, still provisional.
//
// A sequence with no leg hold, attitude or pencil rotation is left to the classifier as before, so every
// existing turn reads exactly as it did.
import type { Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision'
import { angleAt, angleAt3, kneeReading, legElevation, type Point3 } from './geometry'

const L_SHOULDER = 11, R_SHOULDER = 12
const L_WRIST = 15, R_WRIST = 16
const L_HIP = 23, R_HIP = 24
const L_KNEE = 25, R_KNEE = 26
const L_ANKLE = 27, R_ANKLE = 28

export type TurnShape = 'legHold' | 'heldAttitude' | 'attitude' | 'frontAttitude' | 'pencil' | 'second' | 'pirouette'
/** The shapes this module names; second turns and pirouettes are the classifier's. */
export const NEW_SHAPES: ReadonlySet<TurnShape> = new Set(['legHold', 'heldAttitude', 'attitude', 'frontAttitude', 'pencil'])
/** The move a shape belongs to: every kind of attitude is an attitude turn. */
export const shapeMove = (s: TurnShape): TurnShape => (s === 'heldAttitude' || s === 'frontAttitude' ? 'attitude' : s)

export interface ShapeConfig {
  /** Leg hold: ankle above the shoulders with a wrist within holdWristTorso of the shin, on this share. */
  holdShare: number
  holdWristTorso: number
  /** ...or a wrist at the foot on gripShareHigh of the frames with the thigh this high (the leg going up). */
  gripShareHigh: number
  holdRisingThighDeg: number
  /** Held attitude: a wrist at the foot on this share, the knee bent to at most bentKneeDeg, the thigh up. */
  heldGripShare: number
  bentKneeDeg: number
  heldMinThighDeg: number
  /** Attitude: the thigh lifted, the leg behind (chest frame, 180 = straight behind), the foot away from the standing knee. */
  attitudeMinThighDeg: number
  attitudeMinBehindDeg: number
  attitudeMinFootGap: number
  /** Either attitude: the standing knee straight (median) and the feet not both down on most of the rotation. */
  attitudeMinSupportKneeDeg: number
  attitudeMaxDownShare: number
  /** Front attitude: the knee bent between these, the thigh this high, the leg pointing at most this far from straight ahead. */
  frontAttitudeMinKneeDeg: number
  frontAttitudeMaxKneeDeg: number
  frontAttitudeMinThighDeg: number
  frontAttitudeMaxThighDeg: number
  frontAttitudeMaxFrontDeg: number
  /** Pencil: both knees straight (the standing one at its 10th percentile), the leg low and in front. */
  pencilMinKneeDeg: number
  pencilMinThighDeg: number
  pencilMaxThighDeg: number
  pencilMaxThighHighDeg: number
  pencilMaxFrontDeg: number
  /** Low pencil, over the whole sequence (feet heights in torso lengths above the floor, over its middle: this share is cut from each end). */
  lowPencilTrim: number
  /** At most this share of any rotation in passé, or with the leg out (second), and at most this much travel. */
  lowPencilMaxPasseShare: number
  lowPencilMaxStateShare: number
  lowPencilMaxTravel: number
  lowPencilMinKneeDeg: number
  lowPencilMinUpShare: number
  lowPencilMinLift: number
  lowPencilMinFootHeight: number
  lowPencilTouchHeight: number
  lowPencilMaxTouchShare: number
  lowPencilMaxStandingTravel: number
  /** A first rotation whose thigh rose at least this high is the leg going up into the shape after it. */
  riseThighDeg: number
  /** Second turns and pirouettes, by the classifier's per-frame states. */
  secondShare: number
  passeShare: number
  /** In true proportions, x over the frame's aspect. */
  aspect: number
}

export const DEFAULT_SHAPE_CONFIG: ShapeConfig = {
  holdShare: 0.2,
  holdWristTorso: 0.45,
  gripShareHigh: 0.5,
  holdRisingThighDeg: 115,
  heldGripShare: 0.3,
  bentKneeDeg: 125,
  heldMinThighDeg: 70,
  // Back attitudes read 40-81 (one in a long skirt 40-46), behind 123-145, foot gap 0.53-0.99. The closest
  // other rotations: piqué turns with the foot behind (gap 0.43-0.44), second turns (behind at most 109).
  attitudeMinThighDeg: 40,
  attitudeMinBehindDeg: 115,
  attitudeMinFootGap: 0.5,
  attitudeMinSupportKneeDeg: 140,
  attitudeMaxDownShare: 0.55,
  // Front attitudes read knee 113-149, thigh 52-84, behind 22-38, foot gap 0.52-0.75. Pirouettes: knee
  // mostly under 120 and the foot at the standing knee (gap under 0.5 on 75% of them); second turns: knee
  // 146-169 and read as second.
  frontAttitudeMinKneeDeg: 110,
  frontAttitudeMaxKneeDeg: 155,
  frontAttitudeMinThighDeg: 45,
  // A second turn at 15 fps, the leg out at hip height with the knee reading bent, read 90-94.
  frontAttitudeMaxThighDeg: 88,
  frontAttitudeMaxFrontDeg: 60,
  pencilMinKneeDeg: 155,
  // Pencils read 47-51 degrees; rotations of other turns that look like a pencil otherwise (the leg nearly
  // down at the end of a turn, a chaîné on the browser's readers, second turns at 15 fps) read 14-19.
  pencilMinThighDeg: 35,
  pencilMaxThighDeg: 58,
  pencilMaxThighHighDeg: 70,
  pencilMaxFrontDeg: 60,
  // The user's pencils (single to triple, both sides, three pose readers, 30 and 15 fps) against every other
  // turn: passé and leg-out shares at most 13%, knees 156-163; over the middle 70% of the sequence the same
  // foot up on 68-94% of frames, 0.07-0.31 above the other foot and 0.10-0.39 off the floor (median), down
  // on at most 33% of frames; the standing foot moving at most 0.48 torso lengths. Chaînés and walking
  // turns put the foot down on 36-100% of frames, travel 1+ torso lengths, or lift it 0.05 or less.
  lowPencilTrim: 0.15,
  // A piqué at 15 fps read passé on 16% of a rotation and travelled 1.8 torso lengths; the pencils read
  // passé on none and travelled at most 0.8.
  lowPencilMaxPasseShare: 0.1,
  lowPencilMaxStateShare: 0.2,
  lowPencilMaxTravel: 1.1,
  lowPencilMinKneeDeg: 150,
  lowPencilMinUpShare: 0.65,
  lowPencilMinLift: 0.07,
  lowPencilMinFootHeight: 0.1,
  lowPencilTouchHeight: 0.05,
  lowPencilMaxTouchShare: 0.35,
  lowPencilMaxStandingTravel: 0.6,
  riseThighDeg: 100,
  secondShare: 0.25,
  passeShare: 0.4,
  aspect: 16 / 9,
}

export interface ShapeFrame {
  lm: NormalizedLandmark[]
  world?: Landmark[]
  theta: number
  /** The classifier's leg state: P passé, E extended, R raised, D both down, A both up. */
  state: string
  /** Each foot's height above the floor, in torso lengths (for the low pencil). */
  hL?: number
  hR?: number
}

/** One rotation's readings (medians unless said), and the shape they make. */
export interface RotationShape {
  shape: TurnShape | null
  /** Frame indices into the sequence. */
  idx: number[]
  kneeW: number
  kneeS: number
  kneeSLow: number
  thigh: number
  thighHigh: number
  leg: number
  hold: number
  grip: number
  footGap: number
  behind: number
  lean: number
  /** Shares of the rotation's frames in each of the classifier's leg states. */
  eShare: number
  pShare: number
  dShare: number
}

export interface ShapeSegment {
  shape: TurnShape
  turns: number
  /** Frame indices of its rotations. */
  idx: number[]
}

const med = (xs: number[]): number => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b)
  return s.length ? s[s.length >> 1] : NaN
}
const pct = (xs: number[], q: number): number => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b)
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN
}
const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z
const norm = (v: Point3) => Math.hypot(v.x, v.y, v.z)
const deg = (r: number) => (r * 180) / Math.PI

interface FrameReading {
  kneeW: number
  kneeS: number
  thigh: number
  leg: number
  hold: boolean
  grip: boolean
  footGap: number
  behind: number
  lean: number
}

function readFrame(f: ShapeFrame, working: 'L' | 'R', c: ShapeConfig): FrameReading | null {
  const lm = f.lm, w = f.world
  if (!w) return null
  const W = working === 'L' ? { h: L_HIP, k: L_KNEE, a: L_ANKLE } : { h: R_HIP, k: R_KNEE, a: R_ANKLE }
  const S = working === 'L' ? { h: R_HIP, k: R_KNEE, a: R_ANKLE } : { h: L_HIP, k: L_KNEE, a: L_ANKLE }
  const P = (i: number) => ({ x: lm[i].x * c.aspect, y: lm[i].y })
  const torso = Math.hypot((P(L_SHOULDER).x + P(R_SHOULDER).x - P(L_HIP).x - P(R_HIP).x) / 2,
    (P(L_SHOULDER).y + P(R_SHOULDER).y - P(L_HIP).y - P(R_HIP).y) / 2)
  if (torso < 1e-6) return null
  const knee = (j: typeof W) => kneeReading(angleAt3(w[j.k], w[j.h], w[j.a]), angleAt(P(j.k), P(j.h), P(j.a)))
  // A wrist at the working foot, or (for a leg hold, where the hand may hold the calf) anywhere up the shin.
  const ankle = P(W.a)
  const shin = { x: (P(W.a).x + P(W.k).x) / 2, y: (P(W.a).y + P(W.k).y) / 2 }
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) / torso
  const toFoot = Math.min(...[L_WRIST, R_WRIST].map((i) => dist(P(i), ankle)))
  const toShin = Math.min(toFoot, ...[L_WRIST, R_WRIST].map((i) => dist(P(i), shin)))
  const shoulderY = (lm[L_SHOULDER].y + lm[R_SHOULDER].y) / 2
  // The working foot from the standing knee, in standing-leg lengths (3-D): a passé's foot touches it.
  const legLen = norm(sub(w[S.h], w[S.k])) + norm(sub(w[S.k], w[S.a]))
  // Where the working leg points, in the chest's own frame: 0 straight ahead, 90 to the side, 180 behind.
  const up = sub({ x: (w[L_SHOULDER].x + w[R_SHOULDER].x) / 2, y: (w[L_SHOULDER].y + w[R_SHOULDER].y) / 2, z: (w[L_SHOULDER].z + w[R_SHOULDER].z) / 2 },
    { x: (w[L_HIP].x + w[R_HIP].x) / 2, y: (w[L_HIP].y + w[R_HIP].y) / 2, z: (w[L_HIP].z + w[R_HIP].z) / 2 })
  const un = norm(up)
  let behind = NaN
  let lean = NaN
  if (un > 1e-6) {
    const U = { x: up.x / un, y: up.y / un, z: up.z / un }
    const r = sub(w[R_SHOULDER], w[L_SHOULDER])
    const fwd = { x: U.y * r.z - U.z * r.y, y: U.z * r.x - U.x * r.z, z: U.x * r.y - U.y * r.x }
    const lg = sub(w[W.a], w[W.h])
    const along = dot(lg, U)
    const flat = { x: lg.x - U.x * along, y: lg.y - U.y * along, z: lg.z - U.z * along }
    const fn = norm(fwd), ln = norm(flat)
    if (fn > 1e-6 && ln > 1e-6) behind = deg(Math.acos(Math.max(-1, Math.min(1, dot(flat, fwd) / (fn * ln)))))
    // The torso tipped toward the working leg (degrees, + toward it): the shoulders' sideways shift off
    // vertical, along the leg's horizontal direction. World up is -y.
    const lh = Math.hypot(lg.x, lg.z)
    if (lh > 1e-6) lean = deg(Math.asin(Math.max(-1, Math.min(1, (U.x * lg.x + U.z * lg.z) / lh))))
  }
  return {
    kneeW: knee(W),
    kneeS: knee(S),
    thigh: legElevation(lm, w, W.h, W.k),
    leg: legElevation(lm, w, W.h, W.a),
    hold: lm[W.a].y < shoulderY && toShin < c.holdWristTorso,
    grip: toFoot < c.holdWristTorso,
    footGap: legLen > 1e-6 ? norm(sub(w[W.a], w[S.k])) / legLen : NaN,
    behind,
    lean,
  }
}

function shapeOf(r: Omit<RotationShape, 'shape' | 'idx'>, c: ShapeConfig): TurnShape | null {
  const { eShare, pShare } = r
  if (r.hold >= c.holdShare || (r.grip >= c.gripShareHigh && r.thigh >= c.holdRisingThighDeg)) return 'legHold'
  if (r.grip >= c.heldGripShare && r.kneeW <= c.bentKneeDeg && r.thigh >= c.heldMinThighDeg) return 'heldAttitude'
  const attitudeBase = r.kneeS >= c.attitudeMinSupportKneeDeg && r.dShare <= c.attitudeMaxDownShare &&
    r.footGap >= c.attitudeMinFootGap && r.grip < c.heldGripShare
  if (attitudeBase && r.behind >= c.attitudeMinBehindDeg && r.thigh >= c.attitudeMinThighDeg) return 'attitude'
  if (attitudeBase && r.kneeW >= c.frontAttitudeMinKneeDeg && r.kneeW <= c.frontAttitudeMaxKneeDeg &&
      r.thigh >= c.frontAttitudeMinThighDeg && r.thigh <= c.frontAttitudeMaxThighDeg && r.behind <= c.frontAttitudeMaxFrontDeg && eShare < c.secondShare) return 'frontAttitude'
  if (r.kneeW >= c.pencilMinKneeDeg && r.kneeSLow >= c.pencilMinKneeDeg && r.thigh >= c.pencilMinThighDeg &&
      r.thigh <= c.pencilMaxThighDeg && r.thighHigh <= c.pencilMaxThighHighDeg && r.behind <= c.pencilMaxFrontDeg) return 'pencil'
  // A leg out to the side is a second turn; one pointing behind is not (second turns read at most 109).
  if (eShare >= c.secondShare) return r.behind >= c.attitudeMinBehindDeg ? null : 'second'
  if (pShare >= c.passeShare) return 'pirouette'
  return null
}

/**
 * Each rotation of the sequence (counted from where it started, as floaterTurns counts them) and its
 * shape. `rotations` is the sequence's whole turns.
 */
export function rotationShapes(
  frames: readonly ShapeFrame[],
  rotations: number,
  working: 'L' | 'R',
  config: Partial<ShapeConfig> = {},
): RotationShape[] {
  const c = { ...DEFAULT_SHAPE_CONFIG, ...config }
  if (!frames.length) return []
  const t0 = frames[0].theta
  const prog = frames.map((f) => Math.abs(f.theta - t0))
  const reads = frames.map((f) => readFrame(f, working, c))
  const out: RotationShape[] = []
  for (let k = 0; k < rotations; k++) {
    const idx = prog.map((p, i) => (p >= k * 360 && (p < (k + 1) * 360 || k === rotations - 1) ? i : -1)).filter((i) => i >= 0)
    const rs = idx.map((i) => reads[i]).filter((x): x is FrameReading => x !== null)
    if (rs.length < 3) {
      out.push({ shape: null, idx, kneeW: NaN, kneeS: NaN, kneeSLow: NaN, thigh: NaN, thighHigh: NaN, leg: NaN, hold: 0, grip: 0, footGap: NaN, behind: NaN, lean: NaN, eShare: 0, pShare: 0, dShare: 0 })
      continue
    }
    const share = (f: (x: FrameReading) => boolean) => rs.filter(f).length / rs.length
    const r = {
      kneeW: med(rs.map((x) => x.kneeW)),
      kneeS: med(rs.map((x) => x.kneeS)),
      kneeSLow: pct(rs.map((x) => x.kneeS), 0.1),
      thigh: med(rs.map((x) => x.thigh)),
      thighHigh: pct(rs.map((x) => x.thigh), 0.85),
      leg: med(rs.map((x) => x.leg)),
      hold: share((x) => x.hold),
      grip: share((x) => x.grip),
      footGap: med(rs.map((x) => x.footGap)),
      behind: med(rs.map((x) => x.behind)),
      lean: med(rs.map((x) => x.lean)),
    }
    const eShare = idx.filter((i) => frames[i].state === 'E').length / idx.length
    const pShare = idx.filter((i) => frames[i].state === 'P').length / idx.length
    const dShare = idx.filter((i) => frames[i].state === 'D' || frames[i].state === 'A').length / idx.length
    out.push({ ...r, eShare, pShare, dShare, shape: shapeOf({ ...r, eShare, pShare, dShare }, c), idx })
  }
  return out
}

/**
 * The sequence as runs of one shape each, or null when no rotation was a leg hold, attitude or pencil
 * (the classifier names those sequences as before). Rotations without a clear shape join the run before
 * them (the first ones, the run after); a first rotation in which the leg rose into the leg hold or
 * attitude after it is part of that turn ("6 leg hold turns starting from a prep").
 */
export function shapeSegments(rots: readonly RotationShape[], config: Partial<ShapeConfig> = {}): ShapeSegment[] | null {
  const c = { ...DEFAULT_SHAPE_CONFIG, ...config }
  if (!rots.some((r) => r.shape && NEW_SHAPES.has(r.shape))) return null
  const shapes = rots.map((r) => r.shape)
  // In a sequence with second turns, a front attitude reading is the leg coming in or going out.
  if (shapes.includes('second')) for (let i = 0; i < shapes.length; i++) if (shapes[i] === 'frontAttitude') shapes[i] = null
  if (!shapes.some((s) => s && NEW_SHAPES.has(s))) return null
  if (shapes.length >= 2 && shapes[0] !== shapes[1] && shapes[1] && (shapes[1] === 'legHold' || shapes[1] === 'attitude' || shapes[1] === 'heldAttitude' || shapes[1] === 'frontAttitude') &&
      (shapes[0] === null || shapes[0] === 'second' || shapes[0] === 'pirouette') && rots[0].thighHigh >= c.riseThighDeg) {
    shapes[0] = shapes[1]
  }
  // A first rotation read as an attitude before a leg hold or held attitude is the leg on its way up.
  if (shapes.length >= 2 && (shapes[0] === 'attitude' || shapes[0] === 'frontAttitude') && (shapes[1] === 'legHold' || shapes[1] === 'heldAttitude')) {
    shapes[0] = shapes[1]
  }
  for (let i = 0; i < shapes.length; i++) if (!shapes[i] && i > 0) shapes[i] = shapes[i - 1]
  for (let i = shapes.length - 1; i >= 0; i--) if (!shapes[i] && i < shapes.length - 1) shapes[i] = shapes[i + 1]
  const segs: ShapeSegment[] = []
  shapes.forEach((s, i) => {
    if (!s) return
    const last = segs[segs.length - 1]
    if (last && last.shape === s) { last.turns++; last.idx.push(...rots[i].idx) }
    else segs.push({ shape: s, turns: 1, idx: [...rots[i].idx] })
  })
  return segs.length ? segs : null
}

/**
 * A whole sequence of low pencil turns (see the header), with the working leg: the foot that stays up.
 * Null when it is not one.
 */
export function lowPencil(
  frames: readonly ShapeFrame[],
  rots: readonly RotationShape[],
  /** How far the body travelled over the sequence, in torso lengths. */
  travel: number,
  config: Partial<ShapeConfig> = {},
): { working: 'L' | 'R' } | null {
  const c = { ...DEFAULT_SHAPE_CONFIG, ...config }
  if (!rots.length || !frames.length) return null
  if (rots.some((r) => r.eShare > c.lowPencilMaxStateShare || r.pShare > c.lowPencilMaxPasseShare)) return null
  if (!(travel <= c.lowPencilMaxTravel)) return null
  // The feet over the middle of the sequence: it starts with the push off the floor and ends landing.
  const trim = Math.floor(frames.length * c.lowPencilTrim)
  const midFrames = frames.slice(trim, frames.length - trim)
  const feet = midFrames.filter((f) => Number.isFinite(f.hL) && Number.isFinite(f.hR))
  if (feet.length < 0.8 * midFrames.length || feet.length < 5) return null
  const lUp = feet.filter((f) => f.hL! > f.hR!).length / feet.length
  const working: 'L' | 'R' = lUp >= 0.5 ? 'L' : 'R'
  const up = feet.map((f) => (working === 'L' ? f.hL! : f.hR!))
  const down = feet.map((f) => (working === 'L' ? f.hR! : f.hL!))
  if (Math.max(lUp, 1 - lUp) < c.lowPencilMinUpShare) return null
  if (!(med(up.map((u, i) => u - down[i])) >= c.lowPencilMinLift)) return null
  if (!(med(up) >= c.lowPencilMinFootHeight)) return null
  if (up.filter((u) => u < c.lowPencilTouchHeight).length / up.length > c.lowPencilMaxTouchShare) return null
  const W = working === 'L' ? { h: L_HIP, k: L_KNEE, a: L_ANKLE } : { h: R_HIP, k: R_KNEE, a: R_ANKLE }
  const S = working === 'L' ? { h: R_HIP, k: R_KNEE, a: R_ANKLE } : { h: L_HIP, k: L_KNEE, a: L_ANKLE }
  const world = frames.filter((f) => f.world).map((f) => f.world!)
  if (world.length < 0.8 * frames.length) return null
  if (!(med(world.map((w) => angleAt3(w[W.k], w[W.h], w[W.a]))) >= c.lowPencilMinKneeDeg)) return null
  if (!(med(world.map((w) => angleAt3(w[S.k], w[S.h], w[S.a]))) >= c.lowPencilMinKneeDeg)) return null
  // Turning in place: the standing foot's spread across the picture, in torso lengths.
  const torso = med(frames.map(({ lm }) => Math.hypot((lm[L_SHOULDER].x + lm[R_SHOULDER].x - lm[L_HIP].x - lm[R_HIP].x) / 2 * c.aspect,
    (lm[L_SHOULDER].y + lm[R_SHOULDER].y - lm[L_HIP].y - lm[R_HIP].y) / 2)))
  const xs = frames.map(({ lm }) => lm[S.a].x * c.aspect)
  if (!(torso > 1e-6) || (pct(xs, 0.9) - pct(xs, 0.1)) / torso > c.lowPencilMaxStandingTravel) return null
  return { working }
}

const SHAPE_NAME: Record<TurnShape, [string, string]> = {
  legHold: ['leg hold turn', 'leg hold turns'],
  heldAttitude: ['held attitude turn', 'held attitude turns'],
  attitude: ['attitude turn', 'attitude turns'],
  frontAttitude: ['front attitude turn', 'front attitude turns'],
  pencil: ['pencil turn', 'pencil turns'],
  second: ['second turn', 'second turns'],
  pirouette: ['pirouette', 'pirouettes'],
}

/** "3 pencil turns + 3 held attitude turns + 3 leg hold turns". */
export function comboText(segs: ReadonlyArray<{ shape: TurnShape; turns: number }>): string {
  return segs.map((s) => `${s.turns} ${SHAPE_NAME[s.shape][s.turns === 1 ? 0 : 1]}`).join(' + ')
}

/** Which move a combo is: the leg hold, attitude or pencil shape with the most turns (the later one on a tie). */
export function mainShape(segs: ReadonlyArray<{ shape: TurnShape; turns: number }>): 'legHold' | 'attitude' | 'pencil' {
  const totals = new Map<'legHold' | 'attitude' | 'pencil', { turns: number; last: number }>()
  segs.forEach((s, i) => {
    const k = shapeMove(s.shape)
    if (k !== 'legHold' && k !== 'attitude' && k !== 'pencil') return
    const t = totals.get(k) ?? { turns: 0, last: -1 }
    totals.set(k, { turns: t.turns + s.turns, last: i })
  })
  let best: 'legHold' | 'attitude' | 'pencil' = 'legHold'
  let bt = -1, bl = -1
  for (const [k, t] of totals) if (t.turns > bt || (t.turns === bt && t.last > bl)) { best = k; bt = t.turns; bl = t.last }
  return best
}

/**
 * The critique of a leg hold, attitude or pencil turn, over the frames of its own rotations. From the
 * technique (videos/reference/*\/research.md) and the user's rules: knees fully locked (every move), and
 * for a leg hold the held leg straight and all the way up with the torso upright (the user's approved
 * corrections, 2026-12-22).
 */
export function shapeMetrics(
  move: 'legHold' | 'attitude' | 'pencil',
  frames: readonly ShapeFrame[],
  idx: readonly number[],
  working: 'L' | 'R',
  config: Partial<ShapeConfig> = {},
): Record<string, number | null> {
  const c = { ...DEFAULT_SHAPE_CONFIG, ...config }
  const rs = idx.map((i) => readFrame(frames[i], working, c)).filter((x): x is FrameReading => x !== null)
  if (rs.length < 3) return {}
  const m = (f: (x: FrameReading) => number) => {
    const v = med(rs.map(f))
    return Number.isFinite(v) ? v : null
  }
  if (move === 'legHold') {
    // Only the frames where the leg is held up: on the way up and down the knee and height are not the hold.
    const held = rs.filter((x) => x.hold)
    const hm = (f: (x: FrameReading) => number) => {
      const v = med((held.length >= 3 ? held : rs).map(f))
      return Number.isFinite(v) ? v : null
    }
    return {
      leghold_support_knee: m((x) => x.kneeS),
      leghold_leg_knee: hm((x) => x.kneeW),
      leghold_leg_height: hm((x) => x.leg),
      leghold_torso_lean: hm((x) => x.lean),
    }
  }
  if (move === 'attitude') {
    // Only the standing knee. The thigh's height is not critiqued: on the user's four attitude clips, all
    // with the knee at about hip height, it read 52-87 (a front or back leg points toward or away from
    // the camera and reads low), so every one would have been told to lift the knee.
    return { attitude_support_knee: m((x) => x.kneeS) }
  }
  return {
    pencil_support_knee: m((x) => x.kneeS),
    pencil_leg_knee: m((x) => x.kneeW),
  }
}
