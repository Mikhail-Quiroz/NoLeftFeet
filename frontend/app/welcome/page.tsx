'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { LOCAL_MODE } from '@/lib/local-mode'
import { deleteAccount } from '@/lib/sessions'
import { MIN_AGE, ageOn } from '@/lib/age'
import Mascot from '@/components/ui/Mascot'
import ScreenColor from '@/components/ui/ScreenColor'

// The first sign-in's one-time step (lib/age.ts), whatever the sign-in method: a date of birth, asked
// without saying what age is needed, and the filming permission. Under 13 the account is deleted on
// the spot - a younger dancer is filmed through a parent's or teacher's account. Otherwise only the
// outcome is kept in the user's Supabase metadata, never the date; the middleware (lib/gate.ts) keeps
// the app's pages closed until then. Local mode has no account to change, so it only moves on.
export default function WelcomePage() {
  const router = useRouter()
  const [dob, setDob] = useState('')
  const [film, setFilm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const age = ageOn(dob)
    if (age === null) {
      setError('Check your date of birth.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (age < MIN_AGE) {
        if (!LOCAL_MODE) {
          const supabase = createClient()
          const token = (await supabase.auth.getSession()).data.session?.access_token
          if (!token || !(await deleteAccount(token))) throw new Error('not deleted')
          await supabase.auth.signOut({ scope: 'local' })
        }
        router.push('/auth?under13=1')
        router.refresh()
        return
      }
      if (!LOCAL_MODE) {
        const { error } = await createClient().auth.updateUser({
          data: { age_ok: true, film_ok: film, agreed_at: new Date().toISOString() },
        })
        if (error) throw error
      }
      router.push('/analyze')
      router.refresh()
    } catch {
      setError('Something went wrong. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <div data-screen="home" className="mx-auto flex min-h-[calc(100vh-80px)] w-full max-w-md flex-col justify-center px-4 py-10">
      <ScreenColor color="#E76E84" />
      <Mascot color="sun" width={120} look={1} className="relative z-0 mx-auto -mb-5 animate-bob" />
      <form onSubmit={submit} className="card relative z-10 w-full space-y-5 p-6 sm:p-8">
        <div>
          <h1 className="font-display text-3xl font-extrabold">One quick thing</h1>
          <p className="mt-1 text-muted">Before your first session.</p>
        </div>

        {error && <p className="rounded-3xl bg-blush px-4 py-3 text-sm text-berry">{error}</p>}

        <div className="space-y-1.5">
          <label htmlFor="dob" className="px-1 text-sm font-semibold">Your date of birth</label>
          <input
            id="dob"
            type="date"
            required
            min="1900-01-01"
            max={today}
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="field"
          />
          <p className="px-1 text-xs text-muted">Only used to check your age. It is not saved.</p>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-3xl bg-teal-soft p-4">
          <input
            type="checkbox"
            required
            checked={film}
            onChange={(e) => setFilm(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
          />
          <span>
            <span className="block font-bold">I am the dancer, or I have permission to film them</span>
            <span className="block text-sm text-muted">Dancers under 18 need permission from a parent or guardian.</span>
          </span>
        </label>

        <button type="submit" disabled={busy} className="btn btn-dark w-full py-4 text-base">
          {busy ? '…' : 'Continue'}
        </button>
        <p className="text-center text-xs text-muted">
          <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">Privacy policy</Link>
        </p>
      </form>
    </div>
  )
}
