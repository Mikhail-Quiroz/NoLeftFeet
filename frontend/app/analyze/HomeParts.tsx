'use client'
// Upload's pieces before a clip is picked, in the ocean look (the user's pick on /preview, 2026-12-21):
// the big tile (the user dancing with the skeleton on, then the pink band with Choose a video), the Dance
// live tile, and "N moves I can coach", which opens the list. The upload itself stays in AnalyzeClient,
// which owns the file and the analysis. The user took the practice numbers and the latest session off this
// page (2026-11-20: "it's already in Sessions").
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useSampleSkeleton } from '@/lib/useSampleSkeleton'
import { COACHED_MOVES, FAMILY_LABEL, MOVE_LABEL } from '@/lib/moves'
import Icon from '@/components/ui/Icon'
import MoveIcon from '@/components/ui/MoveIcon'

/** Today's date, read on this device (so not at build time). */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null)
  useEffect(() => {
    setToday(new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))
  }, [])
  return today
}

/** The user's own clip with the skeleton the app read off it. */
export function SampleClip({ className = '', position = '50% 40%' }: { className?: string; position?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useSampleSkeleton(video, canvas, '/media/me/session.pose.json')
  return (
    <div className={`stage ${className}`}>
      <video ref={video} src="/media/me/session.mp4" poster="/media/me/session.jpg" muted loop playsInline autoPlay preload="metadata" style={{ objectPosition: position }} aria-hidden />
      <canvas ref={canvas} aria-hidden />
    </div>
  )
}

/** The way into Live: the user's quick cuts on a dark see-through tile. */
export function LiveTile({ className = '' }: { className?: string }) {
  return (
    <Link href="/live" className={`sea-shade group flex flex-col overflow-hidden rounded-2xl text-left lg:rounded-[24px] ${className}`}>
      <video src="/media/me/hero.mp4" poster="/media/me/hero.jpg" muted loop playsInline autoPlay preload="metadata" aria-hidden
        className="h-[118px] w-full shrink-0 object-cover lg:h-auto lg:min-h-0 lg:flex-1" style={{ objectPosition: '60% 24%' }} />
      <span className="mt-auto p-3.5 lg:mt-0 lg:p-5">
        <span className="flex items-center justify-between gap-2 font-display text-[1.45rem] leading-tight lg:text-[1.7rem]">
          Dance live
          <Icon name="arrowRight" size={20} className="shrink-0 transition-transform duration-300 group-hover:translate-x-[3px]" />
        </span>
        <span className="mt-0.5 block text-[0.82rem] leading-snug lg:text-[0.95rem]">I&rsquo;ll give you corrections as you go.</span>
      </span>
    </Link>
  )
}

export const MOVE_COUNT = COACHED_MOVES.reduce((n, g) => n + g.moves.length, 0)

/** "19 moves I can coach", by family; it opens the list. */
export function MovesTile({ onOpen, className = '' }: { onOpen: () => void; className?: string }) {
  return (
    <button onClick={onOpen} className={`sea-glass flex flex-col justify-between rounded-2xl p-3.5 text-left transition-colors hover:bg-[rgb(255_255_255/0.12)] lg:rounded-[24px] lg:p-5 ${className}`}>
      <span>
        <span className="block font-display text-[2.6rem] leading-none lg:text-[4rem]">{MOVE_COUNT}</span>
        <span className="mt-1 block text-[0.9rem] font-semibold leading-tight lg:text-[1.05rem]">moves I can coach</span>
      </span>
      <span className="block space-y-0.5 text-[0.82rem] lg:space-y-1 lg:text-[0.95rem]">
        {COACHED_MOVES.map((g) => <span key={g.family} className="block">{g.moves.length} {FAMILY_LABEL[g.family].toLowerCase()}</span>)}
      </span>
    </button>
  )
}

/** The list of every move, for the sheet. */
export function CoachedMoves() {
  return (
    <div className="mt-4 space-y-5">
      <p className="text-[0.93rem] text-muted">I can identify and analyze the following moves.</p>
      {COACHED_MOVES.map((g) => (
        <div key={g.family}>
          <h3 className="mb-2.5 flex items-center gap-2 font-display text-[1.08rem]"><MoveIcon move={null} family={g.family} size={28} />{FAMILY_LABEL[g.family]}</h3>
          <ul className="flex flex-wrap gap-[7px]">
            {g.moves.map((m) => <li key={m} className="rounded-full bg-[#F1E2D3] px-3 py-1 text-[0.84rem] font-medium">{m === 'jump' ? 'Straight jump' : MOVE_LABEL[m]}</li>)}
          </ul>
        </div>
      ))}
    </div>
  )
}

export const TIPS = [
  'Keep your whole body in frame',
  'One dancer and a steady camera',
  'As our pose tracker is limited, face the side for leaps, arabesques and front battements. Face the front for tilts, russians and everything else.',
  'Keep filming for at least 1 second after your last move.',
]

/** The tips, for the sheet that opens before a video is chosen. */
export function Tips() {
  return (
    <ul className="mt-4 space-y-3">
      {TIPS.map((t) => (
        <li key={t} className="flex items-start gap-2.5 text-[0.93rem]">
          <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[#F8E6D6]">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
          {t}
        </li>
      ))}
    </ul>
  )
}
