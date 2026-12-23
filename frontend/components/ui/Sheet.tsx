'use client'
// A sheet that rises from the bottom on a phone and a dialog in the middle on a computer (the /preview
// design): the cream card for tips, the moves I coach, the account, a session's menu and a move's note.
// Escape, the close button and the shade around it close it; focus moves into it and back after.
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import Icon, { type IconName } from './Icon'

export default function Sheet({ title, onClose, children, quietTitle = false }: {
  title: string
  onClose: () => void
  children: React.ReactNode
  /** A small muted title (the account's email) in place of the headline. */
  quietTitle?: boolean
}) {
  const close = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', esc)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', esc)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])
  return createPortal(
    <div className="sheet-layer">
      <button className="sheet-backdrop" onClick={onClose} aria-label="Close" tabIndex={-1} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <i className="sheet-grab" aria-hidden />
        <div className="flex items-center justify-between gap-3">
          <h2 className={quietTitle ? 'min-w-0 truncate text-[0.92rem] font-medium text-muted' : 'font-display text-[1.45rem] leading-tight'}>{title}</h2>
          <button ref={close} onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1E2D3] hover:bg-[#EAD7C5]" aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** One row of a sheet's menu: an icon and a label, a link or a button. */
export function SheetItem({ icon, label, danger, onClick, href }: { icon: IconName; label: string; danger?: boolean; onClick?: () => void; href?: string }) {
  const cls = `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[0.95rem] font-medium transition-colors hover:bg-ink/[0.06] ${danger ? 'text-berry hover:bg-blush' : ''}`
  if (href) return <Link href={href} onClick={onClick} className={cls}><Icon name={icon} size={20} />{label}</Link>
  return <button onClick={onClick} className={cls}><Icon name={icon} size={20} />{label}</button>
}
