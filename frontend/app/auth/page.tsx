'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { enabledProviders } from '@/lib/authProviders'
import Mascot from '@/components/ui/Mascot'
import ScreenColor from '@/components/ui/ScreenColor'
import Sticker from '@/components/ui/Sticker'

type Mode = 'signin' | 'signup'

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Sign in with Apple shows once the Supabase project has Apple switched on (lib/authProviders.ts).
  const [apple, setApple] = useState(false)
  const router = useRouter()
  // The sign-in callback sends failures back as ?error=, and deleting an account lands here with
  // ?deleted=1 (?under13=1 from /welcome). Read on arrival rather than with useSearchParams, which would keep the whole page
  // out of the production build's static HTML. In development, ?apple shows the Apple button
  // without a Supabase project, to check how it looks.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const failed = params.get('error')
    if (failed) setError(failed)
    if (params.get('deleted')) setInfo('Your account and all of its sessions have been deleted.')
    // From /welcome: under 13, the account just made was deleted (lib/age.ts).
    if (params.get('under13')) setInfo('You must be 13 or older to have your own account, so this one was deleted. Ask a parent or teacher to make an account and film you.')
    if (process.env.NODE_ENV === 'development' && params.has('apple')) setApple(true)
    enabledProviders().then((p) => { if (p.apple) setApple(true) }, () => {})
  }, [])

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setInfo(null)
    // Made on use, not on render: the page is also built ahead of time, where there are no keys.
    const supabase = createClient()

    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        setError(error.message)
      } else {
        router.push('/analyze')
        router.refresh()
      }
    } else {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) {
        setError(error.message)
      } else {
        setInfo('Check your email to confirm your account, then sign in.')
        setMode('signin')
      }
    }

    setLoading(false)
  }

  const signInWith = async (provider: 'google' | 'apple') => {
    setError(null)
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (error) setError(error.message)
  }

  return (
    // The cover: the same rose screen as Home, so the app opens the way it looks inside.
    <div data-screen="home" className="mx-auto grid min-h-[calc(100vh-80px)] w-full max-w-5xl items-center gap-10 px-4 py-10 sm:px-6 md:grid-cols-2">
      <ScreenColor color="#E76E84" />
      {/* Greeting */}
      <div className="space-y-6">
        <h1 className="font-display text-6xl font-extrabold leading-[0.92] tracking-tight sm:text-7xl">
          Ready to <br />
          <span className="mt-2 inline-block -rotate-1 rounded-[1.25rem] bg-surface px-4 pb-0.5 pt-1 shadow-[0_8px_20px_rgba(42,34,36,0.12)]">dance?</span>
        </h1>
        <p className="max-w-sm text-lg font-medium">
          Technique-based coaching for your leaps, turns, and balances. Upload videos or analyze live.
        </p>
        <div className="relative hidden h-47 md:block" aria-hidden>
          <Sticker tone="blush" rotate={-8} className="absolute left-0 top-2">leap</Sticker>
          <Sticker tone="sun" rotate={6} className="absolute left-40 top-0">turn</Sticker>
          {/* Tablets have a narrower column: balance starts further left and Pip sits further right to keep them apart. */}
          <Sticker tone="olive" rotate={-3} className="absolute left-0 top-[5.875rem] lg:left-12">balance</Sticker>
          <Mascot color="sun" width={160} look={1} className="absolute bottom-0 right-0 animate-bob lg:right-6" />
        </div>
      </div>

      {/* Form */}
      <div className="card w-full space-y-4 p-6 sm:p-7 md:max-w-[26.5rem] md:justify-self-end">
        <div>
          <h2 className="font-display text-3xl font-extrabold">
            {mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h2>
          {mode === 'signin' && <p className="mt-1 text-muted">Sign in to pick up where you left off.</p>}
        </div>

        {info && <p className="rounded-3xl bg-olive-soft px-4 py-3 text-sm text-olive-deep">{info}</p>}
        {error && <p className="rounded-3xl bg-blush px-4 py-3 text-sm text-berry">{error}</p>}

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="px-1 text-sm font-semibold">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="px-1 text-sm font-semibold">Password</label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
              placeholder="At least 6 characters"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-dark w-full py-4 text-base">
            {loading ? '…' : mode === 'signin' ? "Let's go" : 'Sign up'}
          </button>
        </form>

        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>

        {apple && (
          // Apple's rules for this button: black with the Apple logo and one of its own titles
          // ("Continue with Apple"), in the system font, no less prominent than the other sign-ins.
          <button
            onClick={() => signInWith('apple')}
            className="btn w-full bg-black text-white hover:bg-black/85"
            style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif' }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
            </svg>
            Continue with Apple
          </button>
        )}

        <button onClick={() => signInWith('google')} className="btn btn-outline w-full">
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#4285F4" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#34A853" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#EA4335" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            <path fill="none" d="M0 0h48v48H0z"/>
          </svg>
          Continue with Google
        </button>

        <p className="text-center text-sm text-muted">
          {mode === 'signin' ? (
            <>
              No account?{' '}
              <button
                onClick={() => { setMode('signup'); setError(null); setInfo(null) }}
                className="font-bold text-ink underline underline-offset-2"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                onClick={() => { setMode('signin'); setError(null); setInfo(null) }}
                className="font-bold text-ink underline underline-offset-2"
              >
                Sign in
              </button>
            </>
          )}
        </p>
        <p className="text-center text-xs text-muted">
          <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">Privacy policy</Link>
        </p>
      </div>
    </div>
  )
}
