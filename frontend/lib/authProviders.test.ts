import { afterEach, describe, expect, it, vi } from 'vitest'
import { enabledProviders } from './authProviders'

describe('enabledProviders', () => {
  afterEach(() => vi.unstubAllGlobals())

  it("reads the project's switched-on providers from its auth settings", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ external: { apple: true, google: true, github: false } })))
    vi.stubGlobal('fetch', fetch)
    expect(await enabledProviders('https://abc.supabase.co/', 'anon-key')).toEqual({ apple: true, google: true, github: false })
    expect(fetch).toHaveBeenCalledWith('https://abc.supabase.co/auth/v1/settings', { headers: { apikey: 'anon-key' } })
  })

  it('offers nothing when there is no project, or it does not answer', async () => {
    const fetch = vi.fn(async () => new Response('down', { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    expect(await enabledProviders(undefined, 'anon-key')).toEqual({})
    expect(fetch).not.toHaveBeenCalled()
    expect(await enabledProviders('https://abc.supabase.co', 'anon-key')).toEqual({})
  })
})
