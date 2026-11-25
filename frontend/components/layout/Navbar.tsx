'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { LOCAL_MODE, LOCAL_TOKEN } from '@/lib/local-mode'
import { deleteAccount } from '@/lib/sessions'
import { ConfirmModal } from '@/components/sessions/SessionCards'
import Icon, { type IconName } from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'

interface NavbarProps {
  email?: string | null
}

const LINKS: Array<{ href: string; label: string; icon: IconName; match: (p: string) => boolean }> = [
  { href: '/analyze', label: 'Upload', icon: 'upload', match: (p) => p.startsWith('/analyze') },
  { href: '/live', label: 'Live', icon: 'camera', match: (p) => p.startsWith('/live') },
  { href: '/diary', label: 'Sessions', icon: 'grid', match: (p) => p.startsWith('/diary') || p.startsWith('/session/') },
]

/** Pages with their own header: the front page and sign-in. */
const OWN_HEADER = (p: string) => p === '/' || p.startsWith('/auth')

export default function Navbar({ email }: NavbarProps) {
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [menuOpen])

  const handleSignOut = async () => {
    if (!LOCAL_MODE) {
      const supabase = createClient()
      await supabase.auth.signOut()
    }
    router.push('/auth')
    router.refresh()
  }

  // The App Store requires that an account made in the app can be deleted in it. The backend deletes
  // every session and file, then the account; this device is then signed out.
  const handleDeleteAccount = async () => {
    setDeleting(true)
    setDeleteFailed(false)
    try {
      const token = LOCAL_MODE ? LOCAL_TOKEN : (await createClient().auth.getSession()).data.session?.access_token
      if (!token || !(await deleteAccount(token))) throw new Error('not deleted')
      // The account is gone on the server, so only this device's sign-in is left to clear.
      if (!LOCAL_MODE) await createClient().auth.signOut({ scope: 'local' })
      setConfirmDelete(false)
      router.push('/auth?deleted=1')
      router.refresh()
    } catch {
      setDeleteFailed(true)
    }
    setDeleting(false)
  }

  const initial = (email ?? '?').trim().charAt(0).toUpperCase()

  if (OWN_HEADER(pathname)) return null

  return (
    <>
      {confirmDelete && (
        <ConfirmModal
          title="Delete your account?"
          body={deleteFailed
            ? 'Your account could not be deleted. Check your connection and try again.'
            : 'This permanently deletes your account including all sessions, analyzed videos + coaching. Deletion cannot be undone.'}
          confirm="Delete account"
          busy={deleting}
          onConfirm={handleDeleteAccount}
          onCancel={() => {
            if (deleting) return
            setConfirmDelete(false)
            setDeleteFailed(false)
          }}
        />
      )}
      {/* A cream pill along the top: Pip and the name, the tabs (computer), the account. */}
      <header className="app-top sticky top-0 z-40 px-3 pb-2.5 pt-[max(0.875rem,var(--safe-top))] sm:px-6">
        <nav className="card mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full py-1.5 pl-4 pr-1.5">
          <Link href={email ? '/analyze' : '/'} className="group flex items-center gap-2" aria-label="NoLeftFeet home">
            <Mascot width={34} className="transition-transform group-hover:-translate-y-0.5" />
            <span className="font-display text-[1.15rem] font-medium">NoLeftFeet</span>
          </Link>

          {email && (
            <div className="hidden items-center gap-1 rounded-full bg-ink/[0.07] p-1 sm:flex">
              {LINKS.map((l) => {
                const active = l.match(pathname)
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[38px] items-center gap-2 rounded-full px-4 text-[0.92rem] font-medium transition-[background-color,color,box-shadow] duration-300 ${
                      active ? 'bg-[#FBF3EA] text-ink shadow-[0_1px_2px_rgb(28_47_77/0.1),0_4px_12px_-4px_rgb(28_47_77/0.25)]' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon name={l.icon} size={18} />
                    {l.label}
                  </Link>
                )
              })}
            </div>
          )}

          {email ? (
            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="band flex h-10 w-10 items-center justify-center rounded-full text-[0.95rem] font-semibold text-ink transition hover:brightness-95"
                aria-label="Account"
                aria-expanded={menuOpen}
              >
                {initial}
              </button>
              {menuOpen && (
                <div className="card absolute right-0 z-50 mt-2 w-60 rounded-[1.25rem] p-2">
                  <p className="truncate px-3 py-2 text-xs text-muted">{email}</p>
                  <Link
                    href="/privacy"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors hover:bg-ink/[0.07]"
                  >
                    <Icon name="info" size={18} />
                    Privacy policy
                  </Link>
                  <button
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors hover:bg-ink/[0.07]"
                  >
                    <Icon name="logout" size={18} />
                    Sign out
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      setConfirmDelete(true)
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-berry transition-colors hover:bg-blush"
                  >
                    <Icon name="trash" size={18} />
                    Delete account
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/auth" className="btn btn-dark btn-sm">Log in</Link>
          )}
        </nav>
      </header>

      {/* Phone: the tabs move to a floating pill at the bottom; the tab you are on grows into an ink pill
          with its name. It stays mounted across pages, so the change of tab animates. */}
      {email && (
        <nav
          className="app-bar card fixed bottom-[calc(0.875rem+var(--safe-bottom))] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5 shadow-[var(--shadow-lift)] sm:hidden"
          aria-label="Main"
        >
          {LINKS.map((l) => {
            const active = l.match(pathname)
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? 'page' : undefined}
                aria-label={l.label}
                className={`flex h-12 min-w-[54px] items-center justify-center rounded-full px-4 transition-[background-color,color] duration-300 ${
                  active ? 'bg-ink text-[#F8E6D6]' : 'text-muted active:bg-ink/[0.07]'
                }`}
              >
                <Icon name={l.icon} size={20} strokeWidth={active ? 2.2 : 2} className="shrink-0" />
                <span
                  className={`overflow-hidden whitespace-nowrap text-[0.92rem] font-semibold transition-[max-width,opacity,margin] duration-500 ${
                    active ? 'ml-2 max-w-24 opacity-100' : 'ml-0 max-w-0 opacity-0'
                  }`}
                >
                  {l.label}
                </span>
              </Link>
            )
          })}
        </nav>
      )}
    </>
  )
}
