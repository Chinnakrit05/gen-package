import {
  ARTWORK_SYSTEM, ArtworkAttemptTimeout, ArtworkDeadlineError, ArtworkResponseError, designArtwork, JSON_INSTRUCTION,
  type AskArtwork,
} from '../../aiArtwork'
import { API_SYSTEM, BOX_SPEC_SCHEMA, buildUserContent, extractJson, parseGeneratedBoxSpec } from '../../boxSpec'
import { addAiUsage, type AiUsageReport } from '../../../shared/contracts/aiModels'
import {
  AiProviderError, type AiArtworkInput, type AiArtworkOutput, type AiBoxSpecInput, type AiBoxSpecOutput, type AiService,
} from './aiService'
import { OpenAiResponseError, openAiImage, requestOpenAiResponse, type OpenAiInput } from './openAiResponses'

function generationError(error: unknown): AiProviderError {
  if (error instanceof AiProviderError) return error
  if (error instanceof ArtworkResponseError && error.reason === 'refusal') return new AiProviderError('refusal')
  if (error instanceof ArtworkAttemptTimeout || error instanceof ArtworkDeadlineError) return new AiProviderError('timeout')
  if (error instanceof OpenAiResponseError) {
    switch (error.kind) {
      case 'authentication': case 'permission': case 'billing': case 'rate-limit': case 'timeout':
        return new AiProviderError(error.kind)
    }
  }
  return new AiProviderError('provider')
}

export class OpenAiService implements AiService {
  async generateBoxSpec(token: string, input: AiBoxSpecInput, model = 'gpt-5.4-mini'): Promise<AiBoxSpecOutput> {
    try {
      const response = await requestOpenAiResponse(token, {
        model,
        instructions: API_SYSTEM,
        input: [{
          role: 'user',
          content: [
            { type: 'input_text', text: buildUserContent(input.prompt, input.current) },
            ...(input.image ? [openAiImage(input.image)] : []),
          ],
        }],
        max_output_tokens: 2_048,
        text: { format: { type: 'json_schema', name: 'box_spec', strict: true, schema: BOX_SPEC_SCHEMA } },
      }, 50_000)
      if (response.stop === 'refusal') throw new AiProviderError('refusal')
      const spec = response.stop === 'completed' ? extractJson(response.text) : null
      if (!spec) throw new AiProviderError('provider')
      return { spec: parseGeneratedBoxSpec(spec), model: response.model, usage: response.usage }
    } catch (error) {
      throw generationError(error)
    }
  }

  async generateArtwork(token: string, input: AiArtworkInput, model = 'gpt-5.4-mini'): Promise<AiArtworkOutput> {
    const deadline = Date.now() + 130_000
    let report: AiUsageReport | null = null
    const ask: AskArtwork = async (messages, compact) => {
      const remaining = deadline - Date.now()
      if (remaining < 10_000) throw new ArtworkDeadlineError()
      const converted: OpenAiInput = messages.map(message => ({
        role: message.role,
        content: typeof message.content === 'string' ? message.content : message.content.map(block => {
          if (block.type === 'text') return { type: 'input_text', text: block.text }
          if (block.type === 'image' && block.source.type === 'base64') {
            return openAiImage({ mediaType: block.source.media_type, data: block.source.data })
          }
          throw new AiProviderError('internal')
        }),
      }))
      const response = await requestOpenAiResponse(token, {
        model,
        input: converted,
        instructions: ARTWORK_SYSTEM + JSON_INSTRUCTION,
        max_output_tokens: compact ? 5_000 : 10_000,
        text: { format: { type: 'json_object' } },
      }, Math.min(remaining, 65_000)).catch(error => {
        if (error instanceof OpenAiResponseError && error.kind === 'timeout') throw new ArtworkAttemptTimeout()
        throw error
      })
      if (response.usage) report = addAiUsage(report, response.model, response.usage)
      if (response.stop === 'refusal') throw new ArtworkResponseError('refusal', 'โมเดลปฏิเสธคำขอ')
      if (response.stop === 'max_tokens') throw new ArtworkResponseError('max_tokens', 'คำตอบถูกตัดก่อนจบ')
      if (response.stop !== 'completed') throw new AiProviderError('provider')
      return { raw: extractJson(response.text), text: response.text, model: response.model }
    }
    try {
      const result = await designArtwork(ask, input)
      if (!result.plan) throw new AiProviderError('provider')
      return { result, model: result.model || model, usage: report, report }
    } catch (error) {
      throw generationError(error)
    }
  }
}
