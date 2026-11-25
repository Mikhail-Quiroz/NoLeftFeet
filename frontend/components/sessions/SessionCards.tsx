'use client'
// Session rows with rename / delete, and the dialogs they open (the Sessions page; the dialogs are also
// used by the account menu).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { deleteSession, displayTitle, formatDate, renameSession, type SessionSummary } from '@/lib/sessions'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'

/**
 * One session as a row: a thumbnail, its name (with a Live tag for live sessions), the date and number of
 * moves, and the score. The whole row opens the session; the menu button renames or deletes it.
 */
export function SessionRow({
  session,
  rank,
  onRename,
  onDelete,
}: {
  session: SessionSummary
  /** Its place in the Top scores order, shown before the name. */
  rank?: number
  onRename?: (s: SessionSummary) => void
  onDelete?: (s: SessionSummary) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [thumbOk, setThumbOk] = useState(true)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  const moves = Object.values(session.move_counts ?? {}).reduce((a, b) => a + b, 0)
  const title = displayTitle(session.title)
  const live = /^live session/i.test(title)

  return (
    <li className="group/row relative grid grid-cols-[84px_minmax(0,1fr)_2.6em_2.25rem] items-center gap-3 rounded-[18px] p-2.5 transition-colors hover:bg-ink/[0.05] sm:grid-cols-[112px_minmax(0,1fr)_3.2em_2.25rem] sm:gap-4 [&+&]:before:absolute [&+&]:before:inset-x-3 [&+&]:before:top-0 [&+&]:before:h-px [&+&]:before:bg-line [&+&]:hover:before:opacity-0">
      {/* The whole row opens the session (the menu sits above this link). */}
      <Link href={`/session/${session.id}`} className="absolute inset-0 z-[1] rounded-[18px] focus-visible:outline-3 focus-visible:outline-rose" aria-label={`${title}, ${formatDate(session.created_at)}`} />
      <div className="aspect-[16/10] overflow-hidden rounded-xl bg-[#6C7F8E]">
        {session.thumb_url && thumbOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={session.thumb_url} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setThumbOk(false)} />
        ) : (
          <div className="flex h-full items-end justify-center">
            <Mascot color="sand" width={64} mood="sleepy" className="h-auto w-12" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2">
          {rank !== undefined && <span className="shrink-0 font-display text-base font-medium text-rose-deep">#{rank}</span>}
          <span className="truncate font-display text-[1.15rem] font-medium leading-tight">{title.replace(/^live session/i, 'Live session')}</span>
          {live && <span className="band hidden shrink-0 rounded-full px-2 py-0.5 text-[0.72rem] font-semibold sm:inline">Live</span>}
        </p>
        {/* On a phone the Live tag moves down here, so the name keeps its room. */}
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[0.88rem] text-muted">
          {live && <span className="band shrink-0 rounded-full px-1.5 py-px text-[0.68rem] font-semibold text-ink sm:hidden">Live</span>}
          <span className="truncate">
            {formatDate(session.created_at)}
            {moves > 0 && ` · ${moves} move${moves === 1 ? '' : 's'}`}
          </span>
        </p>
      </div>
      <span className="text-right font-display text-[1.6rem] leading-none tabular-nums sm:text-[1.75rem]" aria-label={session.overall_score === null ? 'Not scored' : `Score ${session.overall_score}`}>
        {session.overall_score ?? '–'}
      </span>
      {(onRename || onDelete) ? (
        <div ref={menuRef} className="relative z-[2]">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="icon-btn h-9 w-9 bg-transparent text-muted hover:bg-ink/[0.07]"
            aria-label={`Options for ${title}`}
            aria-expanded={menuOpen}
          >
            <Icon name="more" size={18} />
          </button>
          {menuOpen && (
            <div className="card absolute right-0 z-20 mt-1 w-40 rounded-[1.1rem] p-1.5">
              {onRename && (
                <button
                  onClick={() => { setMenuOpen(false); onRename(session) }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium hover:bg-ink/[0.07]"
                >
                  <Icon name="pencil" size={16} /> Rename
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => { setMenuOpen(false); onDelete(session) }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-berry hover:bg-blush"
                >
                  <Icon name="trash" size={16} /> Delete
                </button>
              )}
            </div>
          )}
        </div>
      ) : <span />}
    </li>
  )
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="card w-full max-w-sm space-y-4 p-6"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function RenameModal({ initial, onSave, onCancel }: {
  initial: string
  onSave: (title: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <Modal title="Rename session" onClose={onCancel}>
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) onSave(value.trim()) }}
        className="field"
        aria-label="Session name"
      />
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="btn btn-quiet">Cancel</button>
        <button onClick={() => onSave(value.trim())} disabled={!value.trim()} className="btn btn-sun">Save</button>
      </div>
    </Modal>
  )
}

export function ConfirmModal({ title, body, confirm, onConfirm, onCancel, busy }: {
  title: string
  body: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-muted">{body}</p>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} disabled={busy} className="btn btn-quiet">Cancel</button>
        <button onClick={onConfirm} disabled={busy} className="btn bg-berry text-white hover:brightness-110">
          {busy ? 'Deleting…' : confirm}
        </button>
      </div>
    </Modal>
  )
}

/** Rename and delete for a list of sessions, with their dialogs. */
export function useSessionActions(
  token: string | null,
  setSessions: (fn: (s: SessionSummary[]) => SessionSummary[]) => void,
) {
  const [renaming, setRenaming] = useState<SessionSummary | null>(null)
  const [deleting, setDeleting] = useState<SessionSummary | null>(null)
  const [busy, setBusy] = useState(false)

  const dialogs = (
    <>
      {renaming && (
        <RenameModal
          initial={displayTitle(renaming.title)}
          onCancel={() => setRenaming(null)}
          onSave={async (title) => {
            const target = renaming
            setRenaming(null)
            if (token && (await renameSession(token, target.id, title))) {
              setSessions((all) => all.map((s) => (s.id === target.id ? { ...s, title } : s)))
            }
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          title="Delete session?"
          body="This permanently deletes the session including the analyzed video + coaching. Deletion cannot be undone."
          confirm="Delete"
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            if (!token) return
            setBusy(true)
            const target = deleting
            if (await deleteSession(token, target.id)) {
              setSessions((all) => all.filter((s) => s.id !== target.id))
            }
            setBusy(false)
            setDeleting(null)
          }}
        />
      )}
    </>
  )
  return { dialogs, rename: setRenaming, remove: setDeleting }
}
