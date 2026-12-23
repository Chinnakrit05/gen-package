import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpenAiService } from './openAiService'
import type { AiArtworkInput } from './aiService'

afterEach(() => vi.unstubAllGlobals())
const key = 'sk-openai-fixture-only'
const model = 'gpt-5.4'
const actualModel = 'gpt-5.4-2026-03-05'
const image = { mediaType: 'image/png', data: 'dGVzdA==' }

function reply(text: string) {
  return Response.json({
    status: 'completed', model: actualModel,
    output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }],
    usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 10 }, output_tokens: 20 },
  })
}

describe('OpenAI generation adapter', () => {
  it('sends the selected model, image and strict box-spec schema', async () => {
    const fetch = vi.fn(async (_url: string, _request: RequestInit) => reply(JSON.stringify({
      template: 'tuck-end', materialId: 'carton-300', W: 75, D: 40, H: 128, handle: false,
      assumptions: [], layoutNote: '-', explanation: 'fits',
    })))
    vi.stubGlobal('fetch', fetch)
    const result = await new OpenAiService().generateBoxSpec(key, { prompt: 'กล่องชา', image }, model)
    const [url, request] = fetch.mock.calls[0]
    expect(url).toBe('https://api.openai.com/v1/responses')
    expect(new Headers(request.headers).get('authorization')).toBe(`Bearer ${key}`)
    expect(JSON.parse(request.body as string)).toMatchObject({
      model, store: false, text: { format: { type: 'json_schema', strict: true } },
      input: [{ role: 'user', content: [
        { type: 'input_text', text: 'กล่องชา' },
        { type: 'input_image', image_url: 'data:image/png;base64,dGVzdA==' },
      ] }],
    })
    expect(result).toMatchObject({
      spec: { template: 'tuck-end', W: 75, reasoning: 'fits', mock: false },
      model: actualModel,
      usage: { inputTokens: 90, cacheReadTokens: 10, outputTokens: 20, cacheCreationTokens: 0 },
    })
  })

  it('uses the existing artwork validator and carries images into the OpenAI request', async () => {
    const fetch = vi.fn(async (_url: string, _request: RequestInit) => reply(JSON.stringify({
      name: 'ชาส้ม', fillColor: '#F0D263', background: null, explanation: '',
      elements: [
        { name: 'ป้าย', type: 'shape', shape: 'rect', panel: 'front', x: 10, y: 10, w: 40, h: 12, fill: '#26486A' },
        { type: 'image', src: 'asset:product', panel: 'front', x: 10, y: 24, w: 40, frame: 'arch', adjust: { contrast: 7 } },
      ],
    })))
    vi.stubGlobal('fetch', fetch)
    const input: AiArtworkInput = {
      prompt: 'ชาส้ม', kind: 'box', template: 'tuck-end', materialId: 'carton-300',
      box: { W: 80, D: 50, H: 120 }, sheet: { w: 290, h: 220 },
      panels: [{ id: 'front', x0: 0, y0: 0, x1: 80, y1: 120, w: 80, h: 120, role: 'front', print: true }],
      fillColor: null, existing: 0, images: [{ ...image, role: 'reference' }, { ...image, role: 'product', aspect: 1.5 }],
    }
    const result = await new OpenAiService().generateArtwork(key, input, model)
    expect(result.result.plan).toMatchObject({ name: 'ชาส้ม', elements: [
      { panel: 'front' }, { src: 'asset:product', frame: 'arch', adjust: { contrast: 7 } },
    ] })
    expect(fetch).toHaveBeenCalledTimes(1)
    const body = JSON.parse(fetch.mock.calls[0][1].body as string)
    expect(body).toMatchObject({ model, store: false, text: { format: { type: 'json_object' } } })
    expect(body.input[0].content).toContainEqual({ type: 'input_image', image_url: 'data:image/png;base64,dGVzdA==', detail: 'auto' })
    expect(body.input[0].content.at(-1).text).toContain('"asset:product" aspect=1.5')
    expect(body.instructions).toContain('duo')
  })

  it('handles refusals and insufficient quota without returning upstream details', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({
        status: 'completed', model: actualModel, output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'private' }] }],
      }))
      .mockResolvedValueOnce(Response.json({ error: { code: 'insufficient_quota', message: 'private' } }, { status: 429 }))
    vi.stubGlobal('fetch', fetch)
    const service = new OpenAiService()
    await expect(service.generateBoxSpec(key, { prompt: 'กล่อง' }, model)).rejects.toMatchObject({ kind: 'refusal', mayUseFallback: false })
    await expect(service.generateBoxSpec(key, { prompt: 'กล่อง' }, model)).rejects.toMatchObject({ kind: 'billing', providerMessage: 'billing' })
  })
})
