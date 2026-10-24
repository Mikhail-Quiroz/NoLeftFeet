import { createServerClient } from '@supabase/ssr'
import type { EmailOtpType } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// The link in the sign-up email (Supabase's "Confirm signup" template points here with
// ?token_hash={{ .TokenHash }}&type=email). The link stays on the site's own domain, the same one the
// email is sent from: iCloud filtered the email while its link pointed at supabase.co. It also signs the
// new user in, on whichever device opens it, and the middleware then sends them to /welcome.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL('/auth?error=That link is missing its code. Try signing up again.', origin))
  }

  const redirectResponse = NextResponse.redirect(new URL('/analyze', origin))

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value, options }) =>
            redirectResponse.cookies.set(name, value, options),
          )
          Object.entries(headers).forEach(([key, value]) =>
            redirectResponse.headers.set(key, value),
          )
        },
      },
    },
  )

  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
  if (!error) return redirectResponse

  return NextResponse.redirect(new URL(`/auth?error=${encodeURIComponent(error.message)}`, origin))
}
