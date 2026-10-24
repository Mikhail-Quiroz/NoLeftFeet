import { describe, expect, it } from 'vitest'
import { gateRedirect } from './gate'

const newUser = { user_metadata: {} }
const onboarded = { user_metadata: { age_ok: true, film_ok: true } }

describe('gateRedirect', () => {
  it('sends signed-out visitors of the app to sign-in, and leaves open pages open', () => {
    for (const p of ['/analyze', '/live', '/diary', '/session/abc', '/welcome']) expect(gateRedirect(p, null), p).toBe('/auth')
    for (const p of ['/auth', '/privacy', '/auth/callback']) expect(gateRedirect(p, null), p).toBeNull()
  })

  it('a new account confirms its age and filming permission before anything else', () => {
    for (const p of ['/analyze', '/live', '/diary', '/session/abc', '/auth']) expect(gateRedirect(p, newUser), p).toBe('/welcome')
    expect(gateRedirect('/welcome', newUser)).toBeNull()
    expect(gateRedirect('/privacy', newUser)).toBeNull()
  })

  it('once confirmed, the app opens and the welcome and sign-in pages send it home', () => {
    for (const p of ['/analyze', '/live', '/diary', '/session/abc', '/privacy']) expect(gateRedirect(p, onboarded), p).toBeNull()
    expect(gateRedirect('/welcome', onboarded)).toBe('/analyze')
    expect(gateRedirect('/auth', onboarded)).toBe('/analyze')
  })
})
