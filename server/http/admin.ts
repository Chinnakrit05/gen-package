import { z } from 'zod'
import { canManageAdminAi, type AdminAiCheck } from '../../shared/contracts/admin'
import { AI_PROVIDERS, isAiFallbackModel } from '../../shared/contracts/aiProviders'
import type { SupabaseAdminRepository } from '../adapters/supabase/adminRepository'
import type { Actor } from '../modules/identity/actor'
import type { ActorAuthenticationOptions } from '../modules/identity/sessionService'
import type { AiFallback } from '../modules/ai/aiFallback'
import { adminSearchQuery, adminPageQuery, createSupportCaseSchema, closeSupportCaseSchema, supportAccessSchema, supportFileAccessSchema, adminUserQuery, adminUserStatusSchema, adminMaintenanceSchema } from '../modules/admin/validation'
import { HttpError } from './errors'
const routes = [
 ['users', /^\/api\/v1\/admin\/users$/, ['GET']],
 ['userStatus', /^\/api\/v1\/admin\/users\/([^/]+)\/status$/, ['POST']],
 ['maintenance', /^\/api\/v1\/admin\/maintenance$/, ['POST']],
 ['context', /^\/api\/v1\/admin\/context$/, ['GET']],
 ['aiCheck', /^\/api\/v1\/admin\/ai-check$/, ['POST']],
 ['aiFallback', /^\/api\/v1\/admin\/ai-fallback$/, ['GET', 'PUT', 'DELETE']],
 ['aiFallbackCheck', /^\/api\/v1\/admin\/ai-fallback\/check$/, ['POST']],
 ['dashboard', /^\/api\/v1\/admin\/dashboard$/, ['GET']],
 ['search', /^\/api\/v1\/admin\/search$/, ['GET']],
 ['cases', /^\/api\/v1\/admin\/support-cases$/, ['GET', 'POST']],
 ['closeCase', /^\/api\/v1\/admin\/support-cases\/([^/]+)\/close$/, ['POST']],
 ['access', /^\/api\/v1\/admin\/support-cases\/([^/]+)\/access$/, ['POST']],
 ['file', /^\/api\/v1\/admin\/support-cases\/([^/]+)\/files\/([^/]+)\/access$/, ['POST']],
 ['audit', /^\/api\/v1\/admin\/audit-log$/, ['GET']],
] as const
export function matchAdminRoute(path: string) {
 for (const [kind, pattern, methods] of routes) { const match = pattern.exec(path); if (match) return { kind, methods: methods as readonly string[], params: match.slice(1) } }
 return null
}
interface AdminAiDiagnostic {
 isSupplierReviewer(actor: Actor): Promise<boolean>
 check(): Promise<AdminAiCheck>
 fallback?: Pick<AiFallback, 'status' | 'check' | 'save' | 'remove'>
}
export async function serveAdminRoute(route: NonNullable<ReturnType<typeof matchAdminRoute>>, request: { method: string; query: URLSearchParams; authenticate(options: ActorAuthenticationOptions): Promise<Actor>; readBody(): Promise<unknown> }, repository: SupabaseAdminRepository, aiDiagnostic?: AdminAiDiagnostic) {
 const actor = await request.authenticate({ verifyMfa: true })
 if (route.kind === 'context') { const context = await repository.context(actor.userId); return { status: 200, data: { ...context, requiresMfa: context.scopes.length > 0 && actor.hasVerifiedMfa !== true } } }
 if (actor.hasVerifiedMfa !== true) throw new HttpError(403, 'MARKETPLACE_MFA_REQUIRED', 'ยืนยันตัวตนสองขั้นตอนก่อนใช้งานหน้าแอดมิน')
 const query = Object.fromEntries(request.query)
 if (Object.keys(query).length !== request.query.size) throw new HttpError(422, 'VALIDATION_ERROR', 'query parameter ต้องไม่ซ้ำ')
 if (route.kind === 'aiCheck') {
  if (!aiDiagnostic) throw new HttpError(503, 'CONFIGURATION_ERROR', 'ระบบตรวจสถานะ AI ยังไม่พร้อมใช้งาน')
  if (!await aiDiagnostic.isSupplierReviewer(actor) && !canManageAdminAi((await repository.context(actor.userId)).scopes)) {
   throw new HttpError(403, 'MARKETPLACE_FORBIDDEN', 'บัญชีนี้ไม่มีสิทธิ์ตรวจสถานะ AI')
  }
  const empty = z.object({}).strict()
  empty.parse(query)
  empty.parse(await request.readBody())
  return { status: 200, data: await aiDiagnostic.check() }
 }
 if (route.kind === 'aiFallback' || route.kind === 'aiFallbackCheck') {
  if (!canManageAdminAi((await repository.context(actor.userId)).scopes)) {
   throw new HttpError(403, 'MARKETPLACE_FORBIDDEN', 'บัญชีนี้ไม่มีสิทธิ์จัดการคีย์ AI สำรอง')
  }
  const empty = z.object({}).strict()
  empty.parse(query)
  const fallback = aiDiagnostic?.fallback
  if (route.kind === 'aiFallback' && request.method === 'GET') {
   return { status: 200, data: fallback ? await fallback.status() : { storageEnabled: false } }
  }
  if (!fallback) throw new HttpError(503, 'CONFIGURATION_ERROR', 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าที่เก็บคีย์ AI สำรอง')
  const body = await request.readBody()
  if (route.kind === 'aiFallbackCheck') {
   empty.parse(body)
   return { status: 200, data: await fallback.check() }
  }
  const input = z.object({ revision: z.string().uuid() })
  if (request.method === 'DELETE') {
   const { revision } = input.strict().parse(body)
   return { status: 200, data: await fallback.remove(actor.userId, revision) }
  }
  const tokenSchema = z.string().trim().max(512)
  const legacy = input.extend({ token: tokenSchema.regex(/^sk-ant-api[A-Za-z0-9_-]{16,}$/) }).strict().safeParse(body)
  if (legacy.success) {
   return { status: 200, data: await fallback.save(actor.userId, legacy.data.revision, legacy.data.token) }
  }
  const { revision, provider, model, token } = input.extend({
   provider: z.enum(AI_PROVIDERS), model: z.string().max(150), token: tokenSchema,
  }).strict().parse(body)
  if (!isAiFallbackModel(provider, model)) {
   throw new HttpError(422, 'VALIDATION_ERROR', 'โมเดลนี้ยังไม่รองรับกับผู้ให้บริการที่เลือก')
  }
  const keyPattern = provider === 'anthropic' ? /^sk-ant-api[A-Za-z0-9_-]{16,}$/ : /^sk-(?!ant-|admin-)[A-Za-z0-9_-]{16,}$/
  if (!keyPattern.test(token)) throw new HttpError(422, 'VALIDATION_ERROR', 'รูปแบบ API key ไม่ตรงกับผู้ให้บริการที่เลือก')
  return { status: 200, data: await fallback.save(actor.userId, revision, { provider, model, token }) }
 }
 if (route.kind === 'users') { const q = adminUserQuery.parse(query); return { status: 200, data: await repository.users(actor.userId, q.q, q.cursor ?? null) } }
 if (route.kind === 'userStatus') return { status: 200, data: await repository.userStatus(actor.userId, z.string().uuid().parse(route.params[0]), adminUserStatusSchema.parse(await request.readBody())) }
 if (route.kind === 'maintenance') return { status: 200, data: await repository.maintenance(actor.userId, adminMaintenanceSchema.parse(await request.readBody())) }
 if (route.kind === 'dashboard') { z.object({}).strict().parse(query); return { status: 200, data: await repository.dashboard(actor.userId) } }
 if (route.kind === 'search') { const q = adminSearchQuery.parse(query); return { status: 200, data: await repository.search(actor.userId, q.q, q.kind, q.cursor ?? null) } }
 if (route.kind === 'audit') { const q = adminPageQuery.parse(query); return { status: 200, data: await repository.audit(actor.userId, q.cursor ?? null) } }
 if (route.kind === 'cases') {
  if (request.method === 'GET') { const q = adminPageQuery.parse(query); return { status: 200, data: await repository.cases(actor.userId, q.cursor ?? null) } }
  return { status: 201, data: await repository.createCase(actor.userId, createSupportCaseSchema.parse(await request.readBody())) }
 }
 const id = z.string().uuid().parse(route.params[0])
 if (route.kind === 'closeCase') return { status: 200, data: await repository.closeCase(actor.userId, id, closeSupportCaseSchema.parse(await request.readBody())) }
 if (route.kind === 'access') return { status: 200, data: await repository.accessCase(actor.userId, id, supportAccessSchema.parse(await request.readBody())) }
 const fileId = z.string().uuid().parse(route.params[1])
 const { reason } = supportFileAccessSchema.parse(await request.readBody())
 return { status: 200, data: await repository.accessFile(actor.userId, id, fileId, reason) }
}
