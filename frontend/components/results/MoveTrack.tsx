'use client'
// The moves along the session's video on one row (ported from /preview, the user's pick 2026-12-22:
// "Slider looks best", Smooth slide): each icon at its time with its name and score under it, the picked
// one ringed. The line fills in pink as the video plays and can be dragged to move through it; while it
// plays, the last move the pink passed is picked and sits at the left edge.
import { useEffect, useRef, useState } from 'react'
import MoveIcon from '@/components/ui/MoveIcon'
import type { MoveKind } from '@/lib/live/moveEngine'
import type { MoveFamily } from '@/lib/moves'
import { formatTime } from '@/lib/upload/report'

export interface TrackMove {
  id: number
  /** Seconds into the video. */
  start: number
  label: string
  score: number | null
  move: MoveKind | null
  family: MoveFamily | null
}

const SEA_TEXT = 'text-[#F3EFE4]'

const ICON_ROW = 44 // an icon with its 3px ring space
const LABEL_ROW = 30 // the row of names under the icons
const LABEL_GAP = 6
const EDGE = 6 // room at each end of the track
const MAX_PPS = 140 // the most the track zooms in, in pixels per second of the clip
const FOLLOW_WAIT_MS = 2500 // after you slide the track yourself, it waits this long before following the video again
const REACH_SLACK = 0.05 // seconds: a move counts as reached this close to its start (a seek lands on a frame)
const PULL_SPEED = 420 // pixels a second the track is pulled when you drag the line into an edge (more past it)

const SPRING = 8 // the smooth slide: an easing aim, and a spring after it (about 0.9 s from move to move)
const SOFT_FADE = 44 // the smooth slide's fade at an edge
const PROGRESS = '#D48D91' // the played part of the line (it was the pink line under the video)

interface Layout {
  W: number // the box's width
  room: number[] // each move's width on the track: its name, or its icon if wider
  width: number // the track's width
  xs: number[] // each move's center
  ts: number[] // the clip times and track positions the line is drawn through: 0, each move, the end
  ps: number[]
}

/** Where time `t` falls on the track: straight between the moves, which may have been pushed apart. */
function xAt(l: Layout, t: number) {
  const { ts, ps } = l
  if (t <= ts[0]) return ps[0]
  for (let i = 1; i < ts.length; i++) {
    if (t <= ts[i]) return ps[i - 1] + ((t - ts[i - 1]) / Math.max(ts[i] - ts[i - 1], 1e-6)) * (ps[i] - ps[i - 1])
  }
  return ps[ps.length - 1]
}

/** The clip time at track position `x` (the other way round). */
function tAt(l: Layout, x: number) {
  const { ts, ps } = l
  if (x <= ps[0]) return ts[0]
  for (let i = 1; i < ps.length; i++) {
    if (x <= ps[i]) return ts[i - 1] + ((x - ps[i - 1]) / Math.max(ps[i] - ps[i - 1], 1e-6)) * (ts[i] - ts[i - 1])
  }
  return ts[ts.length - 1]
}

/** The pill behind the picked name, and behind any name under the pointer (its text turns white, for contrast). */
const NAME_PILL = 'bg-[rgb(255_255_255/0.1)]'

/**
 * The moves along the clip, on one row: each icon at its time, its name and score right under it as plain
 * text (the picked one in a light pill). The closest two moves set the zoom (up to MAX_PPS; names still
 * touching past that are pushed apart). When the track is wider than the box it slides sideways: a
 * trackpad's sideways swipe (or Shift and the wheel), or the slider bar under it.
 * - The line fills in pink up to the current moment as the video plays. Drag along the line to move
 *   through the video (it thickens under the pointer); dragged into an edge, the pink stays at the edge and
 *   pulls the track along.
 * - While the video plays (the user's pick, 2026-12-22: "Both"), the last move the pink passed becomes the
 *   picked one (the ring, and its note on the right) and sits at the left edge, the moves coming up to its
 *   right. In a long gap the track moves on before the pink reaches the right edge. It can't at the end.
 *   Sliding it yourself pauses that for a moment.
 * - The track moves by a transform on a smoothed clock, not the browser's scrolling: scrolling snaps to
 *   whole pixels and the video's clock ticks unevenly, which made it shake.
 * - A picked move out of view slides in, just far enough.
 */
