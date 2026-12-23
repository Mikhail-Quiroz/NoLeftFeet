'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { deleteSession, displayTitle, formatDate, getSession, renameSession, useAuthToken, type SessionDetail } from '@/lib/sessions'
import { formatTime, normalizeReport, type SessionReport } from '@/lib/upload/report'
import { trackFromGzip, type PoseTrack } from '@/lib/upload/poseTrack'
import Results from '@/components/results/Results'
import { ConfirmModal, RenameModal } from '@/components/sessions/SessionCards'
import Sheet, { SheetItem } from '@/components/ui/Sheet'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'

export default function SessionPage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params?.id as string
  const { token, ready } = useAuthToken()

  const [session, setSession] = useState<SessionDetail | null>(null)
  const [report, setReport] = useState<SessionReport | null>(null)
  const [track, setTrack] = useState<PoseTrack | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!ready) return
    if (!token || !sessionId) {
      setError('Sign in to see this session.')
      setLoading(false)
      return
    }
    let live = true
    getSession(token, sessionId)
      .then(async (s) => {
        if (!live) return
        if (!s) {
          setError('Session not found')
          return
        }
        setSession(s)
        setReport(normalizeReport(s.report))
        // The skeleton is a nicety: a session without its pose track still plays.
        if (s.pose_url) {
          try {
            const res = await fetch(s.pose_url)
            if (res.ok && live) setTrack(await trackFromGzip(await res.blob()))
          } catch { /* no skeleton */ }
        }
      })
      .catch(() => live && setError('Could not load this session. Please try again.'))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [ready, token, sessionId])

  async function handleRename(title: string) {
    setEditing(false)
    if (!token || !session || !title) return
    if (await renameSession(token, session.id, title)) setSession((s) => (s ? { ...s, title } : s))
  }

  async function handleDelete() {
    if (!token || !session || deleting) return
    setDeleting(true)
    if (await deleteSession(token, session.id)) router.push('/diary')
    else {
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-4 py-16 sm:px-6">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#F3EFE4] border-t-transparent" />
        Loading session…
      </div>
    )
  }

  if (error || !session) {
    return (
      <div className="mx-auto max-w-xl space-y-6 px-4 py-16 sm:px-6">
        <div className="card flex flex-col items-center gap-4 p-8 text-center">
          <Mascot color="blush" width={110} look={1} mood="oops" />
          <p className="font-display text-2xl">{error ?? 'Something went wrong'}</p>
          <button onClick={() => router.push('/diary')} className="btn btn-dark">
            <Icon name="arrowLeft" size={18} /> Back to sessions
          </button>
        </div>
      </div>
    )
  }

  const title = displayTitle(session.title)
  const length = report ? formatTime(report.source === 'live' && report.session_s ? report.session_s : report.duration_s) : null
  return (
    <div className="sea-in mx-auto w-full max-w-[1180px] px-4 pt-2 sm:px-6">
      {confirmDelete && (
        <ConfirmModal
          title="Delete session?"
          body="This permanently deletes the session including the analyzed video + coaching. Deletion cannot be undone."
          confirm="Delete"
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {editing && <RenameModal initial={title} onCancel={() => setEditing(false)} onSave={handleRename} />}
      {menu && (
        <Sheet title={title} onClose={() => setMenu(false)}>
          <div className="mt-3 space-y-1">
            <SheetItem icon="pencil" label="Rename" onClick={() => { setMenu(false); setEditing(true) }} />
            <SheetItem icon="trash" label="Delete session" danger onClick={() => { setMenu(false); setConfirmDelete(true) }} />
          </div>
        </Sheet>
      )}

      {report ? (
        <Results
          report={report}
          videoSrc={session.video_url}
          track={track}
          head={
            <>
              <Link href="/diary" className="inline-flex items-center gap-1.5 text-[0.92rem] font-semibold hover:underline"><Icon name="arrowLeft" size={16} />Sessions</Link>
              <h1 className="mt-1 truncate font-display text-[2.2rem] leading-tight sm:text-[2.4rem]">{title}</h1>
            </>
          }
          side={
            <div className="flex min-w-0 items-center gap-1">
              <p className="truncate text-[0.95rem] font-medium">{formatDate(session.created_at, true)}{length && ` · ${length}`}</p>
              <button onClick={() => setMenu(true)} aria-label="Rename or delete" aria-haspopup="dialog" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[rgb(255_255_255/0.1)]">
                <Icon name="more" size={20} />
              </button>
            </div>
          }
        />
      ) : (
        <p className="card p-5 text-muted">This session has no report.</p>
      )}
    </div>
  )
}
