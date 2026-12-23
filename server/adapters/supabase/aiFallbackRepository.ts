import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { ServerConfig } from '../../config'
import { HttpError } from '../../http/errors'
import type { AiFallbackRepository } from '../../modules/ai/aiFallback'
import { commerceDatabaseError } from './commerceRepository'

const fallbackRow = z.object({
  revision: z.string().uuid(),
  ciphertext: z.string().nullable(),
  updatedAt: z.string().nullable(),
})

export function createAiFallbackRepository(config: NonNullable<ServerConfig['supabase']>): AiFallbackRepository {
  const client = createClient(config.url, config.secretKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  })

  async function rpc(name: string, args: Record<string, unknown> = {}) {
    const { data, error } = await client.rpc(name, args)
    if (error) throw commerceDatabaseError(error)
    const row = fallbackRow.safeParse(data)
    if (!row.success) throw new HttpError(503, 'DEPENDENCY_UNAVAILABLE', 'โหลดสถานะคีย์ AI สำรองไม่สำเร็จ')
    return row.data
  }

  return {
    read: () => rpc('packit_ai_fallback_read'),
    write: (actorId, revision, ciphertext) => rpc('packit_ai_fallback_write', {
      p_actor: actorId, p_expected_revision: revision, p_ciphertext: ciphertext,
    }),
  }
}
