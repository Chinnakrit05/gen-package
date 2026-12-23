import { z } from 'zod'
import type { AiTokenUsage } from '../../../shared/contracts/aiModels'
import type { RefImage } from '../../boxSpec'

const outputBlock = z.object({ type: z.string(), text: z.string().optional() })
const responseSchema = z.object({
  status: z.string(),
  model: z.string(),
  output: z.array(z.object({ type: z.string(), content: z.array(outputBlock).optional() })),
  incomplete_details: z.object({ reason: z.string().optional() }).nullish(),
  usage: z.object({
    input_tokens: z.number().int().nonnegative(),
    input_tokens_details: z.object({ cached_tokens: z.number().int().nonnegative() }).optional(),
    output_tokens: z.number().int().nonnegative(),
  }).nullish(),
})
const errorSchema = z.object({ error: z.object({ code: z.string().nullish() }) })

export type OpenAiInputPart = { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string; detail: 'auto' }
export type OpenAiInput = string | { role: 'user' | 'assistant' | 'system'; content: string | OpenAiInputPart[] }[]

export function openAiImage(image: RefImage): OpenAiInputPart {
  return { type: 'input_image', image_url: `data:${image.mediaType};base64,${image.data}`, detail: 'auto' }
}

export type OpenAiErrorKind = 'authentication' | 'permission' | 'billing' | 'rate-limit' | 'model' | 'request' | 'timeout' | 'provider'

export class OpenAiResponseError extends Error {
  constructor(readonly kind: OpenAiErrorKind) {
    super(kind)
    this.name = 'OpenAiResponseError'
  }
}

function httpError(status: number, payload: unknown): OpenAiResponseError {
  const parsed = errorSchema.safeParse(payload)
  const code = parsed.success ? parsed.data.error.code : null
  if (status === 401) return new OpenAiResponseError('authentication')
  if (status === 402 || code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return new OpenAiResponseError('billing')
  if (code === 'model_not_found' || status === 404) return new OpenAiResponseError('model')
  if (status === 403) return new OpenAiResponseError('permission')
  if (status === 429) return new OpenAiResponseError('rate-limit')
  if (status === 400 || status === 422) return new OpenAiResponseError('request')
  return new OpenAiResponseError('provider')
}

interface OpenAiRequest {
  model: string
  input: OpenAiInput
  instructions?: string
  max_output_tokens: number
  text?: {
    format: { type: 'json_object' }
      | { type: 'json_schema'; name: string; schema: Record<string, unknown>; strict: true }
  }
}

interface OpenAiResult {
  model: string
  text: string
  stop: 'completed' | 'refusal' | 'max_tokens' | 'failed'
  usage: AiTokenUsage | null
}

export async function requestOpenAiResponse(token: string, request: OpenAiRequest, timeoutMs: number): Promise<OpenAiResult> {
  const signal = AbortSignal.timeout(timeoutMs)
  let response: Response
  let payload: unknown
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal,
      body: JSON.stringify({ ...request, store: false, reasoning: { effort: 'none' } }),
    })
    payload = await response.json().catch(() => null)
  } catch {
    throw new OpenAiResponseError(signal.aborted ? 'timeout' : 'provider')
  }
  if (signal.aborted) throw new OpenAiResponseError('timeout')
  if (!response.ok) throw httpError(response.status, payload)
  const parsed = responseSchema.safeParse(payload)
  if (!parsed.success) throw new OpenAiResponseError('provider')

  const result = parsed.data
  const blocks = result.output.flatMap(item => item.type === 'message' ? item.content ?? [] : [])
  const refusal = blocks.some(block => block.type === 'refusal') || result.incomplete_details?.reason === 'content_filter'
  const stop = refusal ? 'refusal' : result.status === 'completed' ? 'completed'
    : result.incomplete_details?.reason === 'max_output_tokens' ? 'max_tokens' : 'failed'
  const cachedTokens = Math.min(result.usage?.input_tokens ?? 0, result.usage?.input_tokens_details?.cached_tokens ?? 0)
  return {
    model: result.model,
    text: blocks.map(block => block.type === 'output_text' ? block.text ?? '' : '').join(''),
    stop,
    usage: result.usage ? {
      inputTokens: result.usage.input_tokens - cachedTokens,
      outputTokens: result.usage.output_tokens,
      cacheReadTokens: cachedTokens,
      cacheCreationTokens: 0,
    } : null,
  }
}
