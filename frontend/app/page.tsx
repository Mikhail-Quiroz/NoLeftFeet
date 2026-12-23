import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import FrontPage from '@/components/front/FrontPage'
import { createServerSupabase } from '@/lib/supabase-server'
import { LOCAL_MODE } from '@/lib/local-mode'

// What a search result or a shared link shows for the front page, in the user's own words from its hero.
const DESCRIPTION = 'Improve your technique, have No Left Feet. Coaching for your leaps, turns, and balances, from a video or live.'
export const metadata: Metadata = {
  description: DESCRIPTION,
  openGraph: { title: 'NoLeftFeet', description: DESCRIPTION, url: 'https://www.noleftfeet.com', siteName: 'NoLeftFeet', type: 'website' },
}

// The front page keeps the vintage sky (the app is on the water): the browser's bar takes its color.
export const viewport: Viewport = { themeColor: '#BCCDD8' }

// The front page for anyone signed out; signed in, straight to Upload. (Local mode has no accounts, so it
// shows the front page too: Log in and Get started lead into the app from there.)
export default async function Home() {
  if (!LOCAL_MODE) {
    const supabase = await createServerSupabase()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) redirect('/analyze')
  }
  return <FrontPage />
}
