import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { LOCAL_MODE } from '@/lib/local-mode'
import { gateRedirect } from '@/lib/gate'

export async function middleware(request: NextRequest) {
  if (LOCAL_MODE) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          // Update request cookies first so server components see refreshed tokens
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          )
        },
      },
    },
  )

  // Use getUser() — validates token server-side; getSession() must not be used for auth decisions
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Signed out → sign-in; signed in but not yet past the 13+ check (/welcome) → there first.
  const to = gateRedirect(request.nextUrl.pathname, user)
  if (to) return NextResponse.redirect(new URL(to, request.url))

  return supabaseResponse
}

export const config = {
  // Not for static files (the website's clips and pose tracks too: a video loads in many range requests), the installed app's files (manifest, service worker, offline page), or
  // the dev server's backend proxy (next.config.ts): a proxied upload must not be buffered here,
  // which would cut it at 10 MB. The backend checks its own Bearer token.
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|sw\\.js|offline\\.html|backend/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|json)$).*)',
  ],
}
