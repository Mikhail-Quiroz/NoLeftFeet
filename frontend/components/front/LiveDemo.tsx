'use client'
// The live demo (the user, 2026-11-27: "click button to see live demo ... the video we've been using"):
// /media/me/session.mp4, the user's own moves, on a copy of Live's screen, with the moves listed as they
// happen. Opened from the front page's video, the sign-in page's video and Live's start card; each passes
// its own way in (`cta`).
//
// Every word of coaching is what Live's engine says about that move. The measurements below are the
// engine's, read off the original full-length videos (lib/live/fixtures/real: High Quality - Switch
// Arabesque 3, blind 1, blind 2, blind 3) over the stretch session.mp4 shows (new-ui/tools/make_reel.py
// SESSION). Not off session.mp4 itself: its jump cuts made the engine read the calypso as a tilt jump.
// feedbackFor turns them into the cue and the score, so the demo follows cues.json and thresholds.json.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MoveKind } from '@/lib/live/moveEngine'
import { feedbackFor } from '@/lib/upload/report'
import { MOVE_FAMILY, MOVE_LABEL, MOVE_TALLY, MOVE_VERB } from '@/lib/moves'
import { useSampleSkeleton } from '@/lib/useSampleSkeleton'
import { Feedback } from '@/components/results/Results'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'
import MoveIcon from '@/components/ui/MoveIcon'

/** `at`: seconds into session.mp4 when Live says it, about 0.43 s after the move ends, as it does live. */
const MOVES: Array<{ at: number; move: MoveKind; metrics: Record<string, number> }> = [
  { at: 1.93, move: 'switchArabesque', metrics: { arabesque_leap_height: 105.071, arabesque_leap_back_knee: 169.451, land_plie: 143.011 } },
  { at: 4.14, move: 'pirouette', metrics: { passe_connection: 0.261, turn_axis_tilt: 2.826, turn_hip_level: 16.493, support_knee_ext: 171.411, arm_height_high: 14.723, arm_height_low: 22.28, elbow_drop: -0.113 } },
  { at: 6.13, move: 'russian', metrics: { russian_straddle: 158.399, russian_leg_height: 102.195, russian_symmetry: 11.706, land_plie: 103.398 } },
  // The turns carry on past the cut (59.0 s of blind 3), so this one is said as the clip cuts away.
  { at: 10.45, move: 'seconde', metrics: { seconde_leg_height: 65.542, seconde_leg_knee: 165.543, seconde_height_drop: 6.051, seconde_travel: 0.557, passe_connection: 0.294 } },
  { at: 12.11, move: 'calypso', metrics: { calypso_front_ext: 179.649, calypso_back_height: 85.919, calypso_front_height: 72.551, calypso_arch: 6.429, land_plie: 80.538 } },
]
const FEEDBACK = MOVES.map((m) => feedbackFor(m))

