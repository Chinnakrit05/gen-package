import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiFallbackInput } from '../../../shared/contracts/aiProviders'
import { AiProviderError } from './aiService'
import { AiFallback, prepareAiCall, type StoredAiFallback } from './aiFallback'

afterEach(() => vi.unstubAllGlobals())

const primary = 'sk-ant-api-fixture-primary-only'
const spare = 'sk-ant-api-fixture-fallback-only'
const primaryCredential = { provider: 'anthropic' as const, token: primary }
const legacyCredential: AiFallbackInput = { provider: 'anthropic', model: 'fixture-model', token: spare }
const openAiCredential: AiFallbackInput = { provider: 'openai', model: 'gpt-5.4-mini', token: 'sk-fixture-openai-only' }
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
    expect(saved).toEqual({
      storageEnabled: true, configured: true, revision: 'next', updatedAt: '2026-12-23T00:00:00Z',
      provider: 'anthropic', model: 'fixture-model',
    })
    const stored = await repository.read()
    expect(stored.ciphertext).toMatch(/^v1\./)
    expect(stored.ciphertext).not.toContain(spare)
    expect(await fallback.readCredential()).toEqual(legacyCredential)
    expect(await new AiFallback(repository, encryptionKey, 'other-default', primary).readCredential())
      .toEqual({ ...legacyCredential, model: 'other-default' })
    const rotated = new AiFallback(repository, 'cd'.repeat(32), 'fixture-model', primary)
    await expect(rotated.readCredential()).rejects.toMatchObject({ code: 'CONFIGURATION_ERROR' })
    await expect(rotated.status()).resolves.toMatchObject({ configured: true, model: null, revision: 'next' })
    expect(await fallback.remove('staff', 'next')).toMatchObject({ configured: false })
    expect(await fallback.readCredential()).toBeNull()
  })

  it('probes and saves the selected OpenAI model together with the encrypted credential', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
      model: openAiCredential.model, status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'OK' }] }],
    }))
    vi.stubGlobal('fetch', fetch)
    const { fallback, repository } = setup()
    const saved = await fallback.save('staff', 'first', openAiCredential)
    expect(saved).toMatchObject({ provider: 'openai', model: openAiCredential.model, configured: true })
    expect(saved).not.toHaveProperty('token')
    const stored = await repository.read()
    expect(stored.ciphertext).toMatch(/^v2\./)
    expect(stored.ciphertext).not.toContain(openAiCredential.token)
    const reopened = new AiFallback(repository, encryptionKey, 'other-default', primary)
    expect(await reopened.readCredential()).toEqual(openAiCredential)
    await expect(reopened.check()).resolves.toMatchObject({ status: 'available', provider: 'openai', model: openAiCredential.model })
    expect(fetch.mock.calls.map(([url, init]) => [url, JSON.parse(init.body as string).model]))
      .toEqual(Array(2).fill(['https://api.openai.com/v1/responses', openAiCredential.model]))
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
    const onlyFallback = await prepareAiCall(null, async () => openAiCredential)
    await expect(onlyFallback(async credential => credential)).resolves.toEqual(openAiCredential)
    await expect(prepareAiCall(null, async () => null)).rejects.toMatchObject({ code: 'CONFIGURATION_ERROR' })
  })

  it('runs the primary first and tries the fallback only once for a rejected credential', async () => {
    const load = vi.fn(async () => openAiCredential)
    const generate = await prepareAiCall(primaryCredential, load)
    await expect(generate(async credential => credential)).resolves.toEqual(primaryCredential)
    expect(load).not.toHaveBeenCalled()
    const inference = vi.fn(async (credential: { token: string }) => {
      if (credential.token === primary) throw new AiProviderError('billing', undefined, true)
      return 'result'
    })
    await expect(generate(inference)).resolves.toBe('result')
    expect(inference.mock.calls).toEqual([[primaryCredential], [openAiCredential]])
  })

  it.each(['timeout', 'refusal', 'rate-limit', 'authentication'] as const)(
    'does not retry %s when generation may have started or backoff is required',
    async kind => {
      const load = vi.fn(async () => openAiCredential)
      const generate = await prepareAiCall(primaryCredential, load)
      const error = new AiProviderError(kind)
      await expect(generate(async () => { throw error })).rejects.toBe(error)
      expect(load).not.toHaveBeenCalled()
    },
  )
})
