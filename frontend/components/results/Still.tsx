'use client'
// One moment of a session's video as a picture, cropped around the dancer, with the skeleton and the
// move's note drawn on (the /preview design the user loved: "notes drawn on your dancing"). The frames are
// read by one hidden video per source, one seek at a time, and kept small (a few hundred pixels wide), so
// a page of stills stays light on a phone.
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { poseAt, type PoseTrack } from '@/lib/upload/poseTrack'
import type { VideoNote } from '@/lib/upload/notes'
import NoteLayer from './NoteLayer'

interface Frame { pic: HTMLCanvasElement; W: number; H: number }
interface Grabber { video: HTMLVideoElement; chain: Promise<unknown>; shots: Map<number, Promise<Frame>>; done: Map<number, Frame> }

const grabbers = new Map<string, Grabber>()
const KEEP_PX = 720 // the longer side a frame is kept at

function once(el: HTMLVideoElement, ev: string, ms = 8000) {
  return new Promise<void>((ok, fail) => {
    const t = setTimeout(() => { el.removeEventListener(ev, on); fail(new Error(`no ${ev}`)) }, ms)
    const on = () => { clearTimeout(t); ok() }
    el.addEventListener(ev, on, { once: true })
  })
}

function grabberFor(src: string): Grabber {
  let g = grabbers.get(src)
  if (g) return g
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.setAttribute('aria-hidden', 'true')
  // In the page (an iPhone loads a video that is in it) but out of sight.
  video.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none'
  document.body.appendChild(video)
  video.src = src
  const loaded = video.readyState >= 2 ? Promise.resolve() : once(video, 'loadeddata', 15000)
  g = { video, chain: loaded, shots: new Map(), done: new Map() }
  grabbers.set(src, g)
  return g
}

/** The frame at `t` seconds, read once and kept. */
function grab(src: string, t: number): Promise<Frame> {
  const g = grabberFor(src)
  const key = Math.round(t * 1000)
  const kept = g.shots.get(key)
  if (kept) return kept
  const next = g.chain.catch(() => {}).then(async () => {
    const v = g.video
    if (v.readyState < 2) await once(v, 'loadeddata', 15000)
    const at = Math.max(0, Math.min(t, (v.duration || t) - 0.02))
    if (Math.abs(v.currentTime - at) > 0.001) {
      v.currentTime = at
      await once(v, 'seeked')
    }
    const W = v.videoWidth, H = v.videoHeight
    const k = Math.min(1, KEEP_PX / Math.max(W, H))
    const pic = document.createElement('canvas')
    pic.width = Math.round(W * k)
    pic.height = Math.round(H * k)
    pic.getContext('2d')!.drawImage(v, 0, 0, pic.width, pic.height)
    const f = { pic, W, H }
    g.done.set(key, f)
    return f
  })
  g.chain = next
  g.shots.set(key, next)
  next.catch(() => g.shots.delete(key))
  return next
}

/** Read these frames ahead, so a still shows at once when it is picked. */
export function preloadStills(src: string | null, times: number[]) {
  if (!src) return
  for (const t of times) grab(src, t).catch(() => {})
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
const BODY = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]

interface Rect { x: number; y: number; w: number; h: number }

/** The part of the frame to show: the dancer with room around them, at the box's shape, inside the frame. */
function cropFor(W: number, H: number, aspect: number, lm: NormalizedLandmark[] | null): Rect {
  let x0 = 0, x1 = W, y0 = 0, y1 = H
  const pts = (lm ?? []).filter((_, j) => BODY.includes(j)).filter((p) => (p.visibility ?? 1) > 0.3)
  if (pts.length >= 4) {
    x0 = Math.min(...pts.map((p) => p.x)) * W; x1 = Math.max(...pts.map((p) => p.x)) * W
    y0 = Math.min(...pts.map((p) => p.y)) * H; y1 = Math.max(...pts.map((p) => p.y)) * H
    const pad = 0.22 * Math.max(x1 - x0, y1 - y0)
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad
  }
  let w = x1 - x0, h = y1 - y0
  if (w / h < aspect) w = h * aspect
  else h = w / aspect
  // No bigger than the frame (a box wider than the frame crops the top and bottom, and the other way round).
  const k = Math.min(1, W / w, H / h)
  w *= k; h *= k
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), w, h }
}

export default function Still({ src, track, t, note, aspect = 4 / 3, bare = false, className = '', fallback }: {
  src: string
  track: PoseTrack | null
  /** Seconds into the video. */
  t: number
  note?: VideoNote | null
  aspect?: number
  /** No label on the note (small tiles). */
  bare?: boolean
  className?: string
  /** Shown if the frame can't be read. */
  fallback?: React.ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const key = Math.round(t * 1000)
  const [frame, setFrame] = useState<Frame | null>(() => grabbers.get(src)?.done.get(key) ?? null)
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)

  useEffect(() => {
    let alive = true
    setFailed(false)
    const kept = grabbers.get(src)?.done.get(key)
    if (kept) setFrame(kept)
    else grab(src, t).then((f) => { if (alive) setFrame(f) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
    // the frame is read by its key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, key])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const lm = track ? poseAt(track, t * 1000) : null
  const crop = frame ? cropFor(frame.W, frame.H, aspect, lm) : null

  // Drawn before the browser paints, so a still that was read already never shows blank.
  useLayoutEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx || !frame || !crop || !size) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr)
    c.height = Math.round(size.h * dpr)
    const k = frame.pic.width / frame.W
    ctx.drawImage(frame.pic, crop.x * k, crop.y * k, crop.w * k, crop.h * k, 0, 0, c.width, c.height)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, size, crop?.x, crop?.y, crop?.w, crop?.h])

  // The whole frame in the box's pixels, for the skeleton and the note.
  const scale = crop && size ? size.w / crop.w : 0
  const pic = crop && frame ? { x: -crop.x * scale, y: -crop.y * scale, w: frame.W * scale, h: frame.H * scale } : null
  const at = (p: NormalizedLandmark) => (pic ? { x: pic.x + p.x * pic.w, y: pic.y + p.y * pic.h } : { x: 0, y: 0 })
  const vis = (j: number) => !!lm && (lm[j]?.visibility ?? 1) >= 0.5

  return (
    <div ref={box} className={`relative overflow-hidden bg-[#14233A] ${className}`} style={{ aspectRatio: String(aspect) }}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      {frame && size && pic && lm && (
        <svg width={size.w} height={size.h} className="absolute inset-0 h-full w-full" aria-hidden>
          <g stroke="#CD8C90" strokeWidth={Math.max(2, size.h / 140)} strokeLinecap="round" opacity={0.9}>
            {BONES.map(([m, n]) => vis(m) && vis(n) && (
              <line key={`${m}-${n}`} x1={at(lm[m]).x} y1={at(lm[m]).y} x2={at(lm[n]).x} y2={at(lm[n]).y} />
            ))}
          </g>
          {JOINTS.map((j) => vis(j) && <circle key={j} cx={at(lm[j]).x} cy={at(lm[j]).y} r={Math.max(2, size.h / 130)} fill="#B06E73" />)}
        </svg>
      )}
      {frame && size && pic && note && lm && (
        <NoteLayer note={note} lm={lm} box={pic} W={size.w} H={size.h} view={{ x: 0, y: 0, w: size.w, h: size.h }} avoid={null} bare={bare} />
      )}
      {!frame && !failed && <span className="absolute inset-0 animate-pulse bg-[rgb(248_230_214/0.08)]" aria-hidden />}
      {failed && fallback}
    </div>
  )
}
