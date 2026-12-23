'use client'
// One analyzed clip, in the ocean layout the user picked on /preview (2026-12-22):
// - Computer: the header over the left column, the date and actions over the right. Under it the video
//   with a timeline of the moves (MoveTrack: one row that slides and follows the video), beside the score
//   and the picked move's note, drawn on the frame that shows it (Still). It opens on the first move.
// - Phone: the video, the score and count tiles, the one note to work on first (the page's pink band),
//   then every move as a square; tap one for its note in a sheet.
// A correction that can be drawn is drawn (lib/upload/notes.ts picks the frame, the joint and the words);
// any other move shows its own moment with the skeleton. The video stops on a note's frame to draw it too.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RepFeedback } from '@/lib/live/scoring'
import { formatTime, metricLabel, type ReportMove, type SessionReport } from '@/lib/upload/report'
import { notesFor, type VideoNote } from '@/lib/upload/notes'
import type { PoseTrack } from '@/lib/upload/poseTrack'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'
import MoveIcon, { FAMILY_STYLE } from '@/components/ui/MoveIcon'
import Sheet from '@/components/ui/Sheet'
import MoveTrack, { type TrackMove } from './MoveTrack'
import SkeletonVideo from './SkeletonVideo'
import Still, { preloadStills } from './Still'

