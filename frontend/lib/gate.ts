// Where the middleware sends a request: signed-out visitors to sign-in, and signed-in ones who haven't
// confirmed their age and filming permission yet (lib/age.ts) to /welcome first. Pages it doesn't name
// (the privacy policy, the sign-in callback) are open to everyone.
import { isOnboarded, type Onboarding } from './age'

/** The app's own pages: they need a signed-in user who has been through /welcome. */
export const PROTECTED = ['/analyze', '/diary', '/session', '/live']

/** The path to redirect to, or null to let the request through. */
export function gateRedirect(pathname: string, user: { user_metadata?: Onboarding } | null): string | null {
  const isProtected = PROTECTED.some((p) => pathname.startsWith(p))
  if (!user) return isProtected || pathname === '/welcome' ? '/auth' : null
  const done = isOnboarded(user.user_metadata)
  if (pathname === '/auth' || pathname === '/welcome') return done ? '/analyze' : pathname === '/auth' ? '/welcome' : null
  return isProtected && !done ? '/welcome' : null
}
