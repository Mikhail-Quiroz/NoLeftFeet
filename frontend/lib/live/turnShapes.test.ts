// Leg hold, attitude and pencil turns (turnShapes.ts), alone and in combos.
import { describe, expect, it } from 'vitest'
import { comboText, mainShape, shapeSegments, type RotationShape, type TurnShape } from './turnShapes'
import { MOVE_FAMILY } from '../moves'
import { FIXTURE_SETS, loadFolder, replay } from './replay'

const rot = (shape: TurnShape | null, thighHigh = 60): RotationShape => ({ eShare: 0, pShare: 0, dShare: 0,
  shape, idx: [], kneeW: 160, kneeS: 165, kneeSLow: 160, thigh: 50, thighHigh, leg: 50,
  hold: 0, grip: 0, footGap: 0.5, behind: 60, lean: 0,
})
const segs = (shapes: Array<TurnShape | null>, firstThighHigh = 60) =>
  shapeSegments(shapes.map((s, i) => rot(s, i === 0 ? firstThighHigh : 60)))?.map(({ shape, turns }) => ({ shape, turns })) ?? null

describe('turn shapes', () => {
  it('leaves a sequence with no leg hold, attitude or pencil turn to the classifier', () => {
    expect(segs(['second', 'second', 'pirouette'])).toBeNull()
    expect(segs([null, 'pirouette'])).toBeNull()
  })

  it('names any combo in the order it was danced', () => {
    const s = segs(['pencil', 'pencil', 'heldAttitude', 'heldAttitude', 'legHold', 'legHold', 'legHold'])!
    expect(comboText(s)).toBe('2 pencil turns + 2 held attitude turns + 3 leg hold turns')
    expect(comboText(segs(['second', 'second', 'attitude', 'pirouette'])!)).toBe('2 second turns + 1 attitude turn + 1 pirouette')
    expect(comboText(segs(['legHold'])!)).toBe('1 leg hold turn')
  })

  it('gives a rotation without a clear shape to the run before it, or the run after at the start', () => {
    expect(segs(['legHold', null, 'legHold'])).toEqual([{ shape: 'legHold', turns: 3 }])
    expect(segs([null, 'pencil', 'pencil'])).toEqual([{ shape: 'pencil', turns: 3 }])
  })

  it('counts a first rotation whose leg rose into a leg hold as a leg hold turn', () => {
    // Clip 2's last sequence: "6 leg hold turns starting from a prep" - the leg goes up through second.
    expect(segs(['second', 'legHold', 'legHold'], 120)).toEqual([{ shape: 'legHold', turns: 3 }])
    // A real second turn before it, with the leg at hip height, stays a second turn.
    expect(segs(['second', 'legHold', 'legHold'], 85)).toEqual([{ shape: 'second', turns: 1 }, { shape: 'legHold', turns: 2 }])
  })

  it('is the move with the most turns, the later one on a tie, a held attitude counting as an attitude', () => {
    expect(mainShape([{ shape: 'pencil', turns: 4 }, { shape: 'legHold', turns: 2 }])).toBe('pencil')
    expect(mainShape([{ shape: 'pencil', turns: 3 }, { shape: 'heldAttitude', turns: 3 }, { shape: 'legHold', turns: 3 }])).toBe('legHold')
    expect(mainShape([{ shape: 'heldAttitude', turns: 2 }, { shape: 'attitude', turns: 2 }, { shape: 'legHold', turns: 3 }])).toBe('attitude')
    expect(mainShape([{ shape: 'second', turns: 8 }, { shape: 'pencil', turns: 1 }])).toBe('pencil')
  })
})

