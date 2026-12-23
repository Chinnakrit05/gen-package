import { describe, expect, it, vi } from 'vitest'
import { matchAdminRoute, serveAdminRoute } from './admin'
import type { SupabaseAdminRepository } from '../adapters/supabase/adminRepository'
import { createSupportCaseSchema, supportAccessSchema, adminUserStatusSchema, adminMaintenanceSchema } from '../modules/admin/validation'
const id = '10000000-0000-4000-8000-000000000001'
const input = { operationId: id, title: 'Investigate order', reason: 'Customer requested review', assignedTo: id, orderId: id, conversationId: null, permissions: ['order_details'], expiresAt: '2026-12-01T00:00:00Z' }
function setup(path: string, mfa = true, body: unknown = {}, query = '') {
 const context = vi.fn().mockResolvedValue({ scopes: ['operations'], requiresMfa: false })
 const dashboard = vi.fn().mockResolvedValue({ suppliers: {}, orders: {}, requests: 0, openCases: 0, overdueConfirmations: 0 })
 const repository = { context, dashboard, search: vi.fn().mockResolvedValue({ items: [], nextCursor: null }), cases: vi.fn().mockResolvedValue({ items: [], nextCursor: null }), createCase: vi.fn().mockResolvedValue({ id }), accessCase: vi.fn(), closeCase: vi.fn(), accessFile: vi.fn(), audit: vi.fn(), users: vi.fn(), userStatus: vi.fn().mockResolvedValue({ id }), maintenance: vi.fn().mockResolvedValue({ expiredOrders: 0, commerceNotifications: 0, chatNotifications: 0, chatFailures: 0 }) }
 const authenticate = vi.fn().mockResolvedValue({ userId: id, requestId: 'test', identityIssuer: 'test', identitySubject: 'test', hasVerifiedMfa: mfa })
 const ai = {
  isSupplierReviewer: vi.fn().mockResolvedValue(false),
  check: vi.fn().mockResolvedValue({ status: 'available', model: 'test-model', checkedAt: '2026-12-23T00:00:00Z' }),
  fallback: { status: vi.fn(), check: vi.fn(), save: vi.fn(), remove: vi.fn() },
 }
 const run = (method = 'GET') => serveAdminRoute(matchAdminRoute(path)!, { method, query: new URLSearchParams(query), authenticate, readBody: async () => body }, repository as unknown as SupabaseAdminRepository, ai)
 return { run, repository, authenticate, ai }
}
describe('scoped Admin HTTP boundaries', () => {
 it('matches exact routes without taking existing supplier review routes', () => {
  expect(matchAdminRoute('/api/v1/admin/suppliers')).toBeNull()
  expect(matchAdminRoute('/api/v1/admin/dashboard/extra')).toBeNull()
  expect(matchAdminRoute(`/api/v1/admin/support-cases/${id}/files/${id}/access`)?.kind).toBe('file')
  expect(matchAdminRoute('/api/v1/admin/ai-check')?.methods).toEqual(['POST'])
 })
 it('requests verified MFA even for context and reports need without sensitive data', async () => {
  const s = setup('/api/v1/admin/context', false)
  expect((await s.run()).data).toEqual({ scopes: ['operations'], requiresMfa: true })
  expect(s.authenticate).toHaveBeenCalledWith({ verifyMfa: true })
  expect(s.repository.dashboard).not.toHaveBeenCalled()
 })
 it.each(['/dashboard', '/search', '/support-cases', '/audit-log', '/users', '/maintenance'])("blocks %s before repository access without MFA", async path => {
  const s = setup(`/api/v1/admin${path}`, false)
  await expect(s.run()).rejects.toMatchObject({ status: 403, code: 'MARKETPLACE_MFA_REQUIRED' })
  expect(s.repository.dashboard).not.toHaveBeenCalled()
  expect(s.repository.search).not.toHaveBeenCalled()
  expect(s.repository.cases).not.toHaveBeenCalled()
  expect(s.repository.audit).not.toHaveBeenCalled()
 })
 it('validates search kind and duplicate query keys', async () => {
  await expect(setup('/api/v1/admin/search', true, {}, 'q=x&q=y&kind=supplier').run()).rejects.toMatchObject({ status: 422 })
  await expect(setup('/api/v1/admin/search', true, {}, 'q=x&kind=users').run()).rejects.toBeDefined()
  const s = setup('/api/v1/admin/search', true, {}, 'q=Pack&kind=supplier')
  await s.run()
  expect(s.repository.search).toHaveBeenCalledWith(id, 'Pack', 'supplier', null)
 })
 it('accepts a targeted case and never adds default permissions', async () => {
  const s = setup('/api/v1/admin/support-cases', true, input)
  await s.run('POST')
  expect(s.repository.createCase).toHaveBeenCalledWith(id, input)
 })
 it('rejects blanket, contradictory, duplicate or unknown case permissions', () => {
  expect(createSupportCaseSchema.safeParse({ ...input, orderId: null }).success).toBe(false)
  expect(createSupportCaseSchema.safeParse({ ...input, permissions: ['messages'] }).success).toBe(false)
  expect(createSupportCaseSchema.safeParse({ ...input, permissions: ['order_details', 'order_details'] }).success).toBe(false)
  expect(createSupportCaseSchema.safeParse({ ...input, permissions: ['all'] }).success).toBe(false)
  expect(createSupportCaseSchema.safeParse({ ...input, reason: ' ' }).success).toBe(false)
 })
 it('requires a reason for every sensitive read and enforces bounded pagination', () => {
  expect(supportAccessSchema.safeParse({ view: 'messages' }).success).toBe(false)
  expect(supportAccessSchema.safeParse({ view: 'messages', reason: 'Case analysis', beforeSequence: -1 }).success).toBe(false)
  expect(supportAccessSchema.safeParse({ view: 'messages', reason: 'Case analysis', beforeSequence: 50 }).success).toBe(true)
 })
 it('accepts only reversible account status changes with a reason and version', async () => {
  const body = { operationId: id, expectedRevision: 1, status: 'suspended', reason: 'Verified account review' }
  expect(adminUserStatusSchema.safeParse(body).success).toBe(true)
  expect(adminUserStatusSchema.safeParse({ ...body, status: 'deleted' }).success).toBe(false)
  expect(adminUserStatusSchema.safeParse({ ...body, expectedRevision: 0 }).success).toBe(false)
  expect(adminUserStatusSchema.safeParse({ ...body, reason: '' }).success).toBe(false)
  const s = setup(`/api/v1/admin/users/${id}/status`, true, body)
  await s.run('POST')
  expect(s.repository.userStatus).toHaveBeenCalledWith(id, id, body)
 })
 it('requires audited idempotent maintenance input, no caller-selected arbitrary limits', async () => {
  const body = { operationId: id, reason: 'Retry stalled notifications' }
  expect(adminMaintenanceSchema.safeParse({ ...body, limit: 100000 }).success).toBe(false)
  const s = setup('/api/v1/admin/maintenance', true, body)
  expect((await s.run('POST')).data).toMatchObject({ expiredOrders: 0, chatFailures: 0 })
  expect(s.repository.maintenance).toHaveBeenCalledWith(id, body)
 })
 it('validates case and file identifiers before access', async () => {
  const s = setup('/api/v1/admin/support-cases/not-a-uuid/files/not-a-uuid/access', true, { reason: 'Case analysis' })
  await expect(s.run('POST')).rejects.toBeDefined()
  expect(s.repository.accessFile).not.toHaveBeenCalled()
 })
 it('requires MFA before checking AI or looking up staff roles', async () => {
  const s = setup('/api/v1/admin/ai-check', false)
  await expect(s.run('POST')).rejects.toMatchObject({ status: 403, code: 'MARKETPLACE_MFA_REQUIRED' })
  expect(s.ai.isSupplierReviewer).not.toHaveBeenCalled()
  expect(s.ai.check).not.toHaveBeenCalled()
 })
 it('allows both a verified supplier reviewer and a verified operations staff member', async () => {
  const reviewer = setup('/api/v1/admin/ai-check')
  reviewer.ai.isSupplierReviewer.mockResolvedValue(true)
  expect((await reviewer.run('POST')).data).toMatchObject({ status: 'available' })
  expect(reviewer.repository.context).not.toHaveBeenCalled()
  const operations = setup('/api/v1/admin/ai-check')
  expect((await operations.run('POST')).data).toMatchObject({ status: 'available' })
  expect(operations.repository.context).toHaveBeenCalledWith(id)
 })
 it('blocks other users and disallows caller-supplied model or key', async () => {
  const denied = setup('/api/v1/admin/ai-check')
  denied.repository.context.mockResolvedValue({ scopes: ['support'], requiresMfa: false })
  await expect(denied.run('POST')).rejects.toMatchObject({ status: 403, code: 'MARKETPLACE_FORBIDDEN' })
  expect(denied.ai.check).not.toHaveBeenCalled()
  const extra = setup('/api/v1/admin/ai-check', true, { apiKey: 'fixture' })
  await expect(extra.run('POST')).rejects.toBeDefined()
  expect(extra.ai.check).not.toHaveBeenCalled()
 })
 it('requires a credential-management scope even for a verified reviewer', async () => {
  const reviewer = setup('/api/v1/admin/ai-fallback')
  reviewer.ai.isSupplierReviewer.mockResolvedValue(true)
  reviewer.repository.context.mockResolvedValue({ scopes: [], requiresMfa: false })
  await expect(reviewer.run()).rejects.toMatchObject({ status: 403 })
  expect(reviewer.ai.fallback.status).not.toHaveBeenCalled()
  const operations = setup('/api/v1/admin/ai-fallback', false, { revision: id })
  await expect(operations.run('DELETE')).rejects.toMatchObject({ status: 403, code: 'MARKETPLACE_MFA_REQUIRED' })
  expect(operations.ai.fallback.remove).not.toHaveBeenCalled()
 })
 it('allows the dedicated AI credential scope without giving other operations access', async () => {
  const s = setup('/api/v1/admin/ai-fallback')
  s.repository.context.mockResolvedValue({ scopes: ['ai_credentials'], requiresMfa: false })
  await s.run()
  expect(s.ai.fallback.status).toHaveBeenCalledOnce()
 })
 it('requires a valid key format and the current revision for key management', async () => {
  const bad = setup('/api/v1/admin/ai-fallback', true, { revision: id, token: 'invalid' })
  await expect(bad.run('PUT')).rejects.toBeDefined()
  expect(bad.ai.fallback.save).not.toHaveBeenCalled()
  const fixtureToken = 'sk-ant-api-fixture-fallback-only'
  const valid = setup('/api/v1/admin/ai-fallback', true, { revision: id, token: fixtureToken })
  await valid.run('PUT')
  expect(valid.ai.fallback.save).toHaveBeenCalledWith(id, id, fixtureToken)
  const remove = setup('/api/v1/admin/ai-fallback', true, { revision: id })
  await remove.run('DELETE')
  expect(remove.ai.fallback.remove).toHaveBeenCalledWith(id, id)
 })
 it('validates that the selected model and credential belong to the chosen provider', async () => {
  const openai = { provider: 'openai', model: 'gpt-5.4-mini', token: 'sk-fixture-api-key-for-tests' }
  const valid = setup('/api/v1/admin/ai-fallback', true, { revision: id, ...openai })
  await valid.run('PUT')
  expect(valid.ai.fallback.save).toHaveBeenCalledWith(id, id, openai)
  for (const invalid of [{ ...openai, model: 'claude-opus-5-5' }, { ...openai, token: 'sk-ant-api-fixture-fallback-only' }]) {
   const s = setup('/api/v1/admin/ai-fallback', true, { revision: id, ...invalid })
   await expect(s.run('PUT')).rejects.toMatchObject({ status: 422 })
   expect(s.ai.fallback.save).not.toHaveBeenCalled()
  }
 })
})
