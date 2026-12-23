import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAdminAiCheck } from './aiCheck'

const config = { anthropicApiKey: 'fixture-server-key', model: 'test-model' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('staff AI connection diagnostic', () => {
  it('reports missing server configuration without contacting the provider', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await createAdminAiCheck(null)()).toMatchObject({ status: 'not_configured', model: null })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('requests minimal inference with the server key and shares only recent results', async () => {
    const fetch = vi.fn(async (_url: string, _request: RequestInit) => Response.json({ type: 'message', content: [{ type: 'text', text: 'OK' }] }))
    vi.stubGlobal('fetch', fetch)
    vi.setSystemTime(new Date('2026-12-23T00:00:00Z'))
    const check = createAdminAiCheck(config)
    const [first, second] = await Promise.all([check(), check()])
    expect(second).toBe(first)
    expect(await check()).toBe(first)
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, request] = fetch.mock.calls[0]
    expect(url).toMatch(/\/v1\/messages$/)
    expect(new Headers(request.headers).get('x-api-key')).toBe(config.anthropicApiKey)
    expect(JSON.parse(request.body as string)).toEqual({
      model: config.model, max_tokens: 16, messages: [{ role: 'user', content: 'Reply with OK.' }],
    })
    expect(first).toEqual({ status: 'available', model: config.model, checkedAt: '2026-12-23T00:00:00.000Z' })
    vi.setSystemTime(new Date('2026-12-23T00:00:16Z'))
    expect((await check()).checkedAt).toBe('2026-12-23T00:00:16.000Z')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    [401, 'invalid key', 'invalid_key'],
    [403, 'access forbidden', 'permission_denied'],
    [404, 'model missing', 'model_unavailable'],
    [429, 'retry later', 'rate_limited'],
    [400, 'Your credit balance is too low', 'billing_limit'],
    [400, 'Invalid request', 'request_rejected'],
    [503, 'Unexpected error', 'provider_unavailable'],
  ])('sanitizes provider HTTP %i (%s) as %s', async (httpStatus, message, status) => {
    const fetch = vi.fn(async () => Response.json({
      type: 'error', error: { message: `${message} · internal-provider-detail` },
    }, { status: httpStatus }))
    vi.stubGlobal('fetch', fetch)
    const result = await createAdminAiCheck(config)()
    expect(result).toEqual({ status, model: config.model, checkedAt: expect.any(String) })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