// The user's six example clips (other dancers' videos: their fixtures stay on the user's computer, so on
// any other checkout this block skips). Clip 3 is left out: two people in the frame, and the pose model
// follows the teacher behind the dancer for its first 3 s.
const FOLDER = 'leg hold turns'
describe.skipIf(loadFolder(FOLDER).length === 0)('real footage — leg hold turns', () => {
  const clip = (n: number) => {
    const fx = loadFolder(FOLDER).find((f) => f.name === `Leghold turn ${n}`)!
    return replay(fx).events
  }
  const shapesOf = (n: number) => clip(n).map((e) => e.source.turn?.segments?.map((s) => s.shape) ?? [e.move])

  it('reads every leg hold turn as one, not as second turns with floaters', () => {
    expect(clip(1).map((e) => [e.move, e.count])).toEqual([['legHold', 1]])
    expect(clip(4).map((e) => [e.move, e.count])).toEqual([['legHold', 2]])
    expect(clip(6).map((e) => [e.move, e.count])).toEqual([['legHold', 1]])
  })

  it('names a combo of pencil, held attitude and leg hold turns in order', () => {
    // The user: 2 leg hold turns; 4 pencil turns, then 3 held, then 3 leg hold turns; 6 leg hold turns from
    // a prep. The shapes and their order are right; the counts run short (3 pencils, 4 leg holds): with an
    // arm up holding the leg, the shoulder line turns less than the body.
    expect(shapesOf(2)).toEqual([['legHold'], ['pencil', 'heldAttitude', 'legHold'], ['legHold']])
  })

  it('does not count the leg going up into the hold as a kick, or the rise onto relevé as a leap', () => {
    for (const n of [1, 2, 4, 5, 6]) {
      const kinds = clip(n).map((e) => e.move)
      expect(kinds.filter((m) => MOVE_FAMILY[m] === 'leap' || m === 'frontBattement' || m === 'sideBattement' || m === 'fanKick'), `clip ${n}`).toEqual([])
    }
    // Clip 5: the single leg hold turn read as a 700 ms switch arabesque before. It is missed now (its spin
    // never closes as a turn), which is better than inventing a leap; the double after it is counted.
    expect(clip(5).map((e) => e.move)).toEqual(['legHold'])
  })

  it('critiques the leg hold the way the user asked', () => {
    // Standing knee locked, held leg straight and all the way up, torso upright: these dancers' turns read
    // 151-169 degrees at the knees, the leg 159-167 degrees up, and the body tipped slightly away from the leg.
    for (const n of [1, 2, 4, 6]) {
      for (const e of clip(n)) {
        expect(Object.keys(e.metrics).sort(), `clip ${n}`).toEqual(['leghold_leg_height', 'leghold_leg_knee', 'leghold_support_knee', 'leghold_torso_lean'])
        expect(e.metrics.leghold_leg_height!, `clip ${n}`).toBeGreaterThan(150)
        expect(e.metrics.leghold_torso_lean!, `clip ${n}`).toBeLessThan(5)
      }
    }
  })
})

describe('attitude turns, front and back', () => {
  it('names a front attitude turn as one, counted as an attitude turn', () => {
    expect(comboText(segs(['frontAttitude', 'frontAttitude'])!)).toBe('2 front attitude turns')
    expect(mainShape([{ shape: 'frontAttitude', turns: 2 }, { shape: 'pencil', turns: 1 }])).toBe('attitude')
  })

  it('does not name a front attitude inside a sequence of second turns (the leg coming in)', () => {
    expect(segs(['second', 'second', 'frontAttitude'])).toBeNull()
    expect(segs(['frontAttitude', 'second', 'second'])).toBeNull()
  })

  it('counts a first attitude reading before a leg hold as the leg going up into it', () => {
    expect(segs(['attitude', 'legHold', 'legHold'])).toEqual([{ shape: 'legHold', turns: 3 }])
  })
})

// The user's attitude examples: other dancers' videos, on the user's computer only. On the two pose readers
// the app runs (uploads on the CPU, /live on the GPU) every clip is named and counted; on the Python reader
// clip 3 (a long skirt, and the model flipping front to back twice) reads short.
const ATT = 'attitude turns'
for (const set of ['browserCpu', 'browserGpu'] as const) {
  describe.skipIf(loadFolder(ATT, FIXTURE_SETS[set]).length === 0)(`real footage (${set}) — attitude turns`, () => {
    const named = (n: number) => replay(loadFolder(ATT, FIXTURE_SETS[set]).find((f) => f.name === `Attitude turn ${n}`)!)
      .events.map((e) => e.detail)
    it('names the back ones as attitude turns and the front ones as front attitude turns', () => {
      expect([1, 2, 3, 4].map(named)).toEqual([['4 attitude turns'], ['2 front attitude turns'], ['3 attitude turns'], ['3 front attitude turns']])
    })
  })
}

// The user's own pencil turns (clips 2-7) and one other dancer's (clip 1, on the user's computer only).
const PEN = 'pencil turns'
for (const set of ['python', 'browserCpu', 'browserGpu'] as const) {
  describe.skipIf(loadFolder(PEN, FIXTURE_SETS[set]).length === 0)(`real footage (${set}) — pencil turns`, () => {
    it('reads each as pencil turns only, with both legs straight', () => {
      for (const fx of loadFolder(PEN, FIXTURE_SETS[set])) {
        const ev = replay(fx).events
        expect(ev.map((e) => e.move), fx.name).toEqual(['pencil'])
        expect(Object.keys(ev[0].metrics).sort(), fx.name).toEqual(['pencil_leg_knee', 'pencil_support_knee'])
        expect(ev[0].metrics.pencil_leg_knee!, fx.name).toBeGreaterThan(160)
        expect(ev[0].metrics.pencil_support_knee!, fx.name).toBeGreaterThan(160)
      }
    })
  })
}
