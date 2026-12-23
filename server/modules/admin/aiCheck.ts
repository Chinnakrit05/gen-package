import Anthropic from '@anthropic-ai/sdk'
import type { AdminAiCheck, AdminAiCheckStatus } from '../../../shared/contracts/admin'
import type { ServerConfig } from '../../config'
import { isAnthropicBillingError } from '../ai/providerFailure'
import type { AiFallbackInput } from '../../../shared/contracts/aiProviders'
import { OpenAiResponseError, requestOpenAiResponse } from '../ai/openAiResponses'

// Reuse a recent result within this server instance to avoid duplicate paid
// requests when staff check at the same time or click again immediately.
const RESULT_TTL_MS = 15_000

function providerStatus(error: unknown): AdminAiCheckStatus {
  if (!(error instanceof Anthropic.APIError)) return 'provider_unavailable'
  if (isAnthropicBillingError(error)) return 'billing_limit'
  switch (error.status) {
    case 401: return 'invalid_key'
    case 403: return 'permission_denied'
    case 404: return 'model_unavailable'
    case 429: return 'rate_limited'
    case 400: return 'request_rejected'
    default: return 'provider_unavailable'
  }
}

export async function probeAnthropicAi(config: ServerConfig['ai']): Promise<AdminAiCheck> {
  if (!config) return { status: 'not_configured', model: null, checkedAt: new Date().toISOString() }
  let status: AdminAiCheckStatus
  try {
    const client = new Anthropic({
      apiKey: config.anthropicApiKey, authToken: null, timeout: 8_000, maxRetries: 0, logLevel: 'off',
    })
    // Check inference with the same key and model as cloud AI. The diagnostic
    // has no customer input and does not use PackIt's workspace credits.
    const result = await client.messages.create({
      model: config.model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Reply with OK.' }],
    })
    status = result?.type === 'message' ? 'available' : 'provider_unavailable'
  } catch (error) {
    // Provider errors may contain sensitive metadata. Return only a fixed status.
    status = providerStatus(error)
  }
  return { status, model: config.model, checkedAt: new Date().toISOString() }
}

export async function probeFallbackAi(input: AiFallbackInput): Promise<AdminAiCheck> {
  if (input.provider === 'anthropic') {
    const result = await probeAnthropicAi({ anthropicApiKey: input.token, model: input.model })
    return { ...result, provider: input.provider }
  }
  let status: AdminAiCheckStatus = 'provider_unavailable'
  try {
    const result = await requestOpenAiResponse(input.token, {
      model: input.model, max_output_tokens: 16, input: 'Reply with OK.',
    }, 8_000)
    if (result.stop === 'completed' && result.text.trim()) status = 'available'
  } catch (error) {
    if (error instanceof OpenAiResponseError) {
      switch (error.kind) {
        case 'authentication': status = 'invalid_key'; break
        case 'permission': status = 'permission_denied'; break
        case 'model': status = 'model_unavailable'; break
        case 'billing': status = 'billing_limit'; break
        case 'rate-limit': status = 'rate_limited'; break
        case 'request': status = 'request_rejected'; break
      }
    }
  }
  return { status, provider: input.provider, model: input.model, checkedAt: new Date().toISOString() }
}

export function createAdminAiCheck(config: ServerConfig['ai']) {
  let recent: { result: AdminAiCheck; expiresAt: number } | undefined
  let inFlight: Promise<AdminAiCheck> | undefined

  return function checkAi(): Promise<AdminAiCheck> {
    if (inFlight) return inFlight
    if (recent && recent.expiresAt > Date.now()) return Promise.resolve(recent.result)
    inFlight = probeAnthropicAi(config).then(result => {
      recent = { result, expiresAt: Date.now() + RESULT_TTL_MS }
      return result
    }).finally(() => { inFlight = undefined })
    return inFlight
  }
}
