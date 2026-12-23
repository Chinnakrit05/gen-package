import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiProviderError } from './aiService'
import { AiFallback, prepareAiCall, type StoredAiFallback } from './aiFallback'

afterEach(() => vi.unstubAllGlobals())

const primary = 'sk-ant-api-fixture-primary-only'
const spare = 'sk-ant-api-fixture-fallback-only'
const encryptionKey = 'ab'.repeat(32)

function setup() {
  let row: StoredAiFallback = { revision: 'first', ciphertext: null, updatedAt: null }
  const repository = {
    read: vi.fn(async () => row),
    write: vi.fn(async (_actor: string, expected: string, ciphertext: string | null) => {
      if (row.revision !== expected) throw new Error('wrong revision')
      row = { revision: 'next', ciphertext, updatedAt: '2026-12-23T00:00:00Z' }
      return row
    }),
  }
  const fallback = new AiFallback(repository, encryptionKey, 'fixture-model', primary)
  return { fallback, repository }
}

describe('stored AI fallback credential', () => {
  it('checks a candidate, encrypts it before writing, and returns metadata only', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ type: 'message' })))
    const { fallback, repository } = setup()
    const saved = await fallback.save('staff', 'first', spare)
    expect(saved).toEqual({ storageEnabled: true, configured: true, revision: 'next', updatedAt: '2026-12-23T00:00:00Z' })
    const stored = await repository.read()
    expect(stored.ciphertext).toMatch(/^v1\./)
    expect(stored.ciphertext).not.toContain(spare)
    expect(await fallback.readKey()).toBe(spare)
    expect(await new AiFallback(repository, encryptionKey, 'fixture-model', primary).readKey()).toBe(spare)
    await expect(new AiFallback(repository, 'cd'.repeat(32), 'fixture-model', primary).readKey())
      .rejects.toMatchObject({ code: 'CONFIGURATION_ERROR' })
    expect(await fallback.remove('staff', 'next')).toMatchObject({ configured: false })
    expect(await fallback.readKey()).toBeNull()
  })

  it('does not replace the saved slot on rejected, duplicate or stale submissions', async () => {
    const fetch = vi.fn(async () => Response.json({ type: 'error', error: { message: 'private provider detail' } }, { status: 401 }))
    vi.stubGlobal('fetch', fetch)
    const { fallback, repository } = setup()
    await expect(fallback.save('staff', 'stale', spare)).rejects.toMatchObject({ status: 409 })
    await expect(fallback.save('staff', 'first', primary)).rejects.toMatchObject({ status: 422 })
    expect(fetch).not.toHaveBeenCalled()
    await expect(fallback.save('staff', 'first', spare)).rejects.toMatchObject({ status: 422, details: { status: 'invalid_key' } })
    expect(repository.write).not.toHaveBeenCalled()
  })
})

describe('cloud AI credential failover', () => {
  it('uses the fallback alone if the primary is missing and fails early if both are missing', async () => {
    const onlyFallback = await prepareAiCall(null, async () => spare)
    await expect(onlyFallback(async key => key)).resolves.toBe(spare)
    await expect(prepareAiCall(null, async () => null)).rejects.toMatchObject({ code: 'CONFIGURATION_ERROR' })
  })

  it('runs the primary first and tries the fallback only once for a rejected credential', async () => {
    const load = vi.fn(async () => spare)
    const generate = await prepareAiCall(primary, load)
    await expect(generate(async key => key)).resolves.toBe(primary)
    expect(load).not.toHaveBeenCalled()
    const inference = vi.fn(async (key: string) => {
      if (key === primary) throw new AiProviderError('billing', undefined, true)
      return 'result'
    })
    await expect(generate(inference)).resolves.toBe('result')
    expect(inference.mock.calls).toEqual([[primary], [spare]])
  })

  it.each(['timeout', 'refusal', 'rate-limit', 'authentication'] as const)(
    'does not retry %s when generation may have started or backoff is required',
    async kind => {
      const load = vi.fn(async () => spare)
      const generate = await prepareAiCall(primary, load)
      const error = new AiProviderError(kind)
      await expect(generate(async () => { throw error })).rejects.toBe(error)
      expect(load).not.toHaveBeenCalled()
    },
  )
})
