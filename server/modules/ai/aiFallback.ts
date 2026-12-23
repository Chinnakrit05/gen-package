import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { AdminAiFallbackState } from '../../../shared/contracts/admin'
import { AI_PROVIDERS, type AiFallbackInput } from '../../../shared/contracts/aiProviders'
import { HttpError } from '../../http/errors'
import { probeAnthropicAi, probeFallbackAi } from '../admin/aiCheck'
import { AiProviderError } from './aiService'

export interface StoredAiFallback {
  revision: string
  ciphertext: string | null
  updatedAt: string | null
}

export interface AiFallbackRepository {
  read(): Promise<StoredAiFallback>
  write(actorId: string, revision: string, ciphertext: string | null): Promise<StoredAiFallback>
}

const purposes = {
  v1: Buffer.from('packit:anthropic:fallback:v1'),
  v2: Buffer.from('packit:ai:fallback:v2'),
}
const credentialSchema = z.object({
  provider: z.enum(AI_PROVIDERS), model: z.string().min(1).max(150), token: z.string().min(1).max(512),
}).strict()
type AiCredential = Omit<AiFallbackInput, 'model'> & { model?: string }

export class AiFallback {
  private readonly wrappingKey: Buffer

  constructor(
    private readonly repository: AiFallbackRepository,
    encryptionKey: string,
    private readonly model: string,
    private readonly primaryKey: string | null,
  ) {
    this.wrappingKey = Buffer.from(encryptionKey, 'hex')
  }

  private seal(value: string, version: keyof typeof purposes): string {
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.wrappingKey, nonce)
    cipher.setAAD(purposes[version])
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
    return [version, nonce.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.')
  }

  private open(stored: StoredAiFallback): AiFallbackInput | null {
    if (!stored.ciphertext) return null
    try {
      const parts = stored.ciphertext.split('.')
      const version = parts[0]
      if (parts.length !== 4 || (version !== 'v1' && version !== 'v2')) throw new Error()
      const [nonce, tag, encrypted] = parts.slice(1).map(part => Buffer.from(part, 'base64url'))
      if (nonce.length !== 12 || tag.length !== 16) throw new Error()
      const decipher = createDecipheriv('aes-256-gcm', this.wrappingKey, nonce)
      decipher.setAAD(purposes[version])
      decipher.setAuthTag(tag)
      const value = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
      return version === 'v1'
        ? { provider: 'anthropic', model: this.model, token: value }
        : credentialSchema.parse(JSON.parse(value))
    } catch {
      throw new HttpError(503, 'CONFIGURATION_ERROR', 'เปิดคีย์ AI สำรองไม่ได้ กรุณาตรวจคีย์เข้ารหัสของเซิร์ฟเวอร์')
    }
  }

  private metadata(row: StoredAiFallback): AdminAiFallbackState {
    let value: AiFallbackInput | null = null
    try {
      value = this.open(row)
    } catch (error) {
      if (!(error instanceof HttpError)) throw error
      // Operators can still replace a credential after rotating the wrapping key.
    }
    return {
      storageEnabled: true, configured: row.ciphertext !== null, revision: row.revision, updatedAt: row.updatedAt,
      provider: value?.provider ?? null, model: value?.model ?? null,
    }
  }

  async status() {
    return this.metadata(await this.repository.read())
  }

  async readCredential(): Promise<AiFallbackInput | null> {
    return this.open(await this.repository.read())
  }

  async check() {
    const input = await this.readCredential()
    return input ? probeFallbackAi(input) : probeAnthropicAi(null)
  }

  async save(actorId: string, revision: string, input: AiFallbackInput | string) {
    // Keep the original PUT body usable for staff with a previously loaded page.
    const credential: AiFallbackInput = typeof input === 'string'
      ? { token: input, provider: 'anthropic', model: this.model }
      : input
    if (credential.token === this.primaryKey) throw new HttpError(422, 'VALIDATION_ERROR', 'คีย์สำรองต้องเป็นคนละคีย์กับคีย์หลัก')
    if ((await this.repository.read()).revision !== revision) {
      throw new HttpError(409, 'REVISION_CONFLICT', 'คีย์สำรองมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลล่าสุด')
    }
    const checked = await probeFallbackAi(credential)
    if (checked.status !== 'available') {
      throw new HttpError(422, 'VALIDATION_ERROR', 'คีย์สำรองไม่ผ่านการทดสอบ', { status: checked.status })
    }
    const ciphertext = typeof input === 'string' ? this.seal(input, 'v1') : this.seal(JSON.stringify(credential), 'v2')
    const saved = await this.repository.write(actorId, revision, ciphertext)
    return this.metadata(saved)
  }

  async remove(actorId: string, revision: string) {
    const saved = await this.repository.write(actorId, revision, null)
    return this.metadata(saved)
  }
}

// Resolve before reserving PackIt credits when there is no primary key. Only try
// another credential after an explicit rejection before generation began.
export async function prepareAiCall(primary: AiCredential | null, loadFallback: () => Promise<AiFallbackInput | null>) {
  if (!primary) {
    const fallback = await loadFallback()
    if (!fallback) throw new HttpError(503, 'CONFIGURATION_ERROR', 'Server ยังไม่ได้ตั้งค่าคีย์ AI')
    return <T>(run: (credential: AiCredential) => Promise<T>) => run(fallback)
  }

  return async <T>(run: (credential: AiCredential) => Promise<T>): Promise<T> => {
    try {
      return await run(primary)
    } catch (error) {
      if (!(error instanceof AiProviderError) || !error.mayUseFallback) throw error
      const fallback = await loadFallback().catch(() => null)
      if (!fallback || fallback.token === primary.token) throw error
      return run(fallback)
    }
  }
}
