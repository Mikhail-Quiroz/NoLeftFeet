'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { LOCAL_MODE, LOCAL_TOKEN } from '@/lib/local-mode'
import { deleteAccount, forgetSessions, wakeBackend } from '@/lib/sessions'
import { ConfirmModal } from '@/components/sessions/SessionCards'
import Icon, { type IconName } from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'
import Sheet, { SheetItem } from '@/components/ui/Sheet'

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
  const handleSignOut = async () => {
    if (!LOCAL_MODE) {
      const supabase = createClient()
      forgetSessions()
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

  // Wake the backend (it sleeps when idle) for anyone signed in or signing in, before they open Sessions.
  useEffect(() => {
    if (email || pathname.startsWith('/auth')) wakeBackend()
  }, [email, pathname])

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
      {menuOpen && email && (
        <Sheet title={email} quietTitle onClose={() => setMenuOpen(false)}>
          <div className="mt-3 space-y-1">
            <SheetItem icon="info" label="Privacy policy" href="/privacy" onClick={() => setMenuOpen(false)} />
            <SheetItem icon="logout" label="Sign out" onClick={handleSignOut} />
            <SheetItem icon="trash" label="Delete account" danger onClick={() => { setMenuOpen(false); setConfirmDelete(true) }} />
          </div>
        </Sheet>
      )}
      {/* On the water: Pip and the name, the tabs on a dark backing (computer), the account. */}
      <header className="app-top relative z-40 pt-[max(0.75rem,var(--safe-top))]">
        <nav className="mx-auto flex h-[64px] max-w-[1180px] items-center justify-between gap-3 px-4 sm:h-[84px] sm:px-6" aria-label="Main">
          <Link href={email ? '/analyze' : '/'} className="group flex items-center gap-2 sm:gap-2.5" aria-label="NoLeftFeet home">
            <Mascot width={34} className="h-auto w-[30px] transition-transform group-hover:-translate-y-0.5 sm:w-[34px]" />
            <span className="font-display text-[1.15rem] sm:text-[1.3rem]">NoLeftFeet</span>
          </Link>

          {email && (
            <div className="hidden gap-1 rounded-full bg-[rgb(4_12_24/0.38)] p-1 ring-1 ring-inset ring-[rgb(255_255_255/0.1)] sm:flex">
              {LINKS.map((l) => {
                const active = l.match(pathname)
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-full px-5 py-2 text-[0.95rem] font-semibold transition-colors duration-300 ${
                      active ? 'bg-[#F3EFE4] text-ink' : 'text-[#F3EFE4] hover:bg-[rgb(255_255_255/0.08)]'
                    }`}
                  >
                    {l.label}
                  </Link>
                )
              })}
            </div>
          )}

          {email ? (
            <button
              onClick={() => setMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3EFE4] text-[0.95rem] font-semibold text-ink transition hover:bg-white"
              aria-label="Account"
              aria-haspopup="dialog"
            >
              {initial}
            </button>
          ) : (
            <Link href="/auth" className="btn btn-sea btn-sm">Log in</Link>
          )}
        </nav>
      </header>

      {/* Phone: the tabs along the bottom, on a dark bar over the seabed. */}
      {email && (
        <nav
          className="app-bar fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-[rgb(248_230_214/0.12)] bg-[rgb(15_26_43/0.92)] px-[18px] pb-[max(0.5rem,var(--safe-bottom))] pt-2 backdrop-blur-[14px] sm:hidden"
          aria-label="Tabs"
        >
          {LINKS.map((l) => {
            const active = l.match(pathname)
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? 'page' : undefined}
                className="flex min-h-[52px] flex-col items-center justify-center gap-1"
                style={{ color: active ? '#F8E6D6' : 'rgb(248 230 214 / 0.72)' }}
              >
                <Icon name={l.icon} size={23} strokeWidth={active ? 2.4 : 1.9} />
                <span className={`text-[0.72rem] ${active ? 'font-bold' : 'font-medium'}`}>{l.label}</span>
              </Link>
            )
          })}
        </nav>
      )}
    </>
  )
}
