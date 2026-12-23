import type { APIError } from '@anthropic-ai/sdk'

export function isAnthropicBillingError(error: APIError): boolean {
  return error.status === 402
    || (error.status === 400 && /credit balance|spend limit|billing/i.test(error.message))
}