export default function LiveDemo({ onClose, cta }: { onClose: () => void; cta: { label: string; onClick: () => void } }) {
  const dialog = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const [shown, setShown] = useState(0)   // how many of MOVES the video has reached
  useSampleSkeleton(video, canvas, '/media/me/session.pose.json')

  // The moves appear as the video reaches them. When it loops, the session starts over.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const t = video.current?.currentTime ?? 0
      const n = MOVES.filter((m) => t >= m.at).length
      setShown((s) => (s === n ? s : n))
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // A modal: focus on Close, Tab kept inside, Escape closes, the page behind doesn't scroll.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab' || !dialog.current) return
      const all = [...dialog.current.querySelectorAll<HTMLElement>('button, a[href]')]
      const first = all[0], last = all.at(-1)
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus()
    }
  }, [])

  const cues = MOVES.slice(0, shown).map((m, i) => ({ ...m, index: i + 1, fb: FEEDBACK[i] })).reverse()
  const tallies = new Map<MoveKind, number>()
  for (const m of MOVES.slice(0, shown)) tallies.set(m.move, (tallies.get(m.move) ?? 0) + 1)
  const latest = cues[0]

  // On <body>: a transformed ancestor (the front page's hero, a page's entry animation) would otherwise be
  // what `fixed` is relative to.
  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label="Live demo"
      className="fixed inset-0 z-50 animate-enter overflow-y-auto bg-[rgb(23_21_28/0.5)] backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget || e.target === e.currentTarget.firstElementChild) onClose() }}
    >
      <div className="mx-auto grid min-h-full w-full max-w-6xl grid-cols-1 content-start gap-3 px-2.5 pb-[calc(var(--safe-bottom)+12px)] pt-[max(10px,var(--safe-top))] min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,360px)] min-[901px]:content-center min-[901px]:items-stretch min-[901px]:gap-3.5 min-[901px]:px-6 min-[901px]:py-6">
        {/* The "camera": the user dancing, with the skeleton, the counts and the newest cue on it, as on Live. */}
        <div className="self-start rounded-[2.25rem] bg-[#6C7F8E] p-2 shadow-[var(--shadow-lift)] sm:p-3 min-[901px]:self-center">
          <div className="stage aspect-video rounded-[1.75rem] bg-ink sm:rounded-[1.6rem]">
            <video
              ref={video}
              src="/media/me/session.mp4"
              poster="/media/me/session.jpg"
              muted
              loop
              playsInline
              autoPlay
              preload="auto"
              aria-label="A switch arabesque, a pirouette, a russian, second turns and a calypso"
            />
            <canvas ref={canvas} />
            <div className="absolute inset-x-3 top-3 z-[2] flex items-start gap-2 sm:inset-x-4 sm:top-4">
              <span className="frost chip shrink-0 font-semibold">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#D9485E]" aria-hidden /> Live demo
              </span>
              <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:flex">
                {[...tallies].map(([k, n]) => (
                  <span key={k} className="frost chip">
                    {MOVE_TALLY[k]} <span className="font-semibold">{n}</span>
                  </span>
                ))}
              </div>
              <button
                ref={closeBtn}
                onClick={onClose}
                className="frost ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                aria-label="Close the demo"
              >
                <Icon name="x" size={18} strokeWidth={2.4} />
              </button>
            </div>
            {/* The newest cue over the video for a few seconds (not on a phone, where it would hide the dancer: the list is right below). */}
            {latest && (
              <div key={latest.index} className="animate-flash absolute inset-x-4 top-[66px] z-[2] hidden justify-center sm:flex" aria-hidden>
                <div className="frost max-w-[34rem] rounded-[22px] px-5 py-3 text-center">
                  <p className="text-xs font-medium text-muted">#{latest.index} · {MOVE_LABEL[latest.move]}{MOVE_VERB[latest.move]}</p>
                  <p className="font-semibold leading-snug">{latest.fb.kind === 'unassessable' ? 'Counted, but too quick to judge' : latest.fb.cue}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* The moves as they happen, newest first, as on Live; then the way in. */}
        <aside aria-label="This session" className="band flex flex-col overflow-hidden rounded-[2.25rem] shadow-[var(--shadow-lift)] min-[901px]:h-[min(580px,calc(100svh-48px))]">
          <div className="flex items-end justify-between gap-3 px-[22px] pb-[18px] pt-5">
            <div>
              <p className="eyebrow mb-1.5 text-ink">This session</p>
              <h2 className="font-display text-[1.9rem] leading-none">
                {shown} <small className="text-base">{shown === 1 ? 'move' : 'moves'}</small>
              </h2>
            </div>
            <Mascot width={64} className="mb-[-24px] shrink-0" />
          </div>
          <div className="relative z-[1] flex min-h-0 flex-1 flex-col rounded-t-[26px] bg-surface px-[18px] pb-4 pt-1.5">
            <ol className="min-h-[120px] flex-1 overflow-auto" aria-live="polite" aria-label="Feedback, newest first">
              {cues.length === 0 ? (
                <li className="py-[18px] text-[0.92rem] text-muted">I&rsquo;ll list the moves here as they happen.</li>
              ) : (
                cues.map((c, i) => (
                  <li key={c.index} className="flex items-start gap-3 border-b border-line py-3.5 last:border-b-0">
                    <MoveIcon move={c.move} family={MOVE_FAMILY[c.move]} size={36} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-display text-[1.05rem] font-medium">{MOVE_LABEL[c.move]}{MOVE_VERB[c.move]}</span>
                        <span className="text-xs text-muted">#{c.index}</span>
                        {i === 0 && <span className="band rounded-full px-2 py-0.5 text-[0.7rem] font-semibold">Latest</span>}
                      </p>
                      <Feedback fb={c.fb} drill={false} />
                    </div>
                    {c.fb.kind === 'praise' && (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold tabular-nums text-[#F8E6D6]" aria-label={`Score ${c.fb.score}`}>
                        {c.fb.score}
                      </span>
                    )}
                  </li>
                ))
              )}
            </ol>
            <div className="space-y-3 border-t border-line pt-3.5">
              <p className="text-[0.84rem] text-muted">A recorded session. The coaching is what Live says about each of these moves.</p>
              <button onClick={cta.onClick} className="btn btn-dark w-full">{cta.label}</button>
            </div>
          </div>
        </aside>
      </div>
    </div>,
    document.body,
  )
}
