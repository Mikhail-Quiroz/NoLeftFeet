import { redirect } from 'next/navigation'
import FrontPage from '@/components/front/FrontPage'
import { createServerSupabase } from '@/lib/supabase-server'
import { LOCAL_MODE } from '@/lib/local-mode'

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
