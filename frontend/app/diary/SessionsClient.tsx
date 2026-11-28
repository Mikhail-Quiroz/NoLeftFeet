'use client'
// Sessions, in the vintage look: the score over time (the page's one pink band), then every session as a
// row, grouped by month (Latest) or ranked (Top scores). The user's choice of rows over picture cards:
// square cards looked bad with many sessions (2026-11-16).
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { deleteSession, displayTitle, formatDate, listSessions, useAuthToken, type SessionSummary } from '@/lib/sessions'
import { ConfirmModal, SessionRow, useSessionActions } from '@/components/sessions/SessionCards'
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
  const actions = useSessionActions(token, setSessions)

  useEffect(() => {
    if (!ready) return
    if (!token) {
      setLoading(false)
      return
    }
    listSessions(token)
      .then(setSessions)
      .catch((e: Error) => setError(e.message))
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
    <div className="mx-auto w-full max-w-5xl animate-enter px-3.5 pt-2 sm:px-6">
      {actions.dialogs}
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

      <div className="mx-1.5 mb-6 mt-3.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2 min-h-6">{loading ? '' : `${sessions.length} session${sessions.length === 1 ? '' : 's'}`}</p>
          <h1 className="font-display text-[clamp(2.4rem,5.6vw,4rem)] leading-[1.05]">Sessions</h1>
        </div>
        {!loading && sessions.length > 1 && (
          <div className="card relative inline-grid grid-cols-2 rounded-full p-1" role="group" aria-label="Order">
            <i aria-hidden className={`absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-full bg-ink transition-transform duration-[450ms] ease-[var(--ease)] ${order === 'top' ? 'translate-x-full' : ''}`} />
            {(['latest', 'top'] as Order[]).map((o) => (
              <button
                key={o}
                onClick={() => setOrder(o)}
                aria-pressed={order === o}
                className={`relative z-[1] min-h-10 rounded-full px-[18px] text-[0.9rem] font-semibold transition-colors duration-300 ${order === o ? 'text-[#F8E6D6]' : 'text-muted'}`}
              >
                {o === 'latest' ? 'Latest' : 'Top scores'}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-3 px-1.5 py-8 text-muted">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink border-t-transparent" />
          Loading sessions…
        </div>
      ) : error ? (
        <p className="card p-5 text-berry">{error}</p>
      ) : sessions.length === 0 ? (
        <EmptySessions />
      ) : (
        <>
          <ScoreOverTime sessions={sessions} />

          {order === 'latest' ? (
            months.map(({ month, list }) => (
              <section key={month} aria-label={month}>
                <h2 className="mx-2 mb-2.5 mt-[26px] font-display text-[1.3rem] font-medium">{month}</h2>
                <ul className="card rounded-[2.25rem] p-2.5">
                  {list.map((x) => <SessionRow key={x.id} session={x} onRename={actions.rename} onDelete={actions.remove} />)}
                </ul>
              </section>
            ))
          ) : (
            <section aria-label="Highest score first">
              <h2 className="mx-2 mb-2.5 mt-[26px] font-display text-[1.3rem] font-medium">Highest score first</h2>
              <ul className="card rounded-[2.25rem] p-2.5">
                {top.map((x, i) => <SessionRow key={x.id} session={x} rank={i + 1} onRename={actions.rename} onDelete={actions.remove} />)}
              </ul>
            </section>
          )}

          <div className="mt-5 flex justify-end px-1">
            <button onClick={() => setConfirmAll(true)} className="btn btn-quiet btn-sm">
              <Icon name="trash" size={16} /> Delete all
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** The score over time: best, average and change since the first scored session, over a line of every session's score. */
function ScoreOverTime({ sessions }: { sessions: SessionSummary[] }) {
  const scored = sessions.filter((s) => typeof s.overall_score === 'number').reverse()   // oldest first
  if (scored.length === 0) return null
  const scores = scored.map((s) => s.overall_score as number)
  const best = Math.max(...scores)
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
  const change = scores.at(-1)! - scores[0]
  const kpis: Array<[string, string]> = [[String(best), 'best'], [String(avg), 'average']]
  // Only an improvement is shown (the user, 2026-11-25): a drop since the first session is left out.
  if (scored.length > 1 && change > 0) kpis.push([`+${change}`, 'since your first'])

  return (
    <section className="card overflow-hidden rounded-[2.25rem] p-0" aria-label="Your scores over time">
      <div className="band flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2.5 px-6 pb-[18px] pt-5">
        <h2 className="font-display text-[1.3rem] font-medium">Your scores over time</h2>
        <dl className="flex flex-wrap gap-x-6 gap-y-1.5">
          {kpis.map(([v, label]) => (
            <div key={label} className="flex items-baseline gap-[7px]">
              <dd className="font-display text-[1.35rem] leading-none sm:text-[1.6rem]">{v}</dd>
              <dt className="text-[0.84rem]">{label}</dt>
            </div>
          ))}
        </dl>
      </div>
      <div className="px-6 py-3.5">
        {scored.length > 1
          ? <TrendLine sessions={scored} />
          : <p className="py-6 text-center text-muted">Your scores will draw a line here after your second session.</p>}
      </div>
    </section>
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

  const H = 150, L = 30, R = 14, T = 16, B = 26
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
    <svg ref={ref} className="block h-[150px] w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Score of each session, oldest to newest">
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
    <div className="card flex flex-col items-center gap-4 rounded-[2.25rem] px-6 py-12 text-center">
      <Mascot width={120} look={1} mood="sleepy" />
      <div>
        <p className="font-display text-2xl">Nothing here yet</p>
        <p className="mt-1 text-muted">Coached clips and saved Live sessions will appear here.</p>
      </div>
      <Link href="/analyze" className="btn btn-dark">
        <Icon name="upload" size={18} /> Upload a video
      </Link>
    </div>
  )
}
