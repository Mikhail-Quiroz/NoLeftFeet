// The 13+ rule. Accounts are for people 13 or older; younger dancers are filmed and coached through a
// parent's or teacher's account. The US children's privacy law (COPPA) treats a video of a child as
// their personal information, which an under-13 account would need a parent's verified consent for.
// The first sign-in asks for a date of birth (app/welcome) without saying what age is needed, so the
// question doesn't hint at the answer, and only the outcome is kept, never the date.

export const MIN_AGE = 13

/** Whole years from a date of birth (YYYY-MM-DD) to `today`, or null if it isn't a real date in the past. */
export function ageOn(dob: string, today: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const born = new Date(Date.UTC(y, mo - 1, d))
  // No 30 February, nothing before 1900 or after today.
  if (born.getUTCMonth() !== mo - 1 || born.getUTCDate() !== d || y < 1900) return null
  const [ty, tm, td] = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  if (y > ty || (y === ty && (mo > tm || (mo === tm && d > td)))) return null
  // A year older on each birthday; born 29 February, on 1 March in other years.
  return ty - y - (tm < mo || (tm === mo && td < d) ? 1 : 0)
}

/** What a user has confirmed at the first sign-in (Supabase user_metadata). */
export interface Onboarding {
  /** 13 or older (the date of birth itself is not kept). */
  age_ok?: boolean
  /** "I'm the dancer, or I have permission to film them." */
  film_ok?: boolean
  /** When they confirmed it. */
  agreed_at?: string
}

export const isOnboarded = (meta: Onboarding | null | undefined): boolean => meta?.age_ok === true && meta?.film_ok === true
