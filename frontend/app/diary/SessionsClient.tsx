'use client'
// Sessions, in the ocean look (the user's pick on /preview, 2026-12-21): the latest score and the line of
// every score (the page's one pink band), the average and the count, then the clips as squares, grouped by
// month (Latest) or ranked (Top scores). A session's rename and delete are on its own page (the menu).
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { cachedSessions, deleteSession, displayTitle, formatDate, listSessions, useAuthToken, type SessionSummary } from '@/lib/sessions'
import { ConfirmModal } from '@/components/sessions/SessionCards'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'

type Order = 'latest' | 'top'

/** "November", or "November 2025" for another year. */
function monthOf(iso: string): string {
  const d = new Date(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' })
}

export default function SessionsClient() {
  const { token, ready } = useAuthToken()
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [order, setOrder] = useState<Order>('latest')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!ready) return
    if (!token) {
      setLoading(false)
      return
    }
    // This tab's last list first (instant), then the fresh one from the backend replaces it.
    const cached = cachedSessions(token)
    if (cached) {
      setSessions(cached)
      setLoading(false)
    }
    listSessions(token)
      .then(setSessions)
      .catch((e: Error) => { if (!cached) setError(e.message) })
      .finally(() => setLoading(false))
  }, [ready, token])

  async function deleteAll() {
    if (!token) return
    setBusy(true)
    await Promise.all(sessions.map((s) => deleteSession(token, s.id)))
    setSessions([])
    setBusy(false)
    setConfirmAll(false)
  }

  const top = [...sessions].sort((a, b) => (b.overall_score ?? -1) - (a.overall_score ?? -1))
  // Latest: newest first, a heading for each month.
  const months: Array<{ month: string; list: SessionSummary[] }> = []
  for (const s of sessions) {
    const m = monthOf(s.created_at)
    if (months.at(-1)?.month !== m) months.push({ month: m, list: [] })
    months.at(-1)!.list.push(s)
  }

  return (
    <div className="sea-in mx-auto w-full max-w-[1180px] px-3 pt-2 sm:px-6">
      {confirmAll && (
        <ConfirmModal
          title="Delete every session?"
          body="This permanently deletes all sessions, their videos and their coaching. It can't be undone."
          confirm="Delete all"
          busy={busy}
          onConfirm={deleteAll}
          onCancel={() => setConfirmAll(false)}
        />
      )}

      <h1 className="mt-3 px-1 font-display text-[3rem] leading-tight lg:mt-6">Sessions</h1>

      {loading ? (
        <div className="flex items-center gap-3 px-1.5 py-8">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#F3EFE4] border-t-transparent" />
          Loading sessions…
        </div>
      ) : error ? (
        <p className="card mt-4 p-5 text-berry">{error}</p>
      ) : sessions.length === 0 ? (
        <EmptySessions />
      ) : (
        <>
          <ScoreOverTime sessions={sessions} />

          <div className="mt-6 flex items-center justify-between gap-3 px-1 lg:mt-8">
            <h2 className="font-display text-[1.35rem] lg:text-[1.6rem]">{order === 'latest' ? 'Your clips' : 'Top scores'}</h2>
            {sessions.length > 1 && (
              <div className="sea-switch" role="group" aria-label="Order">
                {(['latest', 'top'] as Order[]).map((o) => (
                  <button key={o} onClick={() => setOrder(o)} aria-pressed={order === o}>
                    {o === 'latest' ? 'Latest' : 'Top scores'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {order === 'latest' ? (
            months.map(({ month, list }) => (
              <section key={month} aria-label={month} className="mt-3">
                <h3 className="mb-2 px-1 text-[0.88rem] font-semibold">{month}</h3>
                <Clips list={list} />
              </section>
            ))
          ) : (
            <section aria-label="Highest score first" className="mt-3">
              <Clips list={top} />
            </section>
          )}

          <div className="mt-6 flex justify-end px-1">
            <button onClick={() => setConfirmAll(true)} className="btn btn-sea-quiet btn-sm">
              <Icon name="trash" size={16} /> Delete all
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** The sessions as squares: the picture, a Live tag, the score. */
function Clips({ list }: { list: SessionSummary[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 lg:gap-3">
      {list.map((x) => <Clip key={x.id} session={x} />)}
    </ul>
  )
}

function Clip({ session }: { session: SessionSummary }) {
  const [thumbOk, setThumbOk] = useState(true)
  const title = displayTitle(session.title)
  const live = /^live session/i.test(title)
  const score = session.overall_score
  return (
    <li>
      <Link
        href={`/session/${session.id}`}
        aria-label={`${title}, ${formatDate(session.created_at)}${score === null ? '' : `, score ${score}`}`}
        title={`${title} · ${formatDate(session.created_at)}`}
        className="group relative block aspect-square overflow-hidden rounded-xl bg-[#14233A] lg:rounded-2xl"
      >
        {session.thumb_url && thumbOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={session.thumb_url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" onError={() => setThumbOk(false)} />
        ) : (
          <span className="flex h-full items-end justify-center"><Mascot color="sand" width={64} mood="sleepy" className="h-auto w-12" /></span>
        )}
        {live && <span className="absolute left-1.5 top-1.5 rounded-full bg-[#14233A] px-2 py-0.5 text-[0.68rem] font-bold text-[#F8E6D6] lg:left-2 lg:top-2 lg:text-[0.72rem]">Live</span>}
        {score !== null && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#FBF3EA] px-2 py-0.5 text-[0.8rem] font-bold tabular-nums text-ink lg:bottom-2 lg:left-2 lg:px-2.5 lg:text-[0.85rem]">{score}</span>
        )}
      </Link>
    </li>
  )
}

/** The score over time: best, average and change since the first scored session, over a line of every session's score. */
function ScoreOverTime({ sessions }: { sessions: SessionSummary[] }) {
  const scored = sessions.filter((s) => typeof s.overall_score === 'number').reverse()   // oldest first
  const scores = scored.map((s) => s.overall_score as number)
  const latest = scores.at(-1)
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const change = scores.length > 1 ? scores.at(-1)! - scores[0] : 0

  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-[minmax(0,1fr)_220px_220px] lg:gap-4">
      <section className="band col-span-2 rounded-2xl p-4 lg:col-span-1 lg:rounded-[24px] lg:p-5" aria-label="Your scores over time">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[0.85rem] font-semibold lg:text-[0.9rem]">Latest score</p>
            <p className="mt-1 font-display text-[2.8rem] leading-none lg:text-[3rem]">
              {latest ?? '–'}{latest !== undefined && <span className="ml-1 font-sans text-[1rem] font-semibold">/100</span>}
            </p>
          </div>
          {/* Only an improvement is shown (the user, 2026-11-25): a drop since the first session is left out. */}
          {change > 0 && <span className="mb-1 rounded-full bg-[#FBF3EA] px-3 py-1 text-[0.8rem] font-semibold lg:text-[0.85rem]">+{change} since your first</span>}
        </div>
        {scored.length > 1
          ? <div className="mt-3"><TrendLine sessions={scored} /></div>
          : <p className="mt-3 py-4 text-[0.92rem]">Your scores will draw a line here after your second session.</p>}
      </section>
      <div className="sun-tile flex flex-col justify-between rounded-2xl p-4 lg:rounded-[24px] lg:p-5">
        <p className="text-[0.82rem] font-semibold lg:text-[0.9rem]">Average</p>
        <p className="mt-1 font-display text-[2.3rem] leading-none lg:text-[3.4rem]">{avg ?? '–'}</p>
      </div>
      <div className="sea-shade flex flex-col justify-between rounded-2xl p-4 lg:rounded-[24px] lg:p-5">
        <p className="text-[0.82rem] font-semibold lg:text-[0.9rem]">Sessions</p>
        <p className="mt-1 font-display text-[2.3rem] leading-none lg:text-[3.4rem]">{sessions.length}</p>
      </div>
    </div>
  )
}

/** Each session's score as a smooth line, oldest to newest; a dot opens its session. */
function TrendLine({ sessions }: { sessions: SessionSummary[] }) {
  const router = useRouter()
  const ref = useRef<SVGSVGElement>(null)
  const [W, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const H = 120, L = 30, R = 14, T = 12, B = 24
  const scores = sessions.map((s) => s.overall_score as number)
  const lo = Math.max(0, Math.floor((Math.min(...scores) - 6) / 10) * 10)
  const x = (i: number) => L + (i * (W - L - R)) / (sessions.length - 1)
  const y = (v: number) => T + ((100 - v) / (100 - lo || 1)) * (H - T - B)
  const p = scores.map((v, i) => [x(i), y(v)])
  let d = `M${p[0][0]} ${p[0][1]}`
  for (let i = 1; i < p.length; i++) {
    const mx = (p[i - 1][0] + p[i][0]) / 2
    d += ` C${mx} ${p[i - 1][1]}, ${mx} ${p[i][1]}, ${p[i][0]} ${p[i][1]}`
  }
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  return (
    <svg ref={ref} className="block h-[120px] w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Score of each session, oldest to newest">
      <defs>
        <linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D48D91" stopOpacity="0.45" />
          <stop offset="1" stopColor="#D48D91" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[lo, 100].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgb(28 47 77 / 0.13)" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-muted text-[12px]">{v}</text>
        </g>
      ))}
      <path d={`${d} L${p.at(-1)![0]} ${H - B} L${p[0][0]} ${H - B} Z`} fill="url(#trendArea)" />
      <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {sessions.map((s, i) => (
        <a
          key={s.id}
          href={`/session/${s.id}`}
          onClick={(e) => { e.preventDefault(); router.push(`/session/${s.id}`) }}
          aria-label={`${displayTitle(s.title)}, ${formatDate(s.created_at)}: ${s.overall_score}`}
          className="[&:hover>circle]:[r:7] [&:focus>circle]:[r:7]"
        >
          <title>{`${displayTitle(s.title)} · ${day(s.created_at)} · ${s.overall_score}`}</title>
          <circle cx={p[i][0]} cy={p[i][1]} r="4.5" fill={i === sessions.length - 1 ? '#D48D91' : '#FBF3EA'} stroke="var(--color-ink)" strokeWidth="2" className="transition-[r] duration-200" />
        </a>
      ))}
      <text x={L} y={H - 6} className="fill-muted text-[12px]">{day(sessions[0].created_at)}</text>
      <text x={W - R} y={H - 6} textAnchor="end" className="fill-muted text-[12px]">{day(sessions.at(-1)!.created_at)}</text>
    </svg>
  )
}

export function EmptySessions() {
  return (
    <div className="sea-glass mt-4 flex flex-col items-center gap-4 rounded-[24px] px-6 py-12 text-center">
      <Mascot width={120} look={1} mood="sleepy" />
      <div>
        <p className="font-display text-2xl">Nothing here yet</p>
        <p className="mt-1 text-muted">Coached clips and saved Live sessions will appear here.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/analyze" className="btn btn-sea">
          <Icon name="upload" size={18} /> Upload a video
        </Link>
        <Link href="/live" className="btn btn-sea-quiet">
          <Icon name="camera" size={18} /> Dance live
        </Link>
      </div>
    </div>
  )
}
