import type { Metadata } from 'next'
import ScreenColor from '@/components/ui/ScreenColor'
import { CONTACT_EMAIL, PRIVACY_EFFECTIVE } from '@/lib/legal'

// The privacy policy the App Store and Google Play link to, open to everyone (the middleware guards
// only the app's own pages). Every statement here must stay true of the code: what a session saves
// (lib/sessions.ts saveSession), that an upload saves itself once analyzed (app/analyze), that a live
// reel stays on the device until Save (app/live/LiveSummary), that the age check keeps only its
// outcome and deletes an under-13 account (app/welcome), and that the app runs no analytics.
export const metadata: Metadata = {
  title: 'Privacy policy · NoLeftFeet',
  description: 'What NoLeftFeet collects, why, and how to delete it.',
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}

const list = 'list-disc space-y-2 pl-5 leading-relaxed marker:text-muted'

export default function PrivacyPage() {
  return (
    <div data-screen="cream" className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <ScreenColor color="#F8F3DE" />
      <header className="space-y-3">
        <p className="eyebrow">Effective {PRIVACY_EFFECTIVE}</p>
        <h1 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight">Privacy policy</h1>
        <p className="text-lg leading-relaxed">
          NoLeftFeet gives dancers technique feedback from their videos and their camera. In short: your
          camera is read on your own device, your sessions are private to you, nothing is sold, and you can
          delete everything at any time.
        </p>
      </header>

      <div className="card space-y-8 p-6 sm:p-8">
        <Section title="What we collect">
          <ul className={list}>
            <li>
              <strong>Your account:</strong>{' '}your email address and password, or the Apple or Google account you
              sign in with. With Sign in with Apple you can hide your email, and then we see only Apple&rsquo;s
              private relay address.
            </li>
            <li>
              <strong>Your age check and filming confirmation:</strong>{' '}when you first sign in, we ask your date
              of birth to make sure you&rsquo;re 13 or older, and keep only that you are, not the date. You also
              confirm that you&rsquo;re the dancer in your videos or have permission to film them, and we keep
              when you did.
            </li>
            <li>
              <strong>Sessions you save:</strong>{' '}the video (a clip you upload, or a live session&rsquo;s highlight
              video), the moves found with their scores and feedback, a thumbnail picture, and the tracked body
              positions used to draw the skeleton over your video.
            </li>
            <li>
              <strong>Sign-in records</strong>{' '}our sign-in service keeps, such as when you signed in and from which
              internet address.
            </li>
          </ul>
        </Section>

        <Section title="What stays on your device">
          <ul className={list}>
            <li>Live coaching reads your camera on your own device. The picture isn&rsquo;t sent to us while you dance.</li>
            <li>A live session&rsquo;s highlight video stays on your device unless you tap Save.</li>
            <li>
              A clip you upload is analyzed on your device, then saved to your account so you can watch it again
              with its feedback.
            </li>
            <li>Your settings, such as whether to record a highlight video, are kept in your browser.</li>
          </ul>
        </Section>

        <Section title="How we use it">
          <p className="leading-relaxed">
            Only to run the app: to sign you in, show your sessions and coaching, and keep the service working. We
            don&rsquo;t show ads, sell your data, or track you across other apps and websites, and the app has no
            analytics tools.
          </p>
        </Section>

        <Section title="Who handles it for us">
          <ul className={list}>
            <li>Supabase stores your account and sessions and runs sign-in.</li>
            <li>Our hosting providers serve the app and keep standard server logs.</li>
            <li>Apple or Google, only if you sign in with them.</li>
          </ul>
          <p className="leading-relaxed">They handle your data only to provide these services to us.</p>
        </Section>

        <Section title="Who can see your sessions">
          <p className="leading-relaxed">
            Only you. Sessions sit in private storage that only your account can open. We look at stored data only
            to keep the service running, to help when you ask us to, or when the law requires it.
          </p>
        </Section>

        <Section title="Keeping and deleting your data">
          <p className="leading-relaxed">
            We keep your sessions until you delete them. Delete one from its page, or all of them from Sessions.
            Delete account, in the account menu, deletes your account and everything in it. This can&rsquo;t be
            undone.
          </p>
        </Section>

        <Section title="Children">
          <p className="leading-relaxed">
            You must be 13 or older to have an account, and we check when you first sign in. If you&rsquo;re
            younger, the account is deleted right away. Younger dancers can be filmed and coached through a
            parent&rsquo;s or teacher&rsquo;s account, with their parent&rsquo;s or guardian&rsquo;s permission. If
            we learn a child under 13 has their own account, we delete it and everything in it. Parents can
            contact us below.
          </p>
        </Section>

        <Section title="Security">
          <p className="leading-relaxed">
            Everything travels encrypted (HTTPS), and saved sessions are private to your account. No system is
            perfectly secure, but we work to keep your data safe.
          </p>
        </Section>

        <Section title="Changes">
          <p className="leading-relaxed">
            If this policy changes, we&rsquo;ll update the date at the top. For bigger changes, we&rsquo;ll tell you
            in the app.
          </p>
        </Section>

        <Section title="Contact">
          <p className="leading-relaxed">
            {CONTACT_EMAIL ? (
              <>
                Questions or requests about your data:{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold underline underline-offset-2">{CONTACT_EMAIL}</a>
              </>
            ) : (
              'An email address for questions and requests about your data will be listed here.'
            )}
          </p>
        </Section>
      </div>
    </div>
  )
}
