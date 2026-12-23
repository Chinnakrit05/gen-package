import { useRef, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { canManageAdminAi, type AdminAiCheck, type AdminAiCheckStatus } from '../../../shared/contracts/admin'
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
  invalid_key: 'Anthropic ปฏิเสธ API key กรุณาตรวจว่าคีย์ยังใช้งานอยู่',
  permission_denied: 'API key ไม่มีสิทธิ์เรียกใช้งานนี้',
  model_unavailable: 'Anthropic ไม่พบโมเดลที่ตั้งไว้ หรือคีย์นี้เข้าถึงโมเดลไม่ได้',
  rate_limited: 'Anthropic จำกัดการเรียกชั่วคราว กรุณารอสักครู่แล้วตรวจอีกครั้ง',
  billing_limit: 'เครดิตหรือวงเงินของบัญชี Anthropic อาจไม่เพียงพอ',
  request_rejected: 'Anthropic ปฏิเสธคำขอทดสอบ กรุณาตรวจการตั้งค่าโมเดล',
  provider_unavailable: 'เชื่อมต่อ Anthropic ไม่สำเร็จ กรุณาลองใหม่',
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
      <button className="studio-button" type="button" disabled={check.isPending} onClick={() => check.mutate()}>
        {check.isPending ? 'กำลังตรวจสอบ…' : 'ตรวจคีย์หลัก'}
      </button>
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

  const update = async (token: string | null) => {
    if (!ready || writing.current || check.isPending) return
    writing.current = true
    setBusy(true)
    setError('')
    setNotice('')
    check.reset()
    try {
      const accessToken = session.getAccessToken()
      if (token === null) {
        await removeAdminAiFallback(session.apiBaseUrl, accessToken, ready.revision)
        setNotice('ลบคีย์สำรองแล้ว')
      } else {
        await saveAdminAiFallback(session.apiBaseUrl, accessToken, ready.revision, token)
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

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (writing.current || check.isPending) return
    const form = event.currentTarget
    const token = String(new FormData(form).get('token') ?? '').trim()
    form.reset()
    if (token) void update(token)
  }

  return (
    <section className="marketplace-card">
      <h2>คีย์สำรอง</h2>
      <p className="marketplace-muted">ใช้เมื่อคีย์หลักไม่มี ถูกปฏิเสธ หรือมีปัญหาเรื่องเครดิตและวงเงิน</p>
      <QueryState query={state} />
      {state.isSuccess && !state.data.storageEnabled && <p>เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าที่เก็บคีย์สำรอง</p>}
      {ready && <>
        <p>{ready.configured ? 'ตั้งคีย์สำรองแล้ว' : 'ยังไม่มีคีย์สำรอง'}{ready.updatedAt && <> · อัปเดตล่าสุด <time dateTime={ready.updatedAt}>{new Date(ready.updatedAt).toLocaleString('th-TH')}</time></>}</p>
        <form className="commerce-form" autoComplete="off" onSubmit={save}>
          <label>{ready.configured ? 'API key สำรองใหม่' : 'API key สำรอง'}
            <input name="token" type="password" placeholder="sk-ant-api…" autoComplete="off" maxLength={512} required disabled={busy || check.isPending || confirmRemove} />
          </label>
          <button type="submit" className="studio-button" disabled={busy || check.isPending || confirmRemove}>
            {busy ? 'กำลังดำเนินการ…' : ready.configured ? 'ตรวจและเปลี่ยนคีย์สำรอง' : 'ตรวจและเพิ่มคีย์สำรอง'}
          </button>
        </form>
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
