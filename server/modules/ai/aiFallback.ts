import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { AdminAiFallbackState } from '../../../shared/contracts/admin'
import { HttpError } from '../../http/errors'
import { probeAnthropicAi } from '../admin/aiCheck'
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

const purpose = Buffer.from('packit:anthropic:fallback:v1')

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

  private seal(token: string): string {
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.wrappingKey, nonce)
    cipher.setAAD(purpose)
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
    return ['v1', nonce.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.')
  }

  private open(stored: StoredAiFallback): string | null {
    if (!stored.ciphertext) return null
    try {
      const parts = stored.ciphertext.split('.')
      if (parts.length !== 4 || parts[0] !== 'v1') throw new Error()
      const [nonce, tag, encrypted] = parts.slice(1).map(part => Buffer.from(part, 'base64url'))
      if (nonce.length !== 12 || tag.length !== 16) throw new Error()
      const decipher = createDecipheriv('aes-256-gcm', this.wrappingKey, nonce)
      decipher.setAAD(purpose)
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
    } catch {
      throw new HttpError(503, 'CONFIGURATION_ERROR', 'เปิดคีย์ AI สำรองไม่ได้ กรุณาตรวจคีย์เข้ารหัสของเซิร์ฟเวอร์')
    }
  }

  private metadata(row: StoredAiFallback): AdminAiFallbackState {
    return { storageEnabled: true, configured: row.ciphertext !== null, revision: row.revision, updatedAt: row.updatedAt }
  }

  async status() {
    return this.metadata(await this.repository.read())
  }

  async readKey(): Promise<string | null> {
    return this.open(await this.repository.read())
  }

  async check() {
    const token = await this.readKey()
    return probeAnthropicAi(token ? { anthropicApiKey: token, model: this.model } : null)
  }

  async save(actorId: string, revision: string, token: string) {
    if (token === this.primaryKey) throw new HttpError(422, 'VALIDATION_ERROR', 'คีย์สำรองต้องเป็นคนละคีย์กับคีย์หลัก')
    if ((await this.repository.read()).revision !== revision) {
      throw new HttpError(409, 'REVISION_CONFLICT', 'คีย์สำรองมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลล่าสุด')
    }
    const checked = await probeAnthropicAi({ anthropicApiKey: token, model: this.model })
    if (checked.status !== 'available') {
      throw new HttpError(422, 'VALIDATION_ERROR', 'คีย์สำรองไม่ผ่านการทดสอบ', { status: checked.status })
    }
    const saved = await this.repository.write(actorId, revision, this.seal(token))
    return this.metadata(saved)
  }

  async remove(actorId: string, revision: string) {
    const saved = await this.repository.write(actorId, revision, null)
    return this.metadata(saved)
  }
}

// Resolve before reserving PackIt credits when there is no primary key. Only try
// another credential after an explicit rejection before generation began.
export async function prepareAiCall(primary: string | null, loadFallback: () => Promise<string | null>) {
  if (!primary) {
    const fallback = await loadFallback()
    if (!fallback) throw new HttpError(503, 'CONFIGURATION_ERROR', 'Server ยังไม่ได้ตั้งค่าคีย์ AI')
    return <T>(run: (key: string) => Promise<T>) => run(fallback)
  }

  return async <T>(run: (key: string) => Promise<T>): Promise<T> => {
    try {
      return await run(primary)
    } catch (error) {
      if (!(error instanceof AiProviderError) || !error.mayUseFallback) throw error
      const fallback = await loadFallback().catch(() => null)
      if (!fallback || fallback === primary) throw error
      return run(fallback)
    }
  }
}
