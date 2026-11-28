'use client'
// Upload's pieces (before a clip is picked), in the vintage look: the Dance live tile beside the upload
// card, what the coach knows, and the tips. The upload card itself stays in AnalyzeClient, which owns
// the file and the analysis. The user took the practice numbers and the latest session off this page
// (2026-11-20: "it's already in Sessions"; the page needed less text and more to look at).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useSampleSkeleton } from '@/lib/useSampleSkeleton'
import { COACHED_MOVES, FAMILY_LABEL, MOVE_LABEL } from '@/lib/moves'
import Icon from '@/components/ui/Icon'

/** "Good evening" and today's date, read on this device (so not at build time). */
export function useToday(): { greeting: string; date: string } | null {
  const [today, setToday] = useState<{ greeting: string; date: string } | null>(null)
  useEffect(() => {
    const now = new Date()
    const h = now.getHours()
    setToday({
      greeting: h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening',
      date: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    })
  }, [])
  return today
}

/** The way into Live, the same size as the upload card: the user dancing, with the skeleton on. */
export function LiveTile() {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useSampleSkeleton(video, canvas, '/media/me/session.pose.json')
  return (
    <Link href="/live" aria-label="Start live coaching" className="group relative block overflow-hidden rounded-[2.25rem] shadow-[var(--shadow)]">
      <div className="stage absolute inset-0 rounded-[inherit]">
        <video ref={video} src="/media/me/session.mp4" poster="/media/me/session.jpg" muted loop playsInline autoPlay preload="metadata" style={{ objectPosition: '50% 40%' }} />
        <canvas ref={canvas} />
      </div>
      <span className="frost absolute left-3 top-3 z-[2] inline-flex items-center gap-[7px] rounded-full px-3 py-1.5 text-[0.8rem] font-semibold">
        <span className="h-2 w-2 animate-pulse rounded-full bg-[#D9485E]" aria-hidden /> Live
      </span>
      <div className="frost absolute inset-x-2.5 bottom-2.5 z-[2] flex items-center gap-3 rounded-[22px] py-3 pl-[18px] pr-3">
        <div>
          <h3 className="font-display text-[1.3rem] font-medium leading-[1.15]">Dance live</h3>
          <p className="text-[0.88rem] text-muted">I&rsquo;ll give you corrections as you go.</p>
        </div>
        <span className="ml-auto flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-ink text-[#F8E6D6] transition-transform duration-300 group-hover:translate-x-[3px]">
          <Icon name="arrowRight" size={20} />
        </span>
      </div>
    </Link>
  )
}

export function CoachedMoves() {
  return (
    <section className="card rounded-[2.25rem] p-[clamp(20px,3vw,26px)]">
      <h2 className="font-display text-[1.3rem] font-medium leading-tight">Moves I can coach</h2>
      <p className="text-muted">I can identify and analyze the following moves.</p>
      <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3 md:gap-5">
        {COACHED_MOVES.map((g) => (
          <div key={g.family}>
            <h3 className="mb-2.5 font-display text-[1.05rem] font-medium leading-tight">{FAMILY_LABEL[g.family]}</h3>
            <ul className="flex flex-wrap gap-[7px]">
              {g.moves.map((m) => (
                <li key={m} className="chip bg-teal-light/55">{m === 'jump' ? 'Straight jump' : MOVE_LABEL[m]}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Tips() {
  return (
    <section className="card rounded-[2.25rem] p-[clamp(20px,3vw,26px)]">
      <p className="eyebrow">For the best critiques</p>
      <ul className="mt-2.5 grid grid-cols-1 gap-x-5 gap-y-2.5 md:grid-cols-2">
        {[
          'Keep your whole body in frame',
          'One dancer and a steady camera',
          'As our pose tracker is limited, face the side for leaps, arabesques and front battements. Face the front for tilts, russians and everything else.',
          'Keep filming for at least 1 second after your last move.',
        ].map((t) => (
          <li key={t} className="flex items-start gap-2.5 text-[0.9rem]">
            <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[#F8E6D6]">
              <Icon name="check" size={12} strokeWidth={3} />
            </span>
            {t}
          </li>
        ))}
      </ul>
    </section>
  )
}
