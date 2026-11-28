// A sample clip's pose drawn over it as it plays (the Home page's Live tile, the sign-in page's live demo).
import { useEffect } from 'react'

// The sample clip's pose, saved by new-ui/tools/make_pose.py: per frame, 33 landmarks as x, y (0-1000 of
// the frame) and visibility (0-100).
interface SampleTrack { fps: number; w: number; h: number; n: number; frames: number[][] }
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]

/** The pose of a sample clip drawn over it as it plays: flat matte pink lines and joints. */
export function useSampleSkeleton(video: React.RefObject<HTMLVideoElement | null>, canvas: React.RefObject<HTMLCanvasElement | null>, poseUrl: string) {
  useEffect(() => {
    const v = video.current, c = canvas.current
    const ctx = c?.getContext('2d')
    if (!v || !c || !ctx) return
    let track: SampleTrack | null = null
    let raf = 0
    let alive = true
    fetch(poseUrl).then((r) => r.json()).then((t: SampleTrack) => { track = t }).catch(() => {})
    const draw = () => {
      if (!alive) return
      raf = requestAnimationFrame(draw)
      if (!track) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      const W = c.clientWidth, H = c.clientHeight
      if (!W || !H) return
      if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const f = (v.currentTime || 0) * track.fps
      const i = Math.max(0, Math.min(track.n - 1, Math.floor(f)))
      const a = track.frames[i], b = track.frames[Math.min(track.n - 1, i + 1)] ?? a
      if (!a) return
      const p = a.map((x, j) => x + (b[j] - x) * (f - i))
      // object-fit: cover, at the video's object-position
      const s = Math.max(W / track.w, H / track.h)
      const pos = getComputedStyle(v).objectPosition.split(' ').map((x) => parseFloat(x) / 100)
      const ox = (W - track.w * s) * (Number.isNaN(pos[0]) ? 0.5 : pos[0])
      const oy = (H - track.h * s) * (Number.isNaN(pos[1]) ? 0.5 : pos[1])
      const pt = (j: number) => ({ x: ox + (p[j * 3] / 1000) * track!.w * s, y: oy + (p[j * 3 + 1] / 1000) * track!.h * s, v: p[j * 3 + 2] })
      const pts = Array.from({ length: 33 }, (_, j) => pt(j))
      const ys = JOINTS.map((j) => pts[j].y)
      const lw = Math.max(2, Math.min(4, (Math.max(...ys) - Math.min(...ys)) / 110))
      ctx.globalAlpha = 0.9
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#CD8C90'
      ctx.lineWidth = lw
      ctx.beginPath()
      for (const [m, n] of BONES) {
        if (pts[m].v < 50 || pts[n].v < 50) continue
        ctx.moveTo(pts[m].x, pts[m].y); ctx.lineTo(pts[n].x, pts[n].y)
      }
      ctx.stroke()
      ctx.fillStyle = '#B06E73'
      for (const j of JOINTS) {
        if (pts[j].v < 50) continue
        ctx.beginPath(); ctx.arc(pts[j].x, pts[j].y, lw * 0.95, 0, Math.PI * 2); ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [video, canvas, poseUrl])
}
