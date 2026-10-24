// Which sign-in providers the Supabase project has switched on, read from its public auth settings.
// The sign-in page offers "Continue with Apple" only once Apple is set up there, so the live site never
// shows a button that ends on Supabase's "provider is not enabled" error.
export async function enabledProviders(
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
): Promise<Record<string, boolean>> {
  if (!url || !key) return {}
  const res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: key } })
  if (!res.ok) return {}
  const body: unknown = await res.json()
  const external = (body as { external?: unknown } | null)?.external
  return external && typeof external === 'object' ? (external as Record<string, boolean>) : {}
}
