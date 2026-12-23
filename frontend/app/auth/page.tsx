'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { enabledProviders } from '@/lib/authProviders'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'
import LiveDemo from '@/components/front/LiveDemo'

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
  const [demo, setDemo] = useState(false)
  const [byEmail, setByEmail] = useState(false)
  const router = useRouter()
  // The sign-in callback sends failures back as ?error=, and deleting an account lands here with
  // ?deleted=1 (?under13=1 from /welcome). Read on arrival rather than with useSearchParams, which would keep the whole page
  // out of the production build's static HTML. In development, ?apple shows the Apple button
  // without a Supabase project, to check how it looks.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mode') === 'signup') setMode('signup')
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

  const switchTo = (m: Mode) => { setMode(m); setError(null); setInfo(null) }
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => switchTo(m)}
      className={`min-h-10 rounded-full text-[0.9rem] font-semibold transition-colors duration-300 ${mode === m ? 'bg-ink text-[#F8E6D6]' : 'text-ink'}`}
    >
      {label}
    </button>
  )

  return (
    // On the water (the /preview sign-in the user picked): Pip and the name, then the user's clip and, beside
    // it on a computer (under it on a phone), "Ready to dance?" and the sign-in card, the page's pink band.
    // Apple and Google come first; email is one tap away.
    <div className="sea-in mx-auto w-full max-w-[1180px] px-4 pb-6 pt-[max(0.75rem,var(--safe-top))] sm:px-6">
      <header className="flex h-[64px] items-center sm:h-[84px]">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5" aria-label="NoLeftFeet home">
          <Mascot width={34} className="h-auto w-[30px] sm:w-[34px]" />
          <span className="font-display text-[1.15rem] sm:text-[1.3rem]">NoLeftFeet</span>
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-5 min-[881px]:mt-6 min-[881px]:grid-cols-[minmax(0,1fr)_440px] min-[881px]:items-center min-[881px]:gap-14">
        {/* The user's clip, under the light. */}
        <div className="relative h-[254px] overflow-hidden rounded-2xl bg-[#14233A] shadow-[0_30px_60px_-28px_rgb(0_0_0/0.65)] min-[881px]:h-[560px] min-[881px]:rounded-[28px]">
          <video
            src="/media/me/hero.mp4"
            poster="/media/me/hero.jpg"
            muted
            loop
            playsInline
            autoPlay
            preload="auto"
            className="h-full w-full object-cover"
            style={{ objectPosition: '60% 45%' }}
            aria-label="Switch arabesques, pirouettes, russians, second turns and a calypso, in quick cuts"
          />
          {/* The user, 2026-11-27: a button to see a live demo, on the video we've been using. */}
          <button
            type="button"
            onClick={() => setDemo(true)}
            className="frost absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full py-1 pl-1 pr-3.5 text-[0.86rem] font-semibold transition-transform duration-300 hover:-translate-y-px min-[881px]:bottom-5 min-[881px]:left-5 min-[881px]:translate-x-0 min-[881px]:py-1.5 min-[881px]:pl-1.5 min-[881px]:pr-4 min-[881px]:text-[0.95rem]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[#F8E6D6] min-[881px]:h-8 min-[881px]:w-8" aria-hidden>
              <Icon name="play" size={13} />
            </span>
            See a live demo
          </button>
        </div>

        <section aria-label="Sign in">
          {/* data-nosnippet: never the text of a search result (the user, 2026-11-25) */}
          <h1 data-nosnippet className="sea-head text-[2.75rem] leading-[1.08] min-[881px]:text-[4rem] min-[881px]:leading-[1.04]">Ready to dance?</h1>
          <p className="mt-2 text-[0.95rem] leading-snug text-muted min-[881px]:mt-3 min-[881px]:text-[1.05rem]">
            Coaching for your leaps, turns, and balances, from a video or live.
          </p>

          <div className="band mt-5 rounded-2xl p-4 min-[881px]:mt-7 min-[881px]:rounded-[24px] min-[881px]:p-5">
            <div role="tablist" aria-label="Log in or create an account" className="grid grid-cols-2 rounded-full bg-[#FBF3EA]/60 p-1">
              {tab('signin', 'Log in')}
              {tab('signup', 'Create account')}
            </div>

            {info && <p className="mt-3 rounded-xl bg-[#FBF3EA] px-4 py-3 text-sm text-olive-deep">{info}</p>}
            {error && <p className="mt-3 rounded-xl bg-[#FBF3EA] px-4 py-3 text-sm font-medium text-berry">{error}</p>}

            {byEmail ? (
              <form onSubmit={handleEmailAuth} className="mt-3 grid gap-2.5">
                <label className="grid gap-1 text-[0.88rem] font-semibold">
                  Email
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field"
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </label>
                <label className="grid gap-1 text-[0.88rem] font-semibold">
                  Password
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="field"
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  />
                </label>
                <button type="submit" disabled={loading} className="btn btn-dark w-full">
                  {loading ? '…' : mode === 'signin' ? "Let's go" : 'Sign up'}
                </button>
                <button type="button" onClick={() => setByEmail(false)} className="text-[0.9rem] font-semibold underline underline-offset-4">Use Apple or Google</button>
              </form>
            ) : (
              <div className="mt-3 grid gap-2">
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
                <button onClick={() => signInWith('google')} className="btn w-full bg-[#FBF3EA] text-[#1f1f1f] hover:bg-white">
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#4285F4" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#34A853" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#EA4335" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                    <path fill="none" d="M0 0h48v48H0z"/>
                  </svg>
                  Continue with Google
                </button>
                <button type="button" onClick={() => setByEmail(true)} className="mt-1 text-[0.9rem] font-semibold underline underline-offset-4">Use email instead</button>
              </div>
            )}

            <p className="mt-3 text-center text-[0.84rem] font-medium">
              <Link href="/privacy" className="underline-offset-2 hover:underline">Privacy policy</Link>
            </p>
          </div>
        </section>
      </div>

      {demo && <LiveDemo onClose={() => setDemo(false)} cta={{ label: 'Create an account to try it', onClick: () => { setDemo(false); switchTo('signup') } }} />}
    </div>
  )
}