/** The computer layout from this width up. */
const WIDE = '(min-width: 1024px)'
function useWide() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && matchMedia(WIDE).matches)
  useEffect(() => {
    const q = matchMedia(WIDE)
    const on = () => setWide(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return wide
}

interface Item {
  i: number
  m: ReportMove
  note: VideoNote | null
  /** The moment its still shows: the note's frame, else the middle of the move. */
  t: number
}

/** What a move's note card says over its cue. */
function verdict(it: Item, focus: boolean): string {
  if (focus) return 'Work on this first'
  const k = it.m.feedback.kind
  if (k === 'praise') return 'Nothing to correct'
  if (k === 'unassessable') return 'Counted'
  return 'Work on this'
}

export default function Results({
  report,
  videoSrc,
  track,
  head,
  side,
}: {
  report: SessionReport
  videoSrc: string | null
  track: PoseTrack | null
  /** Over the left column: the back link and the title. */
  head?: React.ReactNode
  /** Over the right column: the date and the actions. */
  side?: React.ReactNode
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const wide = useWide()
  const [aspect, setAspect] = useState(16 / 9)
  const [length, setLength] = useState(report.duration_s)
  const [sel, setSel] = useState(0)
  const [sheet, setSheet] = useState<number | null>(null)

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const size = () => {
      if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight)
      if (Number.isFinite(v.duration) && v.duration > 0) setLength(v.duration)
    }
    v.addEventListener('loadedmetadata', size)
    size()
    return () => v.removeEventListener('loadedmetadata', size)
  }, [videoSrc, wide])

  const notes = useMemo(() => (videoSrc ? notesFor(report, track, aspect) : []), [report, track, aspect, videoSrc])
  const items: Item[] = useMemo(() => report.moves.map((m, i) => {
    const note = notes.find((n) => n.move === i) ?? null
    return { i, m, note, t: note?.t ?? (m.start_s + m.end_s) / 2 }
  }), [report.moves, notes])

  // The one to work on first: the move the focus was first given on, else the lowest-scored correction.
  const focus = useMemo(() => {
    const f = report.focus
    const exact = f ? items.find(({ m }) => m.start_s === f.at_s && m.feedback.kind === 'correction' && m.feedback.cue === f.cue) : undefined
    if (exact) return exact
    const fixes = items.filter(({ m }) => m.feedback.kind === 'correction')
    return fixes.sort((a, b) => (a.m.score ?? 100) - (b.m.score ?? 100))[0] ?? null
  }, [items, report.focus])
  const best = useMemo(() => [...items].filter(({ m }) => m.score !== null).sort((a, b) => (b.m.score ?? 0) - (a.m.score ?? 0))[0] ?? items[0] ?? null, [items])
  const toWork = items.filter(({ m }) => m.feedback.kind === 'correction').length

  useEffect(() => {
    preloadStills(videoSrc, items.map((it) => it.t))
  }, [videoSrc, items])

  const trackMoves: TrackMove[] = useMemo(() => items.map(({ i, m }) => ({ id: i, start: m.start_s, label: m.label, score: m.score, move: m.move, family: m.family })), [items])

  /** Play the move from its start (on a phone, scroll up to the video first). */
  const watch = (it: Item) => {
    setSheet(null)
    const v = videoRef.current
    if (!v) return
    v.currentTime = Math.max(0, it.m.start_s - 0.3)
    void v.play().catch(() => {})
    if (!wide) v.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const header = (head || side) && (
    <>
      {head && <div className="min-w-0 lg:col-start-1 lg:row-start-1">{head}</div>}
      {/* Starting at the score tile's left edge (the user, 2026-12-22). Cream, not muted: under the light
          beams muted text measured 4.1:1. */}
      {side && <div className="mt-1 flex min-w-0 items-end pb-2 lg:col-start-2 lg:row-start-1 lg:mt-0">{side}</div>}
    </>
  )

  if (report.no_moves_detected) {
    return (
      <div className="space-y-5">
        {header && <div className="grid gap-x-6 lg:grid-cols-[minmax(0,1fr)_400px]">{header}</div>}
        <NoMoves />
        {videoSrc && (
          <div className="overflow-hidden rounded-[24px]">
            <SkeletonVideo src={videoSrc} track={track} videoRef={videoRef} />
          </div>
        )}
      </div>
    )
  }

  const legacy = report.legacy && (
    <p className="cream flex items-start gap-2 rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
      <Icon name="info" size={18} className="mt-0.5 shrink-0" />
      This session was analyzed by an outdated detector. Upload the clip again for more accurate feedback.
    </p>
  )

  const video = videoSrc && (
    <div className="overflow-hidden rounded-2xl lg:rounded-[24px]">
      <SkeletonVideo src={videoSrc} track={track} videoRef={videoRef} notes={notes} />
    </div>
  )

  const score = (
    <section className={`sun-tile rounded-2xl p-4 lg:flex lg:items-end lg:gap-4 lg:rounded-[24px] lg:px-6 lg:py-5`} aria-label="Technique score">
      {wide ? (
        <>
          <ScoreNumber value={report.overall_score} className="text-[3.6rem] leading-[0.85]" />
          <p className="pb-1 text-[0.92rem]">
            <span className="block font-semibold">Technique score</span>
            {items.length} move{items.length === 1 ? '' : 's'} · {toWork} to work on
          </p>
        </>
      ) : (
        <>
          <p className="text-[0.82rem] font-semibold">Technique score</p>
          <ScoreNumber value={report.overall_score} className="mt-1 text-[2.8rem] leading-none" />
        </>
      )}
    </section>
  )

  const sheetItem = sheet === null ? null : items[sheet]

  // ── Computer ───────────────────────────────────────────────────────────────────────────
  if (wide && videoSrc) {
    const it = items[Math.min(sel, items.length - 1)]
    const pick = (mv: TrackMove) => {
      setSel(mv.id)
      const v = videoRef.current
      if (v) { v.pause(); v.currentTime = items[mv.id].m.start_s }
    }
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_400px] gap-x-6">
        {header}
        <div className="col-start-1 row-start-2 min-w-0 space-y-4 self-center py-3">
          {legacy}
          {video}
          <section className="sea-glass rounded-[24px] px-5 py-5" aria-label="Your moves">
            <MoveTrack moves={trackMoves} duration={Math.max(length, ...items.map(({ m }) => m.end_s), 0.1)} sel={it.i} pick={pick} video={videoRef} onReach={(mv) => setSel(mv.id)} />
          </section>
        </div>
        <aside className="col-start-2 row-start-2 min-w-0 space-y-4 py-3">
          {score}
          {it && <NoteCard key={it.i} it={it} focus={it.i === focus?.i} src={videoSrc} track={track} onWatch={() => watch(it)} />}
        </aside>
      </div>
    )
  }

  // ── Phone (and any session without a video) ────────────────────────────────────────────
  const first = focus ?? best
  return (
    <div className="space-y-4">
      {header && <div className="grid gap-x-6 lg:grid-cols-[minmax(0,1fr)_400px]">{header}</div>}
      {legacy}
      {video}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
        {score}
        <div className="sea-glass rounded-2xl p-4 lg:rounded-[24px]">
          <p className="text-[0.82rem] font-semibold">{items.length} move{items.length === 1 ? '' : 's'}</p>
          <p className="mt-1 font-display text-[2.8rem] leading-none">{toWork}<span className="ml-1.5 font-sans text-[0.9rem] font-semibold">to work on</span></p>
        </div>
        {first && (
          <div className="col-span-2">
            <NoteCard it={first} focus={first.i === focus?.i} band src={videoSrc} track={track} onWatch={videoSrc ? () => watch(first) : undefined} square />
          </div>
        )}
      </div>

      <div className="px-1 pt-2">
        <h2 className="font-display text-[1.4rem]">Every move</h2>
        <p className="text-[0.88rem] text-muted">Tap one to see my note.</p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((it, n) => {
          const wideTile = n === items.length - 1 && items.length % 2 === 1
          const fb = it.m.feedback
          return (
            <li key={it.i} className={wideTile ? 'col-span-2 sm:col-span-1' : ''}>
              <button
                onClick={() => setSheet(it.i)}
                aria-label={`${it.m.label}${it.m.score === null ? '' : `, ${it.m.score}`}. ${verdict(it, false)}`}
                className="relative block w-full overflow-hidden rounded-xl text-left"
              >
                {videoSrc ? (
                  <Still src={videoSrc} track={track} t={it.t} note={it.note} aspect={wideTile && !wide ? 2 : 1} bare fallback={<TileIcon m={it.m} />} />
                ) : (
                  <div className="relative bg-[#14233A]" style={{ aspectRatio: wideTile && !wide ? '2' : '1' }}><TileIcon m={it.m} /></div>
                )}
                <span className={`absolute bottom-2 left-2 right-2 flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[0.82rem] font-semibold text-ink ${fb.kind === 'correction' ? 'bg-[#F2CEAE]' : 'bg-[#FBF3EA]'}`}>
                  <MoveIcon move={it.m.move} family={it.m.family} size={22} />
                  <span className="min-w-0 flex-1 truncate">{it.m.label}</span>
                  {it.m.score !== null && <span className="tabular-nums">{it.m.score}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {sheetItem && (
        <Sheet title={sheetItem.m.label} onClose={() => setSheet(null)}>
          <div className="mt-3">
            {videoSrc && <Still src={videoSrc} track={track} t={sheetItem.t} note={sheetItem.note} aspect={4 / 3} className="rounded-xl" />}
            <NoteText it={sheetItem} focus={sheetItem.i === focus?.i} />
            {videoSrc && (
              <button onClick={() => watch(sheetItem)} className="btn btn-dark mt-4 w-full"><Icon name="play" size={15} />Watch this move</button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}

function ScoreNumber({ value, className = '' }: { value: number | null; className?: string }) {
  if (value === null) return <p className={`font-display ${className}`}>&ndash;</p>
  return (
    <p className={`font-display tabular-nums ${className}`}>
      {value}<span className="ml-1 font-sans text-[1rem] font-semibold">/100</span>
    </p>
  )
}

function TileIcon({ m }: { m: ReportMove }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center pb-8">
      <MoveIcon move={m.move} family={m.family} size={44} />
    </span>
  )
}

/** A move's note: its moment drawn on (when there is a video), what I said, and the way to watch it. */
function NoteCard({ it, focus, src, track, onWatch, band = false, square = false }: {
  it: Item
  focus: boolean
  src: string | null
  track: PoseTrack | null
  onWatch?: () => void
  /** The page's one pink band (the phone's "Work on this first"); otherwise the focus move gets it. */
  band?: boolean
  square?: boolean
}) {
  const pink = band || focus
  return (
    <section className={`overflow-hidden rounded-2xl lg:rounded-[24px] ${pink ? 'band' : 'shell'}`} aria-label={it.m.label}>
      {src && <Still src={src} track={track} t={it.t} note={it.note} aspect={square ? 1 : 4 / 3} fallback={<TileIcon m={it.m} />} />}
      <div className="p-4 lg:p-5">
        <NoteText it={it} focus={focus} tight />
        {onWatch && (
          <button onClick={onWatch} className="btn btn-dark btn-sm mt-3 w-full sm:w-auto"><Icon name="play" size={14} />Watch this move</button>
        )}
      </div>
    </section>
  )
}

/** The words of a note: the verdict, the move and when, the cue, why, the drill and the scoring. */
function NoteText({ it, focus, tight = false }: { it: Item; focus: boolean; tight?: boolean }) {
  const { m } = it
  const fb = m.feedback
  const said = fb.kind === 'correction' || fb.kind === 'praise' || fb.kind === 'fixed' ? fb : null
  const bits = [m.label, m.detail, `at ${formatTime(m.start_s)}`, m.score === null ? null : String(m.score)].filter(Boolean)
  return (
    <div className={tight ? '' : 'mt-3'}>
      <p className="text-[0.75rem] font-bold uppercase tracking-[0.12em]">{verdict(it, focus)}</p>
      <p className="mt-1 text-[0.9rem] font-semibold">{bits.join(' · ')}</p>
      {said ? (
        <>
          <p className="mt-1.5 font-display text-[1.25rem] leading-snug">{said.cue}</p>
          <More fb={fb} move={m} />
        </>
      ) : (
        <p className="mt-1.5 text-[0.92rem]">
          Counted, but this move was too blurry or too quick for me to judge. Try brighter light and keep your whole
          body in frame.
        </p>
      )}
    </div>
  )
}

/** Why, the drill, other corrections and the scoring, folded. */
function More({ fb, move }: { fb: RepFeedback; move: ReportMove }) {
  const [open, setOpen] = useState(false)
  const metrics = Object.entries(move.metric_scores)
  if (fb.kind === 'unassessable') return null
  return (
    <div className="mt-2">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1 text-[0.88rem] font-semibold underline underline-offset-4">
        {fb.kind === 'correction' ? 'Why, and a drill' : 'Why'}
        <Icon name="chevronDown" size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-[#FBF3EA] p-3 text-[0.9rem]">
          <p>{fb.why}</p>
          {fb.kind === 'correction' && fb.drill && <p><span className="font-bold">Drill: </span>{fb.drill}</p>}
          {fb.kind === 'correction' && fb.also.length > 0 && (
            <div>
              <p className="font-bold">Other corrections</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {fb.also.map((a) => <li key={a.cueId}>{a.cue}</li>)}
              </ul>
            </div>
          )}
          {metrics.length > 0 && (
            <div className="pt-1">
              <p className="font-bold">Specific scoring</p>
              <ul className="mt-2 space-y-2">
                {metrics.map(([k, s]) => (
                  <li key={k} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                    <span className="truncate">{metricLabel(k)}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-sunken">
                      <span className={`block h-full rounded-full ${FAMILY_STYLE[move.family ?? 'leap'].dot}`} style={{ width: `${s}%` }} />
                    </span>
                    <span className="text-right font-bold tabular-nums">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function NoMoves() {
  return (
    <div className="card flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
      <Mascot color="lilac" width={120} look={-1} mood="oops" />
      <div className="space-y-2">
        <h2 className="font-display text-2xl">I could not identify any moves.</h2>
        <p className="text-muted">
          I can coach split, switch, calypso, russian, firebird, tilt, switch tilt and switch arabesque leaps;
          pirouettes, second turns, changing-spot second turns, chaîné, piqué, leg hold, attitude and pencil turns; front and
          side battements, fan kicks and illusions; arabesques and straight jumps. Make sure your whole body stays in frame
          and that the clip keeps going for a second after your last move.
        </p>
      </div>
    </div>
  )
}

/** What was said about one move. `drill` adds the practice drill under a correction. (Live's cue card.) */
export function Feedback({ fb, drill = true }: { fb: RepFeedback; drill?: boolean }) {
  switch (fb.kind) {
    case 'correction':
      return (
        <div className="space-y-2">
          <p className="font-semibold leading-snug">{fb.cue}</p>
          <p className="text-sm text-muted">{fb.why}</p>
          {drill && fb.drill && (
            <p className="rounded-2xl bg-paper px-3 py-2 text-sm"><span className="font-bold">Drill · </span>{fb.drill}</p>
          )}
          {fb.also.length > 0 && (
            <div className="pt-1">
              <p className="eyebrow">Other corrections</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                {fb.also.map((a) => <li key={a.cueId}>{a.cue}</li>)}
              </ul>
            </div>
          )}
        </div>
      )
    case 'praise':
      return (
        <div className="space-y-1.5">
          <span className="chip bg-olive-soft text-olive-deep"><Icon name="check" size={14} />Nothing to correct</span>
          <p className="font-semibold leading-snug">{fb.cue}</p>
          <p className="text-sm text-muted">{fb.why}</p>
        </div>
      )
    case 'fixed':
      return (
        <div className="space-y-1">
          <p className="font-semibold leading-snug">{fb.cue}</p>
          <p className="text-sm text-muted">{fb.why}</p>
        </div>
      )
    case 'unassessable':
      // Distinct from praise on purpose: this move could not be measured, so saying it was clean
      // would be a claim nothing supports.
      return (
        <p className="text-sm text-muted">
          Counted, but this move was too blurry or too quick for me to judge. Try brighter light and keep your whole
          body in frame.
        </p>
      )
  }
}
