import { useRef, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { canManageAdminAi, type AdminAiCheck, type AdminAiCheckStatus } from '../../../shared/contracts/admin'
import { AI_FALLBACK_MODELS, AI_PROVIDER_NAMES, AI_PROVIDERS, type AiFallbackInput, type AiProvider } from '../../../shared/contracts/aiProviders'
import { useCloudSession } from '../../app/cloudSession'
import { getAdminAiFallback, getAdminContext, removeAdminAiFallback, runAdminAiCheck, runAdminAiFallbackCheck, saveAdminAiFallback } from '../../services/api/admin'
import { ApiClientError } from '../../services/api/client'
import { commerceError, QueryState, useCommerceQuery } from '../commerce/commerceUi'
import { MarketplaceError, MarketplaceShell } from '../suppliers/MarketplaceShell'
import { useMarketplaceContext } from '../suppliers/useMarketplaceContext'
import { ReviewerMfa, type ReviewerMfaClient } from './ReviewerMfa'

const resultMessages: Record<AdminAiCheckStatus, string> = {
  available: 'ใช้งานได้ · โมเดลตอบรับคำขอทดสอบแล้ว',
  not_configured: 'เซิร์ฟเวอร์ยังไม่ได้ตั้ง API key',
  invalid_key: 'ผู้ให้บริการปฏิเสธ API key กรุณาตรวจว่าคีย์ยังใช้งานอยู่',
  permission_denied: 'API key ไม่มีสิทธิ์เรียกใช้งานนี้',
  model_unavailable: 'ผู้ให้บริการไม่พบโมเดลที่ตั้งไว้ หรือคีย์นี้เข้าถึงโมเดลไม่ได้',
  rate_limited: 'ผู้ให้บริการจำกัดการเรียกชั่วคราว กรุณารอสักครู่แล้วตรวจอีกครั้ง',
  billing_limit: 'เครดิตหรือวงเงินของบัญชีผู้ให้บริการอาจไม่เพียงพอ',
  request_rejected: 'ผู้ให้บริการปฏิเสธคำขอทดสอบ กรุณาตรวจการตั้งค่าโมเดล',
  provider_unavailable: 'เชื่อมต่อผู้ให้บริการไม่สำเร็จ กรุณาลองใหม่',
}

export function AdminAiCheckPage({ mfa }: { mfa: ReviewerMfaClient }) {
  const session = useCloudSession()
  const marketplace = useMarketplaceContext()
  const admin = useCommerceQuery(['admin-context'], signal => getAdminContext(session.apiBaseUrl, session.getAccessToken(), signal))
  const reviewer = marketplace.data?.staff
  const canManage = canManageAdminAi(admin.data?.scopes ?? [])
  const canCheck = reviewer?.canReviewSuppliers || canManage
  const requiresMfa = canCheck && (reviewer?.canReviewSuppliers ? reviewer.requiresMfa : admin.data?.requiresMfa)
  const refreshAccess = () => {
    void marketplace.refetch()
    void admin.refetch()
  }

  return (
    <MarketplaceShell title="ตรวจสถานะ AI">
      {canCheck
        ? requiresMfa
          ? <ReviewerMfa mfa={mfa} onVerified={refreshAccess} />
          : <div className="commerce-grid" key={session.appUserId}>
              <AiCheckPanel />
              {canManage && <AiFallbackPanel />}
            </div>
        : marketplace.isPending || admin.isPending
          ? <p role="status">กำลังตรวจสิทธิ์เจ้าหน้าที่…</p>
          : marketplace.isError || admin.isError
            ? <MarketplaceError message="ตรวจสิทธิ์เจ้าหน้าที่ไม่สำเร็จ" retry={refreshAccess} />
            : <MarketplaceError message="บัญชีนี้ไม่มีสิทธิ์ตรวจสถานะ AI" />}
    </MarketplaceShell>
  )
}

function AiCheckPanel() {
  const session = useCloudSession()
  const check = useMutation({
    mutationFn: () => runAdminAiCheck(session.apiBaseUrl, session.getAccessToken()),
    retry: false,
  })

  return (
    <section className="marketplace-card">
      <h2>คีย์หลัก</h2>
      <p className="marketplace-muted">ส่งคำขอทดสอบสั้น ๆ ด้วย API key และโมเดลของระบบ การตรวจใช้โทเค็นฝั่ง Anthropic เล็กน้อยและไม่หักเครดิต PackIt</p>
      <div className="commerce-actions">
        <button className="studio-button" type="button" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? 'กำลังตรวจสอบ…' : 'ตรวจคีย์หลัก'}
        </button>
        <a className="studio-button" href="https://platform.claude.com/spending/billing" target="_blank" rel="noopener noreferrer">
          เปิด Anthropic Billing ↗
        </a>
      </div>
      {check.isPending && <p role="status">กำลังรอผลจาก Anthropic</p>}
      {check.isError && <MarketplaceError message={commerceError(check.error)} />}
      {check.data && <AiCheckResult result={check.data} />}
    </section>
  )
}