export default function MoveTrack({ moves: MOVES, duration: CLIP_SECONDS, sel, pick, video, onReach }: {
  moves: TrackMove[]
  /** The video's length, s. */
  duration: number
  sel: number
  pick: (mv: TrackMove) => void
  video: React.RefObject<HTMLVideoElement | null>
  /** The pink passed a move while playing or being dragged: make it the picked one, without seeking. */
  onReach: (mv: TrackMove) => void
}) {
  const movesRef = useRef(MOVES)
  movesRef.current = MOVES
  const clipRef = useRef(CLIP_SECONDS)
  clipRef.current = CLIP_SECONDS
  const reachRef = useRef(onReach)
  reachRef.current = onReach
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const labels = useRef<Array<HTMLButtonElement | null>>([])
  const [lay, setLay] = useState<Layout | null>(null)
  const layRef = useRef<Layout | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const offset = useRef(0) // how far the track is slid to the left, in pixels
  const goal = useRef<number | null>(null) // where it is easing to (a picked move coming into view)
  const userAt = useRef(-Infinity) // when you last slid the track yourself
  const held = useRef(false) // the slider bar or the line is being dragged
  const scrubX = useRef<number | null>(null) // the pointer, while the line is dragged
  const fades = useRef({ l: 0, r: 0 }) // how wide each edge's fade is now
  const fadeW = () => SOFT_FADE
  const at = (mv: TrackMove) => (mv.start / CLIP_SECONDS) * 94 + 3 // % of the box, before the first layout

  const maxOffset = () => { const l = layRef.current; return l ? Math.max(0, l.width - l.W) : 0 }
  const slideTo = (o: number) => {
    offset.current = Math.max(0, Math.min(o, maxOffset()))
    goal.current = null
    userAt.current = performance.now()
  }
  /** Bring move `i` into view, just far enough (`now`: without easing). */
  const reveal = (i: number, margin: number, now = false) => {
    const l = layRef.current
    if (!l) return
    const w = l.room[i]
    const lo = l.xs[i] - w / 2 - margin, hi = l.xs[i] + w / 2 + margin
    const o = offset.current
    const next = lo < o ? lo : hi > o + l.W ? hi - l.W : null
    if (next === null) return
    const clamped = Math.max(0, Math.min(next, maxOffset()))
    if (now) offset.current = clamped
    else goal.current = clamped
  }
  /** Where the pointer is across the box, in the box's own pixels (the board shrinks the laptop to fit). */
  const boxX = (cx: number) => {
    const el = box.current!
    const r = el.getBoundingClientRect()
    return (cx - r.left) / (r.width / el.clientWidth)
  }
  /** Move the video to the moment under the pointer, kept inside what can be seen. */
  const seekAt = (cx: number) => {
    const v = video.current, l = layRef.current
    if (!v || !l || !box.current) return
    const x = Math.max(fades.current.l, Math.min(boxX(cx), l.W - fades.current.r))
    const t = tAt(l, x + offset.current)
    v.currentTime = Math.max(0, Math.min(t, (Number.isFinite(v.duration) && v.duration ? v.duration : clipRef.current) - 0.05))
  }

  useEffect(() => {
    const el = box.current
    if (!el) return
    const layout = () => {
      const MOVES = movesRef.current, CLIP_SECONDS = clipRef.current
      const W = el.clientWidth
      const room = MOVES.map((_, i) => Math.max(labels.current[i]?.offsetWidth ?? 0, ICON_ROW))
      const gap = (i: number) => room[i - 1] / 2 + room[i] / 2 + LABEL_GAP // centers this close, no closer
      let need = 0 // the zoom the closest two moves need, in pixels per second of the clip
      for (let i = 1; i < MOVES.length; i++) need = Math.max(need, gap(i) / Math.max(MOVES[i].start - MOVES[i - 1].start, 0.05))
      const n = MOVES.length - 1
      const ends = (pps: number) => [
        Math.max(EDGE, EDGE + room[0] / 2 - MOVES[0].start * pps),
        Math.max(EDGE, EDGE + room[n] / 2 - (CLIP_SECONDS - MOVES[n].start) * pps),
      ]
      let fit = W / CLIP_SECONDS // the zoom that fills the box
      for (let k = 0; k < 4; k++) { const [l, r] = ends(fit); fit = (W - l - r) / CLIP_SECONDS }
      const pps = Math.max(fit, Math.min(need, MAX_PPS))
      const [l, r] = ends(pps)
      const xs = MOVES.map((mv) => l + mv.start * pps)
      for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap(i)) // still touching: push apart
      const end = xs[n] + (CLIP_SECONDS - MOVES[n].start) * pps
      const next = {
        W,
        room,
        width: Math.max(W, end + r, xs[n] + room[n] / 2 + EDGE),
        xs,
        ts: [0, ...MOVES.map((mv) => mv.start), CLIP_SECONDS],
        ps: [l, ...xs, end],
      }
      layRef.current = next
      setLay(next)
    }
    layout()
    const ro = new ResizeObserver(layout)
    ro.observe(el)
    void document.fonts?.ready.then(layout)
    // A sideways swipe on a trackpad, or Shift and the wheel, slides the track. An up-down wheel scrolls the page.
    const wheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0
      if (!dx || maxOffset() <= 0) return
      e.preventDefault()
      slideTo(offset.current + dx)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { ro.disconnect(); el.removeEventListener('wheel', wheel) }
    // laid out again when the moves change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [MOVES.length, CLIP_SECONDS])

  // Every frame: fill the line to the current moment, pick the last move passed and keep it at the left edge.
  useEffect(() => {
    let raf = 0
    let shown = 0 // the clip time drawn: the video's clock, smoothed
    let last = performance.now()
    let lastTarget: number | null = null
    let vel = 0 // the track's speed in pixels a second (the smooth slide)
    let aim = 0 // where the smooth slide's spring is pulled to: it eases toward the target, so the slide
    // starts with no kick (a spring pulled straight to a new target sets off at once)
    let reached = -2 // the last move the pink passed (-1: none yet)
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const v = video.current, el = box.current, l = layRef.current
      if (!v || !el || !l || !inner.current || !fill.current) return
      const max = Math.max(0, l.width - l.W)
      const MOVES = movesRef.current
      const fw = fadeW()

      // Dragging the line into an edge: pull the track along, the pink staying at the edge.
      if (scrubX.current !== null) {
        const x = boxX(scrubX.current)
        const lo = fades.current.l + 4, hi = l.W - fades.current.r - 4
        const past = x < lo ? (x - lo) / 24 : x > hi ? (x - hi) / 24 : 0
        if (past) {
          const sign = Math.sign(past), depth = Math.min(3, Math.max(0.3, Math.abs(past)))
          offset.current = Math.max(0, Math.min(offset.current + sign * depth * PULL_SPEED * dt, max))
          seekAt(scrubX.current)
        }
      }

      const playing = !v.paused && !v.ended
      if (!playing || held.current) shown = v.currentTime
      else {
        shown += dt * v.playbackRate
        const err = v.currentTime - shown
        shown = Math.abs(err) > 0.25 ? v.currentTime : shown + err * 0.1
      }
      const x = xAt(l, shown)
      fill.current.style.width = `${Math.max(0, x - l.ps[0])}px`

      // The video's own clock here, which only goes forward while it plays: by the smoothed one, a stalling
      // video flipped the pick between two moves.
      let r = -1
      for (let i = 0; i < MOVES.length; i++) if (MOVES[i].start <= v.currentTime + REACH_SLACK) r = i
      if (r !== reached) {
        // Only while it plays or you drag the line: a move you picked yourself stays picked.
        if (r >= 0 && reached !== -2 && (playing || held.current)) reachRef.current(MOVES[r])
        reached = r
      }

      /** One step toward `target`: an easing aim, and a spring after it (about 0.9 s from move to move). */
      const toward = (target: number, targetVel: number) => {
        aim += targetVel * dt + (target - aim) * (1 - Math.exp(-SPRING * dt))
        vel += (SPRING * SPRING * (aim - offset.current) + 2 * SPRING * (targetVel - vel)) * dt
        offset.current += vel * dt
      }
      if (playing && !held.current && now - userAt.current > FOLLOW_WAIT_MS) {
        // The last move passed at the left edge (its whole name in view), but never the pink out of view.
        goal.current = null
        const anchor = r < 0 ? 0 : l.xs[r] - l.room[r] / 2 - fw - 2
        const target = Math.max(0, Math.min(Math.max(anchor, x - (l.W - fw - 24)), max))
        // Keep pace with a target that moves smoothly (the pink pushing in a long gap), not with a jump.
        const jumped = lastTarget === null || Math.abs(target - lastTarget) > 8
        toward(target, jumped || dt === 0 ? 0 : (target - lastTarget!) / dt)
        lastTarget = target
      } else {
        lastTarget = null
        if (goal.current !== null && !held.current) {
          toward(goal.current, 0)
          if (Math.abs(goal.current - offset.current) < 0.5 && Math.abs(vel) < 5) { offset.current = goal.current; goal.current = null }
        } else { vel = 0; aim = offset.current }
      }
      offset.current = Math.max(0, Math.min(offset.current, max))
      inner.current.style.transform = `translate3d(${-offset.current}px, 0, 0)`

      // Each edge fades only as far as there is more beyond it; the slider's thumb shows the view.
      const fl = Math.min(fw, offset.current), fr = Math.min(fw, max - offset.current)
      fades.current = { l: fl, r: fr }
      const mask = max > 0 ? `linear-gradient(90deg, transparent 0, #000 ${fl}px, #000 calc(100% - ${fr}px), transparent 100%)` : 'none'
      if (el.style.maskImage !== mask) { el.style.maskImage = mask; el.style.webkitMaskImage = mask }
      if (thumb.current) {
        thumb.current.style.left = `${(offset.current / l.width) * 100}%`
        thumb.current.style.width = `${(l.W / l.width) * 100}%`
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // the frame loop reads everything else through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video])

  // Slide the picked move into view when it is out of it, just far enough (the first time at once, and
  // only enough to show it).
  const first = useRef(true)
  useEffect(() => {
    if (!lay || held.current) return // not while you drag the line: it pulls the track itself
    reveal(MOVES.findIndex((mv) => mv.id === sel), first.current ? 4 : fadeW(), first.current)
    first.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, lay])

  /** Follow the pointer until it lets go. */
  const hold = (onMove: (x: number) => void, onUp?: () => void) => {
    held.current = true
    const move = (ev: PointerEvent) => onMove(ev.clientX)
    const up = () => {
      held.current = false
      onUp?.()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // The slider bar: drag its thumb, or press the bar to move the view there.
  const dragBar = (e: React.PointerEvent<HTMLDivElement>) => {
    const l = layRef.current, b = bar.current
    if (!l || !b) return
    e.preventDefault()
    const r = b.getBoundingClientRect()
    const from = r.left + (offset.current / l.width) * r.width, to = from + (l.W / l.width) * r.width
    if (e.clientX < from || e.clientX > to) slideTo(((e.clientX - r.left) / r.width) * l.width - l.W / 2)
    const x0 = e.clientX, o0 = offset.current
    hold((x) => slideTo(o0 + ((x - x0) / r.width) * l.width), () => { userAt.current = performance.now() })
  }

  // The line: press or drag along it to move through the video. It pauses while you drag.
  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const v = video.current
    if (!v || !layRef.current) return
    e.preventDefault()
    const wasPlaying = !v.paused && !v.ended
    v.pause()
    goal.current = null
    scrubX.current = e.clientX
    seekAt(e.clientX)
    hold((x) => { scrubX.current = x; seekAt(x) }, () => {
      scrubX.current = null
      if (wasPlaying) void v.play().catch(() => {})
    })
  }

  const sliding = !!lay && lay.width > lay.W + 1
  const line = lay ? { left: lay.ps[0], width: lay.ps[lay.ps.length - 1] - lay.ps[0] } : { left: 0, right: 0 }
  // The ring is the icon's own outline, not a shadow on the button: drawn by one element, the ring and the
  // circle round to the same pixels, so it stays centered when the page is scaled. Smooth: it grows out.
  const ring = '[&>span]:outline-[3px] [&>span]:outline-solid [&>span]:transition-[outline-offset,outline-color] [&>span]:duration-300 [&>span]:ease-out'
  const ringOn = '[&>span]:outline-[#F3EFE4] [&>span]:outline-offset-[3px]'
  const ringOff = '[&>span]:outline-transparent [&>span]:outline-offset-0'
  return (
    <>
      <div ref={box} className="overflow-hidden pt-1">
        <div ref={inner} className="relative will-change-transform" style={{ width: lay?.width ?? '100%', height: ICON_ROW + 4 + LABEL_ROW }}>
          <div onPointerDown={scrub} className="group absolute top-[12px] h-[21px] cursor-pointer touch-none" style={line} aria-hidden>
            <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[rgb(243_239_228/0.2)] transition-[height] group-hover:h-[5px]" />
            <span ref={fill} className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full transition-[height] group-hover:h-[5px]" style={{ width: 0, background: PROGRESS }} />
          </div>
          {MOVES.map((mv, i) => {
            const on = mv.id === sel
            const lit = on || hover === mv.id
            const hoverOn = { onMouseEnter: () => setHover(mv.id), onMouseLeave: () => setHover((h) => (h === mv.id ? null : h)) }
            return (
              <div key={mv.id} className="absolute top-0" style={{ left: lay ? lay.xs[i] : `${at(mv)}%`, zIndex: lit ? 2 : 1 }}>
                <button onClick={() => pick(mv)} onFocus={() => reveal(i, fadeW())} aria-pressed={on} aria-label={`${mv.label} at ${formatTime(mv.start)}${mv.score === null ? '' : `, ${mv.score}`}`} {...hoverOn}
                  className={`absolute left-0 top-0 -translate-x-1/2 rounded-full p-[3px] ${ring} ${on ? ringOn : ringOff}`}>
                  <MoveIcon move={mv.move} family={mv.family} size={38} />
                </button>
                <button ref={(b) => { labels.current[i] = b }} onClick={() => pick(mv)} tabIndex={-1} aria-hidden {...hoverOn}
                  className={`absolute flex -translate-x-1/2 items-baseline gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.84rem] font-semibold transition-colors duration-300 ${lit ? `${NAME_PILL} text-white` : SEA_TEXT}`}
                  style={{ top: ICON_ROW + 4, left: 0 }}>
                  {mv.label}{mv.score !== null && <span className="font-medium tabular-nums">{mv.score}</span>}
                </button>
              </div>
            )
          })}
        </div>
      </div>
      {sliding && (
        <div ref={bar} onPointerDown={dragBar} className="group cursor-pointer touch-none py-2" aria-hidden>
          <div className="relative h-[6px] rounded-full bg-[rgb(243_239_228/0.14)]">
            <div ref={thumb} className="absolute inset-y-0 rounded-full bg-[rgb(243_239_228/0.5)] transition-colors group-hover:bg-[rgb(243_239_228/0.7)]" />
          </div>
        </div>
      )}
    </>
  )
}
