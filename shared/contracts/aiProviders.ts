import { AI_MODEL_CHOICES } from './aiModels'

export const AI_PROVIDERS = ['anthropic', 'openai'] as const
export type AiProvider = typeof AI_PROVIDERS[number]

export const AI_PROVIDER_NAMES: Record<AiProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
}

export const AI_FALLBACK_MODELS: Record<AiProvider, readonly { id: string; label: string }[]> = {
  anthropic: AI_MODEL_CHOICES,
  openai: [
    { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini' },
    { id: 'gpt-5.4', label: 'GPT-5.4' },
  ],
}

export function isAiFallbackModel(provider: AiProvider, model: string) {
  return AI_FALLBACK_MODELS[provider].some(choice => choice.id === model)
}

export interface AiFallbackInput {
  provider: AiProvider
  model: string
  token: string
}
