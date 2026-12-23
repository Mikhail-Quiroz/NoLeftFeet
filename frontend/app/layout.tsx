import type { Metadata, Viewport } from 'next'
import { Inter, Playfair_Display, Young_Serif } from 'next/font/google'
import './globals.css'
import Navbar from '@/components/layout/Navbar'
import ServiceWorker from '@/components/pwa/ServiceWorker'
import { Backdrop, Seabed } from '@/components/ui/Ocean'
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
// "Ready to dance?" and the other big headlines on the water: a warm old-print serif (the user's pick on
// /preview, 2026-12-21).
const sea = Young_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-nf-sea',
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
  // The water at the top of the page (the front page sets its own sky color).
  themeColor: '#0E6574',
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
    <html lang="en" className={`${display.variable} ${sans.variable} ${sea.variable} h-full`}>
      <body className="relative flex min-h-full flex-col font-sans">
        {/* The light over the water (the front page: the vintage sky). */}
        <Backdrop />
        <Navbar email={userEmail} />
        <main className="relative flex-1 pb-8 sm:pb-12">{children}</main>
        {/* The seabed at the end of the page; on a phone the tab bar sits over it. */}
        <Seabed />
        <ServiceWorker />
      </body>
    </html>
  )
}
