'use client'
// A note drawn on the results video while it is stopped on the note's frame (lib/upload/notes.ts picks
// the frame, the joint and the words): a circle around a joint, or the line at hip height the leg should
// reach with an arrow up to it, and the label in a peach pill. Drawn in the page's pixels over the
// picture, so it looks the same size on a phone and in full screen. The lines draw themselves in.
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { useId } from 'react'
import Icon from '@/components/ui/Icon'
import type { VideoNote } from '@/lib/upload/notes'

const INK = '#F2CEAE'
const SHADE = 'rgb(20 35 58 / 0.55)'

interface Box { x: number; y: number; w: number; h: number }

/**
 * `box`: where the whole picture sits, in the layer's pixels. `view`: the part of it that can be seen (a
 * still cropped around the dancer; the whole picture by default). `avoid`: a corner the label keeps off
 * (the video's "Hide skeleton" button). `bare` leaves the label off (small tiles).
 */
export default function NoteLayer({ note, lm, box, W, H, view = box, avoid = { right: 200, bottom: 58 }, bare = false }: {
  note: VideoNote
  lm: NormalizedLandmark[]
  box: Box
  W: number
  H: number
  view?: Box
  avoid?: { right: number; bottom: number } | null
  bare?: boolean
}) {
  const clip = `note-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const at = (j: number) => ({ x: box.x + lm[j].x * box.w, y: box.y + lm[j].y * box.h })
  const s = Math.max(0.6, Math.min(1.4, view.h / 420))
  const line = 3.5 * s
  const shade = 8.5 * s
  const pillW = note.label.length * 7.2 + 40
  const PILL_H = 28
  const clampX = (x: number) => Math.max(view.x + 6, Math.min(view.x + view.w - pillW - 6, x))
  const clampY = (y: number) => Math.max(view.y + 6, Math.min(view.y + view.h - PILL_H - 6, y))
  // The label goes in the first of its spots that fits in the picture and keeps off the "Hide skeleton"
  // button in the top left corner; if none does, the first spot, kept inside the picture.
  const SKELETON_BUTTON = avoid ?? { right: -1, bottom: -1 }
  const place = (spots: Array<{ left: number; top: number }>) => {
    const fits = (p: { left: number; top: number }) =>
      p.left >= view.x + 4 && p.left + pillW <= view.x + view.w - 4 && p.top >= view.y + 4 && p.top + PILL_H <= view.y + view.h - 4 &&
      !(p.left < SKELETON_BUTTON.right && p.top < SKELETON_BUTTON.bottom)
    const ok = spots.find(fits)
    return ok ?? { left: clampX(spots[0].left), top: Math.max(clampY(spots[0].top), SKELETON_BUTTON.bottom) }
  }

  let art: React.ReactNode = null
  let pill = { left: 0, top: 0 }
  let icon: React.ReactNode = null

  if (note.kind === 'ring' && note.joint !== undefined) {
    const j = at(note.joint)
    const r = Math.max(14, 0.06 * view.h)
    art = (
      <g fill="none">
        <circle cx={j.x} cy={j.y} r={r} stroke={SHADE} strokeWidth={shade} pathLength={1} className="note-draw" />
        <circle cx={j.x} cy={j.y} r={r} stroke={INK} strokeWidth={line} pathLength={1} className="note-draw" />
      </g>
    )
    // Beside the circle, else under it, else over it.
    pill = place([
      { left: j.x + r + 10, top: j.y - PILL_H / 2 },
      { left: j.x - r - 10 - pillW, top: j.y - PILL_H / 2 },
      { left: j.x - pillW / 2, top: j.y + r + 8 },
      { left: j.x - pillW / 2, top: j.y - r - 8 - PILL_H },
    ])
  } else if (note.hip !== undefined && note.ankle !== undefined) {
    const h = at(note.hip), a = at(note.ankle)
    const side = a.x >= h.x ? 1 : -1
    const len = Math.max(1, Math.hypot(a.x - h.x, a.y - h.y))
    const foot = Math.max(11, 0.045 * view.h)
    // Angles from level with the hip, downward positive; the arrow turns the leg about the hip.
    const pt = (th: number) => ({ x: h.x + side * len * Math.cos(th), y: h.y + len * Math.sin(th) })
    const thFoot = Math.atan2(a.y - h.y, Math.abs(a.x - h.x))
    const th0 = thFoot - (foot + 6) / len
    const th1 = note.kind === 'reach' ? 0.1 : Math.max(thFoot - 0.62, -1.45)
    const p0 = pt(th0), p1 = pt(th1)
    const arc = th0 - th1 > 0.12
    // The arrow's head points the way the leg goes.
    const dx = side * Math.sin(th1), dy = -Math.cos(th1)
    const hs = 9 * s
    const head = `M${p1.x - dx * hs - dy * hs} ${p1.y - dy * hs + dx * hs} L${p1.x} ${p1.y} L${p1.x - dx * hs + dy * hs} ${p1.y - dy * hs - dx * hs}`
    const curve = `M${p0.x} ${p0.y} A${len} ${len} 0 0 ${side > 0 ? 0 : 1} ${p1.x} ${p1.y}`
    const ex = h.x + side * len
    // The foot just under the line: too little turn for a curve, so a short arrow straight up to it.
    const upFrom = a.y - foot - 4, upTo = h.y + 3
    const straightUp = note.kind === 'reach' && !arc && upFrom - upTo >= 8 * s
    const up = `M${a.x} ${upFrom} L${a.x} ${upTo}`
    const upHead = `M${a.x - hs} ${upTo + hs} L${a.x} ${upTo} L${a.x + hs} ${upTo + hs}`
    art = (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {note.kind === 'reach' && (
          <>
            <line x1={h.x} y1={h.y} x2={ex} y2={h.y} stroke={SHADE} strokeWidth={shade} className="note-fade" />
            <line x1={h.x} y1={h.y} x2={ex} y2={h.y} stroke={INK} strokeWidth={line} strokeDasharray={`${11 * s} ${8 * s}`} className="note-fade" />
          </>
        )}
        <circle cx={a.x} cy={a.y} r={foot} stroke={SHADE} strokeWidth={shade} pathLength={1} className="note-draw" />
        <circle cx={a.x} cy={a.y} r={foot} stroke={INK} strokeWidth={line} pathLength={1} className="note-draw" />
        {straightUp && (
          <>
            <path d={`${up} ${upHead}`} stroke={SHADE} strokeWidth={shade} className="note-fade note-late" />
            <path d={`${up} ${upHead}`} stroke={INK} strokeWidth={line} className="note-fade note-late" />
          </>
        )}
        {arc && (
          <>
            <path d={curve} stroke={SHADE} strokeWidth={shade} pathLength={1} className="note-draw note-late" />
            <path d={curve} stroke={INK} strokeWidth={line} pathLength={1} className="note-draw note-late" />
            <path d={head} stroke={SHADE} strokeWidth={shade} className="note-fade note-late" />
            <path d={head} stroke={INK} strokeWidth={line} className="note-fade note-late" />
          </>
        )}
      </g>
    )
    icon = <Icon name="arrowRight" size={13} strokeWidth={3} className="-rotate-90" />
    if (note.kind === 'reach') {
      // Above the far end of the line.
      pill = place([
        { left: side > 0 ? ex - pillW : ex, top: h.y - 12 * s - PILL_H },
        { left: side > 0 ? ex - pillW : ex, top: h.y + 12 * s },
      ])
    } else {
      // Beyond the arrow's head.
      pill = place([
        { left: side > 0 ? p1.x + 10 : p1.x - 10 - pillW, top: p1.y - PILL_H / 2 },
        { left: side > 0 ? p1.x - 10 - pillW : p1.x + 10, top: p1.y - PILL_H / 2 },
        { left: a.x - pillW / 2, top: a.y + foot + 8 },
      ])
    }
  }

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <clipPath id={clip}><rect x={view.x} y={view.y} width={view.w} height={view.h} /></clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>{art}</g>
      </svg>
      {!bare && <span
        className="note-fade note-late absolute flex items-center gap-1 whitespace-nowrap rounded-full bg-peach px-2.5 py-1 text-[13px] font-semibold text-ink shadow-[0_4px_10px_rgb(0_0_0/0.3)]"
        style={pill}
      >
        {icon}
        {note.label}
      </span>}
    </div>
  )
}
