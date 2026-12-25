'use client'
// The backend's /sessions API and the token every call needs.
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { LOCAL_MODE, LOCAL_TOKEN } from '@/lib/local-mode'
import type { SessionReport } from '@/lib/upload/report'
export { displayTitle } from './sessionNames'

const CONFIGURED = (process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/

/**
 * Where the browser calls the backend. With the backend on this computer, a page opened any other
 * way than plain http://localhost - a phone on the Wi-Fi (where "localhost" is the phone itself), or
 * `npm run dev:phone`'s https - calls it through the dev server's same-origin /backend proxy
 * (next.config.ts), which needs no CORS and no mixed http.
 */
export const BACKEND =
  typeof window !== 'undefined' &&
  LOOPBACK.test(new URL(CONFIGURED).hostname) &&
  (window.location.protocol === 'https:' || !LOOPBACK.test(window.location.hostname))
    ? '/backend'
    : CONFIGURED

/** The local backend's own links (thumbnail, video, pose track) through that proxy as well. */
function reachable(url: string | null | undefined): string | null {
  if (!url || BACKEND !== '/backend') return url ?? null
  return url.replace(/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/, '/backend')
}

export interface SessionSummary {
  id: string
  title: string
  created_at: string
  overall_score: number | null
  thumb_url: string | null
  duration_s?: number | null
  move_counts?: Record<string, number> | null
}

export interface SessionDetail extends SessionSummary {
  /** Raw from the server: old sessions hold the old pipeline's report. Read with normalizeReport. */
  report: unknown
  video_url: string | null
  pose_url?: string | null
}

/** The bearer token for the backend, once known; null when signed out. */
export function useAuthToken(): { token: string | null; ready: boolean } {
  const [state, setState] = useState<{ token: string | null; ready: boolean }>(
    LOCAL_MODE ? { token: LOCAL_TOKEN, ready: true } : { token: null, ready: false },
  )
  useEffect(() => {
    if (LOCAL_MODE) return
    let live = true
    createClient().auth.getSession().then(({ data }) => {
      if (live) setState({ token: data.session?.access_token ?? null, ready: true })
    })
    return () => { live = false }
  }, [])
  return state
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

/**
 * Wake the backend as soon as the app opens. It runs on Render's free plan, which sleeps after 15
 * minutes without a request and takes the better part of a minute to wake, so it starts waking while
 * the user is still on Upload or signing in, not when they open Sessions. Once per page load.
 */
let woken = false
export function wakeBackend(): void {
  if (woken || LOCAL_MODE || typeof window === 'undefined') return
  woken = true
  fetch(`${BACKEND}/health`, { cache: 'no-store' }).catch(() => {})
}

/*
 * The list of sessions, kept for this tab (sessionStorage), so Sessions shows at once on the next visit
 * while the fresh list loads behind it. Only for the same account, and only while the thumbnails'
 * signed links (an hour) are still good. Saving, renaming, deleting and signing out clear it.
 */
const CACHE_KEY = 'nlf.sessions'
const CACHE_MS = 50 * 60 * 1000

/** Whose token this is (the token's `sub`), only to tell accounts apart in the cache. */
function accountOf(token: string): string {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub ?? token
  } catch {
    return token
  }
}

/** The list from this tab's last visit to Sessions, if it is this account's and still fresh. */
export function cachedSessions(token: string): SessionSummary[] | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null')
    if (c && c.account === accountOf(token) && Date.now() - c.at < CACHE_MS && Array.isArray(c.list)) return c.list
  } catch { /* no storage, or an old entry */ }
  return null
}

export function forgetSessions(): void {
  try { sessionStorage.removeItem(CACHE_KEY) } catch { /* no storage */ }
}

export async function listSessions(token: string): Promise<SessionSummary[]> {
  const res = await fetch(`${BACKEND}/sessions`, { headers: auth(token) })
  if (!res.ok) throw new Error(`Could not load sessions (HTTP ${res.status})`)
  const list: SessionSummary[] = (await res.json()).map((s: SessionSummary) => ({ ...s, thumb_url: reachable(s.thumb_url) }))
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ account: accountOf(token), at: Date.now(), list })) } catch { /* full or blocked */ }
  return list
}

export async function getSession(token: string, id: string): Promise<SessionDetail | null> {
  const res = await fetch(`${BACKEND}/sessions/${id}`, { headers: auth(token) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Could not load the session (HTTP ${res.status})`)
  const s: SessionDetail = await res.json()
  return { ...s, thumb_url: reachable(s.thumb_url), video_url: reachable(s.video_url), pose_url: reachable(s.pose_url) }
}

export async function renameSession(token: string, id: string, title: string): Promise<boolean> {
  const res = await fetch(`${BACKEND}/sessions/${id}`, {
    method: 'PATCH',
    headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  })
  forgetSessions()
  return res.ok
}

export async function deleteSession(token: string, id: string): Promise<boolean> {
  const res = await fetch(`${BACKEND}/sessions/${id}`, { method: 'DELETE', headers: auth(token) })
  forgetSessions()
  return res.ok
}

/** The signed-in account and everything saved in it, deleted for good (the backend's DELETE /account). */
export async function deleteAccount(token: string): Promise<boolean> {
  const res = await fetch(`${BACKEND}/account`, { method: 'DELETE', headers: auth(token) })
  forgetSessions()
  return res.ok
}

/**
 * Save a session the browser analysed: an upload (the original video) or a /live session (its
 * highlight reel, or no video when it was not recorded), with its report, a thumbnail and the
 * pose track.
 */
export async function saveSession(
  token: string,
  parts: { video: File | null; report: SessionReport; thumb: Blob | null; pose: Blob | null },
): Promise<SessionSummary> {
  const form = new FormData()
  if (parts.video) form.append('video', parts.video)
  form.append('report', JSON.stringify(parts.report))
  if (parts.thumb) form.append('thumb', parts.thumb, 'thumb.jpg')
  if (parts.pose) form.append('pose', parts.pose, 'pose.json.gz')
  const res = await fetch(`${BACKEND}/sessions`, { method: 'POST', headers: auth(token), body: form })
  forgetSessions()
  let body: Record<string, unknown> = {}
  try { body = await res.json() } catch { /* not JSON */ }
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : `Saving failed (HTTP ${res.status})`)
  const saved = body as unknown as SessionSummary
  return { ...saved, thumb_url: reachable(saved.thumb_url) }
}

export function formatDate(iso: string, long = false): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', long
      ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return iso
  }
}
