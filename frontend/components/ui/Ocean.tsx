'use client'
// The ocean behind the app (the look the user picked on /preview, live since 2026-12-23): soft beams of
// light from the top right that sway slowly, over the water's gradient (globals.css), and the seabed at
// the end of each page. The front page keeps its vintage sky (Sky.tsx), so neither is drawn there.
import { usePathname } from 'next/navigation'
import { useEffect, useId, useState } from 'react'
import Sky from './Sky'

const isFront = (p: string) => p === '/'

/** The sky on the front page; the light everywhere else. */
export function Backdrop() {
  const front = isFront(usePathname() ?? '')
  return front ? <Sky /> : <Light />
}

/** The glow where the light comes in and its beams, over the top of the page (it scrolls away with it). */
function Light() {
  const [w, setW] = useState(0)
  useEffect(() => {
    const read = () => setW(document.documentElement.clientWidth)
    read()
    addEventListener('resize', read)
    return () => removeEventListener('resize', read)
  }, [])
  if (!w) return null
  const h = w > 600 ? 760 : 520
  const sun = w > 600 ? 560 : 300
  return (
    <div aria-hidden className="ocean-light pointer-events-none absolute left-0 top-0 -z-0 overflow-hidden" style={{ width: w, height: h }}>
      <div className="absolute rounded-full bg-[radial-gradient(closest-side,rgb(244_239_214/0.28),rgb(244_239_214/0))]"
        style={{ width: sun, height: sun, right: -sun * 0.27, top: -sun * 0.4 }} />
      <Rays width={w} height={h} strength={w > 600 ? 0.08 : 0.09} />
    </div>
  )
}

/** Soft beams from one point above the top right, fading out downward. */
function Rays({ width, height, strength }: { width: number; height: number; strength: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const k = Math.min(width, 1600) / 390
  const sx = width - 80 * k, sy = -90 * k, L = 4000
  // [angle from straight down, to the left, in degrees; half width in degrees]
  const beams: Array<[number, number]> = [[6, 2.2], [15, 3.6], [24, 1.8], [33, 4.2], [44, 2.6], [56, 3.4], [68, 2]]
  const rad = (d: number) => (d * Math.PI) / 180
  const far = (a: number) => `${(sx - L * Math.sin(rad(a))).toFixed(1)},${(sy + L * Math.cos(rad(a))).toFixed(1)}`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="absolute left-0 top-0">
      <defs>
        <linearGradient id={`f${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={height}>
          <stop offset="0" stopColor="#F4EFD6" stopOpacity={strength} />
          <stop offset="0.75" stopColor="#F4EFD6" stopOpacity="0" />
        </linearGradient>
        <filter id={`b${id}`}><feGaussianBlur stdDeviation={3 * Math.min(k, 1.8)} /></filter>
      </defs>
      <g className="sea-sway" style={{ transformOrigin: `${sx}px ${sy}px` }} filter={`url(#b${id})`}>
        {beams.map(([a, bw]) => <polygon key={a} points={`${sx},${sy} ${far(a - bw)} ${far(a + bw)}`} fill={`url(#f${id})`} />)}
      </g>
    </svg>
  )
}

/** The seabed at the end of a page: three smooth layers in the water's colors, darker toward the front. */
export function Seabed() {
  const front = isFront(usePathname() ?? '')
  if (front) return null
  return (
    <svg viewBox="0 0 390 150" preserveAspectRatio="none" aria-hidden className="ocean-floor pointer-events-none block h-[calc(96px+var(--safe-bottom))] w-full shrink-0 sm:h-[130px]">
      <path d="M0 64C60 36 122 58 184 50S306 26 390 54V150H0Z" fill="#1D6178" />
      <path d="M0 96C70 78 132 98 204 88S324 70 390 90V150H0Z" fill="#175067" />
      <path d="M0 122C80 110 152 126 232 116S342 106 390 118V150H0Z" fill="#113D53" />
    </svg>
  )
}
