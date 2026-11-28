'use client'
// The front page (signed out), ported from the user's approved design (new-ui/index.html). Their own
// clips: media/me/hero.mp4 (fast cuts, the pose drawn on in pink, each move's real app score in the tag)
// and media/me/wide.mp4 (slower, shown blurred), both cut by new-ui/tools/make_reel.py.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Mascot from '@/components/ui/Mascot'
import LiveDemo from './LiveDemo'
import s from './FrontPage.module.css'

type Box = { x: number; y: number; w: number; h: number; r: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const out = (t: number) => 1 - Math.pow(1 - t, 3)
const step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const mix = (r: Box, q: Box, t: number): Box => ({ x: r.x + (q.x - r.x) * t, y: r.y + (q.y - r.y) * t, w: r.w + (q.w - r.w) * t, h: r.h + (q.h - r.h) * t, r: r.r + (q.r - r.r) * t })

export default function FrontPage() {
  const router = useRouter()
  const [demo, setDemo] = useState(false)
  const pageRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const reelRef = useRef<HTMLDivElement>(null)
  const wideRef = useRef<HTMLVideoElement>(null)
  const fastRef = useRef<HTMLVideoElement>(null)
  const tintRef = useRef<HTMLDivElement>(null)
  const taglineRef = useRef<HTMLHeadingElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const tagScoreRef = useRef<HTMLElement>(null)
  const tagMoveRef = useRef<HTMLSpanElement>(null)
  const getRef = useRef<HTMLElement>(null)

  useEffect(() => {
    // The installed app opened signed out: it has no front page, so straight to Log in.
    if (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
      router.replace('/auth')
      return
    }
    const page = pageRef.current!, bar = topRef.current!, scene = sceneRef.current!, hero = heroRef.current!
    const reel = reelRef.current!, wide = wideRef.current!, fast = fastRef.current!, tint = tintRef.current!, tagline = taglineRef.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const html = document.documentElement
    const scrollbar = html.style.scrollbarWidth
    html.style.scrollbarWidth = 'none'   // no scroll bar here; the page still scrolls with the wheel, trackpad, touch and keys

    // The opening, in scroll distance: the video grows over EXPAND, holds full screen over HOLD, then the page
    // scrolls on normally while it shrinks away upward over one screen height.
    let W = 0, H = 0, R0: Box, R1: Box, R2: Box, EXPAND = 0, HOLD = 0, RELEASE = 0
    const play = (v: HTMLVideoElement, on: boolean) => {
      if (reduced) return
      if (on && v.paused) v.play().catch(() => {})
      else if (!on && !v.paused) v.pause()
    }
    function render() {
      const y = scrollY
      const a = step(0, EXPAND, y)                       // growing: follows the scroll, soft at both ends
      const q = clamp((y - RELEASE) / H, 0, 1)           // leaving: the page scrolls on, the card shrinks
      const r = y <= RELEASE ? mix(R0, R1, a) : mix(R1, R2, out(q))
      // corners stay round while it moves; square only once it reaches the edges
      r.r = R0.r * (y <= RELEASE ? 1 - step(0.93, 1, a) : step(0, 0.05, q))
      reel.style.clipPath = `inset(${r.y}px ${W - r.x - r.w}px ${1.5 * H - r.y - r.h}px ${r.x}px round ${r.r}px)`
      tint.style.opacity = String(0.45 + 0.55 * a)
      const t = step(EXPAND * 0.45, EXPAND * 0.95, y)
      tagline.style.opacity = String(t)
      tagline.style.transform = `translate(-50%, -50%) translateY(${r.y + r.h / 2 + (1 - t) * 18}px) scale(${1 - 0.22 * out(q)})`
      hero.style.opacity = String(1 - step(0, EXPAND * 0.5, y))
      hero.style.transform = `translateY(${-60 * a}px) scale(${1 - 0.03 * a})`
      hero.style.visibility = y > EXPAND * 0.6 ? 'hidden' : 'visible'
      bar.classList.toggle(s.solid, y > RELEASE + H * 0.7)
      play(fast, y < EXPAND * 0.6)
      play(wide, y < RELEASE + H * 1.1)
    }
    function measure() {
      W = innerWidth; H = innerHeight
      const phone = W < 760
      const g = phone ? 14 : clamp(W * 0.03, 14, 40)
      const top = phone ? 74 : 92
      const peek = phone ? 70 : Math.round(clamp(H * 0.12, 76, 120))
      page.style.setProperty('--vh', H + 'px')
      page.style.setProperty('--top', top + 'px')
      page.style.setProperty('--peek', peek + 'px')
      const radius = phone ? 24 : 30
      const w = Math.min(W - 2 * g, 1240), x = (W - w) / 2
      R0 = { x, y: H - peek, w, h: H * 0.45, r: radius }                      // peeking at the bottom
      R1 = { x: 0, y: 0, w: W, h: H, r: 0 }                                    // the whole screen
      // smaller as it leaves, but reaching down near the bottom, so the note follows right under it
      R2 = { x: x + w * 0.06, y: H * 0.12, w: w * 0.88, h: H * 0.82, r: radius }
      EXPAND = Math.round(H * 0.7)
      HOLD = Math.round(H * 0.4)
      RELEASE = EXPAND + HOLD
      scene.style.height = RELEASE + H + 'px'
      render()
    }

    // The fast video's tag: which move is on screen and the score the app gave that clip.
    let shown = -1, tagTimer = 0, alive = true
    fetch('/media/me/hero.json').then((r) => r.json()).then((cuts: Array<{ start: number; end: number; move: string; score: number }>) => {
      const tick = () => {
        if (!alive) return
        const t = fast.currentTime
        const i = cuts.findIndex((c) => t >= c.start && t < c.end)
        if (i >= 0 && i !== shown) {
          shown = i
          tagRef.current?.classList.add(s.tagOut)
          tagTimer = window.setTimeout(() => {
            if (tagMoveRef.current) tagMoveRef.current.textContent = cuts[i].move
            if (tagScoreRef.current) tagScoreRef.current.textContent = String(cuts[i].score)
            tagRef.current?.classList.remove(s.tagOut)
          }, 100)
        }
        if ('requestVideoFrameCallback' in fast) fast.requestVideoFrameCallback(tick)
        else requestAnimationFrame(tick)
      }
      tick()
    }).catch(() => { if (tagRef.current) tagRef.current.hidden = true })

    // Scrolling is the browser's own, like any normal page: nothing is slowed down, held back or carried on.
    // The one exception comes only after you stop: if you stop while the full-screen slide ("A tool dedicated
    // to...") mostly fills the screen, the page eases onto it. Any wheel, touch, key or click during that ease
    // stops it on the spot, and the page is yours again.
    let pulling = 0, idle = 0, touching = false, queued = false
    const stopPull = () => { if (pulling) { cancelAnimationFrame(pulling); pulling = 0 } }
    function pullTo(y: number) {
      const from = scrollY, d = y - from
      if (Math.abs(d) < 2) return
      const dur = clamp(280 + Math.abs(d) * 0.8, 340, 640), t0 = performance.now()
      const frame = (now: number) => {
        const t = Math.min(1, (now - t0) / dur)
        scrollTo(0, from + d * out(t))
        pulling = t < 1 ? requestAnimationFrame(frame) : 0
      }
      pulling = requestAnimationFrame(frame)
    }
    function settle() {
      if (reduced || touching || pulling) return
      const y = scrollY
      if (y > EXPAND * 0.5 && y < EXPAND) pullTo(EXPAND)                        // most of the way in: ease the rest
      else if (y > RELEASE && y < RELEASE + H * 0.22) pullTo(RELEASE)           // only just leaving: ease back onto it
    }
    const settleSoon = () => { clearTimeout(idle); idle = window.setTimeout(settle, 180) }
    const userMoved = () => { stopPull(); clearTimeout(idle) }
    const onTouchStart = () => { touching = true; userMoved() }
    const onTouchEnd = () => { touching = false; settleSoon() }
    const onScroll = () => {
      if (!pulling) settleSoon()          // wait for the scrolling to stop (the ease's own steps don't count)
      if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render() }) }
    }
    addEventListener('wheel', userMoved, { passive: true })
    addEventListener('keydown', userMoved)
    addEventListener('mousedown', userMoved)
    addEventListener('touchstart', onTouchStart, { passive: true })
    addEventListener('touchend', onTouchEnd, { passive: true })
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', measure)

    // rise in as they come into view
    const seen = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add(s.in); seen.unobserve(e.target) }
    }), { threshold: 0.2 })
    page.querySelectorAll('.' + s.rv).forEach((el) => seen.observe(el))

    measure()
    return () => {
      alive = false
      stopPull(); clearTimeout(idle); clearTimeout(tagTimer)
      removeEventListener('wheel', userMoved)
      removeEventListener('keydown', userMoved)
      removeEventListener('mousedown', userMoved)
      removeEventListener('touchstart', onTouchStart)
      removeEventListener('touchend', onTouchEnd)
      removeEventListener('scroll', onScroll)
      removeEventListener('resize', measure)
      seen.disconnect()
      html.style.scrollbarWidth = scrollbar
    }
  }, [router])

  const toNote = (e: React.MouseEvent) => {
    e.preventDefault()
    const el = getRef.current
    if (!el) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - 70, behavior: reduced ? 'auto' : 'smooth' })
  }

  return (
    <div ref={pageRef} className={s.page}>
      <header ref={topRef} className={s.top}>
        <Link className={s.brand} href="/" aria-label="NoLeftFeet, top of page"><Mascot width={38} />NoLeftFeet</Link>
        <Link className={`${s.btn} ${s.btnInk}`} href="/auth">Log in</Link>
      </header>

      <main>
        <div ref={sceneRef} className={s.scene}>
          <div className={s.pin}>
            <section ref={heroRef} className={s.hero} aria-label="NoLeftFeet">
              <div className={s.heroText}>
                <h1>Improve your technique, have <span className={s.word}>No Left Feet</span></h1>
                <p className={s.lede}>Coaching for your leaps, turns, and balances, from a video or live.</p>
                <div className={s.actions}>
                  <Link className={`${s.btn} ${s.btnInk} ${s.btnLg}`} href="/auth?mode=signup">Get started</Link>
                  <a className={`${s.btn} ${s.btnLine} ${s.btnLg}`} href="#get" onClick={toNote}>What is NoLeftFeet?</a>
                </div>
              </div>
              <div className={s.card}>
                <div className={s.frame}>
                  <video
                    ref={fastRef}
                    src="/media/me/hero.mp4"
                    poster="/media/me/hero.jpg"
                    muted
                    loop
                    playsInline
                    preload="auto"
                    aria-label="Switch arabesques, pirouettes, a russian, second turns and a calypso, in quick cuts, with the pose tracked"
                  />
                  <div ref={tagRef} className={s.tag} aria-hidden><b ref={tagScoreRef}>100</b><span ref={tagMoveRef}>switch arabesque</span></div>
                  {/* On the dancing itself, not a third button beside the two (the user: "Dont overwhelm the user with button options"). */}
                  <button type="button" className={s.demo} onClick={() => setDemo(true)}>
                    <i aria-hidden><svg width="12" height="12" viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg></i>
                    See a live demo
                  </button>
                </div>
              </div>
            </section>

            <div ref={reelRef} className={s.reel}>
              <video ref={wideRef} src="/media/me/wide.mp4" poster="/media/me/wide.jpg" muted loop playsInline preload="auto" aria-hidden />
              <div ref={tintRef} className={s.tint} />
            </div>
            <h2 ref={taglineRef} className={s.tagline}>A tool dedicated to making you a better <em>dancer</em></h2>
          </div>
        </div>

        <section ref={getRef} className={s.info} id="get" aria-label="From Mikhail, the dancer behind NoLeftFeet">
          <div className={s.wrap}>
            <h2 className={`${s.how} ${s.rv}`}>From Mikhail, the dancer behind NoLeftFeet</h2>
            <article className={`${s.note} ${s.rv}`}>
              <div className={s.sheet}>
                <p>NoLeftFeet gives 100% free feedback to dancers. All you have to do is upload a video of yourself dancing to get critiques. You can also get live coaching if you decide to film yourself in the Live tab. Your videos are not used for any other purpose than giving you feedback.</p>
                <p className={s.sign}>go out there and shine!!</p>
              </div>
            </article>

            <div className={`${s.close} ${s.rv}`}>
              <Mascot width={116} />
              {/* data-nosnippet: never the text of a search result (the user, 2026-11-25) */}
              <h2 data-nosnippet>Ready to <span className={s.word}>dance?</span></h2>
              <div className={s.actions}>
                <Link className={`${s.btn} ${s.btnInk} ${s.btnLg}`} href="/auth?mode=signup">Create your account</Link>
                <Link className={`${s.btn} ${s.btnCream} ${s.btnLg}`} href="/auth">Log in</Link>
              </div>
            </div>
            <footer className={s.footer}>
              <span>NoLeftFeet</span>
              <span><Link href="/privacy">Privacy policy</Link> · <a href="mailto:noleftfeetapp@gmail.com">noleftfeetapp@gmail.com</a></span>
            </footer>
          </div>
        </section>
      </main>
      {demo && <LiveDemo onClose={() => setDemo(false)} cta={{ label: 'Create an account to try it', onClick: () => router.push('/auth?mode=signup') }} />}
    </div>
  )
}
