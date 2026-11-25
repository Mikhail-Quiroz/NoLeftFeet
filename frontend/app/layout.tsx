import type { Metadata, Viewport } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'
import Navbar from '@/components/layout/Navbar'
import ServiceWorker from '@/components/pwa/ServiceWorker'
import Sky from '@/components/ui/Sky'
import { createServerSupabase } from '@/lib/supabase-server'
import { LOCAL_MODE } from '@/lib/local-mode'

// Headlines in Playfair Display (the vintage serif of the user's palette image), everything else in Inter.
const display = Playfair_Display({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-nf-display',
})
const sans = Inter({
  subsets: ['latin'],
  variable: '--font-nf-sans',
})

export const metadata: Metadata = {
  title: 'NoLeftFeet',
  description: 'Technique-based coaching for your leaps, turns, and balances. Upload videos or analyze live.',
  applicationName: 'NoLeftFeet',
  // Added to an iPhone's home screen it opens full screen, like an app (app/manifest.ts does the same
  // for Android and desktops).
  appleWebApp: { capable: true, title: 'NoLeftFeet', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#BCCDD8',
  // Use the whole screen, under the notch and the home bar too: the header, the phone tab bar
  // and the page keep clear of them with the safe-area insets.
  viewportFit: 'cover',
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let userEmail: string | null | undefined = 'local@dev'
  if (!LOCAL_MODE) {
    const supabase = await createServerSupabase()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    userEmail = user?.email
  }

  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full`}>
      <body className="min-h-full flex flex-col text-ink font-sans">
        {/* The moving Blue Dust and pink sky behind every page. */}
        <Sky />
        <Navbar email={userEmail} />
        {/* Room for the phone tab bar, which sits over the bottom of the page. */}
        <main className={`flex-1 ${userEmail ? 'pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pb-12' : ''}`}>{children}</main>
        <ServiceWorker />
      </body>
    </html>
  )
}