function AiCheckResult({ result }: { result: AdminAiCheck }) {
  return (
    <div role="status" className={result.status === 'available' ? 'marketplace-notice' : 'marketplace-notice is-error'}>
      <p>{resultMessages[result.status]}</p>
      {result.provider && <p>ผู้ให้บริการ {AI_PROVIDER_NAMES[result.provider]}</p>}
      {result.model && <p>โมเดล {result.model}</p>}
      <p>ตรวจล่าสุด <time dateTime={result.checkedAt}>{new Date(result.checkedAt).toLocaleString('th-TH')}</time></p>
    </div>
  )
}

function AiFallbackPanel() {
  const session = useCloudSession()
  const state = useCommerceQuery(['admin-ai-fallback'], signal => getAdminAiFallback(session.apiBaseUrl, session.getAccessToken(), signal))
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const writing = useRef(false)
  const check = useMutation({
    mutationFn: () => runAdminAiFallbackCheck(session.apiBaseUrl, session.getAccessToken()),
    retry: false,
  })
  const ready = state.isSuccess && state.data.storageEnabled ? state.data : null

  const update = async (input: AiFallbackInput | null) => {
    if (!ready || writing.current || check.isPending) return
    writing.current = true
    setBusy(true)
    setError('')
    setNotice('')
    check.reset()
    try {
      const accessToken = session.getAccessToken()
      if (input === null) {
        await removeAdminAiFallback(session.apiBaseUrl, accessToken, ready.revision)
        setNotice('ลบคีย์สำรองแล้ว')
      } else {
        await saveAdminAiFallback(session.apiBaseUrl, accessToken, ready.revision, input)
        setNotice('ตรวจผ่านและบันทึกคีย์สำรองแล้ว')
      }
      setConfirmRemove(false)
      await state.refetch()
    } catch (failure) {
      const status = failure instanceof ApiClientError ? failure.details?.status : null
      setError(typeof status === 'string' && Object.hasOwn(resultMessages, status)
        ? resultMessages[status as AdminAiCheckStatus] : commerceError(failure))
      if (failure instanceof ApiClientError && failure.status === 409) {
        setConfirmRemove(false)
        await state.refetch()
      }
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  return (
    <section className="marketplace-card">
      <h2>คีย์สำรอง</h2>
      <p className="marketplace-muted">ใช้เมื่อคีย์หลักไม่มี ถูกปฏิเสธ หรือมีปัญหาเรื่องเครดิตและวงเงิน</p>
      <QueryState query={state} />
      {state.isSuccess && !state.data.storageEnabled && <p>เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าที่เก็บคีย์สำรอง</p>}
      {ready && <>
        <p>{ready.configured ? 'ตั้งคีย์สำรองแล้ว' : 'ยังไม่มีคีย์สำรอง'}{ready.updatedAt && <> · อัปเดตล่าสุด <time dateTime={ready.updatedAt}>{new Date(ready.updatedAt).toLocaleString('th-TH')}</time></>}</p>
        {ready.configured && ready.provider && ready.model && <p>{AI_PROVIDER_NAMES[ready.provider]} · {ready.model}</p>}
        <AiFallbackForm
          key={ready.revision}
          configured={ready.configured}
          initialProvider={ready.provider ?? 'anthropic'}
          initialModel={ready.model ?? undefined}
          disabled={busy || check.isPending || confirmRemove}
          busy={busy}
          onSave={input => void update(input)}
        />
        {ready.configured && !confirmRemove && <div className="commerce-actions">
          <button type="button" disabled={busy || check.isPending} onClick={() => { setError(''); setNotice(''); check.mutate() }}>
            {check.isPending ? 'กำลังตรวจคีย์สำรอง…' : 'ตรวจคีย์สำรอง'}
          </button>
          <button type="button" disabled={busy || check.isPending} onClick={() => setConfirmRemove(true)}>ลบคีย์สำรอง</button>
        </div>}
        {confirmRemove && <div className="commerce-confirm">
          <p>ยืนยันลบคีย์สำรองจาก PackIt?</p>
          <div className="commerce-actions">
            <button type="button" disabled={busy} onClick={() => setConfirmRemove(false)}>ยกเลิก</button>
            <button type="button" disabled={busy} onClick={() => void update(null)}>ยืนยันลบ</button>
          </div>
        </div>}
      </>}
      {error && <MarketplaceError message={error} />}
      {notice && <p role="status" className="marketplace-notice">{notice}</p>}
      {check.isError && <MarketplaceError message={commerceError(check.error)} />}
      {check.data && <AiCheckResult result={check.data} />}
    </section>
  )
}

function AiFallbackForm({ configured, initialProvider, initialModel, disabled, busy, onSave }: {
  configured: boolean
  initialProvider: AiProvider
  initialModel?: string
  disabled: boolean
  busy: boolean
  onSave(input: AiFallbackInput): void
}) {
  const [provider, setProvider] = useState(initialProvider)
  const choices = AI_FALLBACK_MODELS[provider]
  const defaultModel = provider === initialProvider && choices.some(choice => choice.id === initialModel)
    ? initialModel : choices[0].id

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const token = String(fields.get('token') ?? '').trim()
    const model = String(fields.get('model') ?? '')
    const tokenInput = form.elements.namedItem('token')
    if (tokenInput instanceof HTMLInputElement) tokenInput.value = ''
    if (token && model) onSave({ provider, model, token })
  }

  return (
    <form className="commerce-form" autoComplete="off" onSubmit={save}>
      <div className="commerce-form-grid">
        <label>ผู้ให้บริการ
          <select value={provider} disabled={disabled} onChange={event => setProvider(event.target.value as AiProvider)}>
            {AI_PROVIDERS.map(item => <option key={item} value={item}>{AI_PROVIDER_NAMES[item]}</option>)}
          </select>
        </label>
        <label>โมเดล
          <select key={provider} name="model" defaultValue={defaultModel} disabled={disabled}>
            {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
          </select>
        </label>
      </div>
      <label>{configured ? 'API key สำรองใหม่' : 'API key สำรอง'}
        <input key={provider} name="token" type="password" placeholder={provider === 'anthropic' ? 'sk-ant-api…' : 'sk-…'}
          autoComplete="off" maxLength={512} required disabled={disabled} />
      </label>
      <p className="marketplace-muted">เมื่อใช้คีย์สำรอง คำขอและรูปอ้างอิงของงาน AI จะส่งไปยังผู้ให้บริการที่เลือก</p>
      <button type="submit" className="studio-button" disabled={disabled}>
        {busy ? 'กำลังดำเนินการ…' : configured ? 'ตรวจและเปลี่ยนคีย์สำรอง' : 'ตรวจและเพิ่มคีย์สำรอง'}
      </button>
    </form>
  )
}
