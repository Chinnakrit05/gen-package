import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, CircleCheck, Plus, Share, X } from 'lucide-react'
import { useT } from '../../i18n'
import './export-modal.css'

// หน้าส่งออกไฟล์ V2 เป็น modal กลางจอ (ดีไซน์ผู้ใช้ 11 ธ.ค. 2026): ซ้าย = พรีวิว 3D ของงาน · ขวา = ตั้งค่า
// ชื่อชิ้นงาน · ประเภทไฟล์ (ดรอปดาวน์ badge+ชื่อ+คำอธิบาย, "แนะนำ") · ความละเอียด DPI · การตั้งค่าขั้นสูง (เส้นบอกขนาด/ระยะตัดตก)
// · รายละเอียดการผลิต (จำนวน · ระยะห่างระหว่างชิ้น · ขนาดแผ่นพิมพ์ + กำหนดขนาดเอง มม./ซม./นิ้ว · วัสดุ) · แบบจำลองการพิมพ์ · ปุ่มส่งออก
export interface ExportFormatOption {
  id: string
  badge: string
  name: string
  desc: string
  recommended?: boolean
  lock?: ReactNode // ป้ายราคา/Pro จาก App (cloud)
  run(): Promise<boolean> | void // true = สร้างไฟล์จริง (toast เสร็จสิ้น)
}
export interface SheetOption { id: string; label: string; recommended?: boolean }
type Unit = 'mm' | 'cm' | 'in'
const UNIT_MM: Record<Unit, number> = { mm: 1, cm: 10, in: 25.4 }
const TOAST_MIN_LOADING_MS = 900

export function ExportModal({
  preview, dielinePreview, name, onRename, formats, defaultFormat, dpi, showDims, onShowDims, showBleed, onShowBleed, production, warnings, backup, disabled, onClose,
}: {
  preview: ReactNode
  dielinePreview?: ReactNode // แบบพิมพ์ 2D (ดูอย่างเดียว) — สลับกับโมเดล 3D ด้วยปุ่มบนพรีวิว
  name: string
  onRename(name: string): void
  formats: ExportFormatOption[]
  defaultFormat: string
  dpi?: ReactNode // แถว DPI (ช่องกรอกของ App)
  showDims?: boolean
  onShowDims?(v: boolean): void
  showBleed?: boolean
  onShowBleed?(v: boolean): void
  production?: {
    qty: number
    onQty(n: number): void
    gutter: number
    onGutter(n: number): void
    gutterRange?: [number, number] // ไม่ใส่ = 0–30
    sheets: SheetOption[]
    sheetId: string
    onSheet(id: string): void
    custom: { w: number; h: number }
    onCustom(s: { w: number; h: number }): void
    customRange?: [number, number] // ไม่ใส่ = 50–2000
    material: string
    materialLabel?: string // ไม่ใส่ = "วัสดุ"
    diagram: ReactNode
    perSheet: number
    sheetsNeeded: number
  }
  warnings?: ReactNode
  backup?: ReactNode
  disabled?: boolean
  onClose(): void
}) {
  const t = useT()
  const [formatId, setFormatId] = useState(defaultFormat)
  const [view, setView] = useState<'print' | '3d'>('3d') // พรีวิวซ้าย: โมเดล 3D (ค่าเริ่มต้น) หรือแบบพิมพ์ 2D (ดีไซน์ผู้ใช้ 11 ธ.ค. 2026)
  const [advanced, setAdvanced] = useState(false)
  const [unit, setUnit] = useState<Unit>('mm')
  const [draftName, setDraftName] = useState<string | null>(null)
  // toast กลางบนระหว่างสร้างไฟล์ (ดีไซน์ผู้ใช้ 11 ธ.ค. 2026): กำลังโหลด (แถบเขียววิ่ง) → ✓ เสร็จสิ้น ค้าง ~1.2 วิ แล้วจางหาย
  const [toast, setToast] = useState<'loading' | 'done' | 'out' | null>(null)
  const toastTimers = useRef<number[]>([])
  useEffect(() => () => toastTimers.current.forEach((id) => window.clearTimeout(id)), [])
  const runExport = async () => {
    if (toast === 'loading') return
    toastTimers.current.forEach((id) => window.clearTimeout(id))
    toastTimers.current = []
    setToast('loading')
    const started = performance.now()
    let ok = false
    try { ok = (await format.run()) !== false } catch { ok = false }
    if (!ok) { setToast(null); return }
    // ไฟล์ที่สร้างเร็ว (ใบสเปก/DXF) ยังเห็นแถบกำลังโหลดอย่างน้อย TOAST_MIN_LOADING_MS ก่อนขึ้นเสร็จสิ้น
    const wait = TOAST_MIN_LOADING_MS - (performance.now() - started)
    if (wait > 0) await new Promise((r) => { toastTimers.current.push(window.setTimeout(r, wait)) })
    setToast('done')
    toastTimers.current.push(window.setTimeout(() => setToast('out'), 1200), window.setTimeout(() => setToast(null), 1450))
  }
  const closeRef = useRef<HTMLButtonElement>(null)
  const format = formats.find((f) => f.id === formatId) ?? formats[0]

  // onClose จาก App เป็นฟังก์ชันใหม่ทุก render — เก็บใน ref; โฟกัสปุ่มปิดครั้งเดียวตอนเปิด
  // (เดิมผูก effect กับ onClose → ทุกครั้งที่พิมพ์ในช่อง โฟกัสเด้งไปปุ่ม ✕ ตัวถัดไปหาย และ Enter = กดปิด — ผู้ใช้แจ้ง 11 ธ.ค. 2026)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const commitName = () => {
    if (draftName === null) return
    const n = draftName.trim().slice(0, 60)
    setDraftName(null)
    if (n && n !== name) onRename(n)
  }
  const num = (v: number, set: (n: number) => void, label: string, unitLabel: string, opts: { min: number; max: number; step?: number }) => (
    <span className="v2x-num">
      <NumInput value={v} onCommit={set} label={label} disabled={disabled} {...opts} />
      <span>{unitLabel}</span>
    </span>
  )
  const unitLabel = (u: Unit) => (u === 'mm' ? t('มม.', 'mm') : u === 'cm' ? t('ซม.', 'cm') : t('นิ้ว', 'in'))
  const toUnit = (mm: number) => Math.round((mm / UNIT_MM[unit]) * 10) / 10

  return (
    <div className="v2x-overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="v2x-modal" role="dialog" aria-modal="true" aria-label={t('ส่งออกไฟล์', 'Export files')}>
        <div className="v2x-preview">
          {dielinePreview && <div className="v2x-view-switch" role="tablist" aria-label={t('มุมมองพรีวิว', 'Preview view')}>
            <button type="button" role="tab" aria-selected={view === 'print'} onClick={() => setView('print')}>{t('แบบพิมพ์', 'Print layout')}</button>
            <button type="button" role="tab" aria-selected={view === '3d'} onClick={() => setView('3d')}>{t('โมเดล 3D', '3D model')}</button>
          </div>}
          {view === 'print' && dielinePreview ? <div className="v2x-dieline">{dielinePreview}</div> : <div className="viewer-3d">{preview}</div>}
        </div>
        <div className="v2x-side">
          <div className="v2x-head">
            <h2>{t('ส่งออกไฟล์', 'Export files')}</h2>
            <button ref={closeRef} type="button" className="v2x-close" aria-label={t('ปิด', 'Close')} onClick={onClose}><X size={20} /></button>
          </div>
          <div className="v2x-body">
            <label className="v2x-field">
              <span>{t('ชื่อชิ้นงาน', 'Project name')}</span>
              <input className="v2x-in" value={draftName ?? name} maxLength={60} disabled={disabled}
                onChange={(e) => setDraftName(e.target.value)} onBlur={commitName}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitName() } else if (e.key === 'Escape') { e.preventDefault(); setDraftName(null) } }} />
            </label>

            <div className="v2x-field">
              <span>{t('ประเภทไฟล์', 'File type')}</span>
              <Dropdown label={t('ประเภทไฟล์', 'File type')} disabled={disabled}
                current={<><b className="v2x-badge">{format.badge}</b>{format.name}</>}
                options={formats.map((f) => ({
                  id: f.id,
                  selected: f.id === format.id,
                  className: f.desc.includes('\n') ? 'v2x-fmt-row two' : 'v2x-fmt-row', // คำอธิบายสองบรรทัด 306×71 · บรรทัดเดียว 306×56 (ดีไซน์ผู้ใช้ 11 ธ.ค. 2026)
                  node: <span className="v2x-fmt"><b className="v2x-badge">{f.badge}</b><span><strong>{f.name}</strong><small>{f.desc}</small></span>{f.recommended && <em className="v2x-pill">{t('แนะนำ', 'Recommended')}</em>}</span>,
                }))}
                onPick={setFormatId} />
            </div>

            {dpi && <div className="v2x-row">{dpi}</div>}

            {(onShowDims || onShowBleed) && <div className="v2x-adv">
              <button type="button" className="v2x-adv-head" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
                {t('การตั้งค่าขั้นสูง', 'Advanced settings')}<ChevronDown size={18} aria-hidden="true" />
              </button>
              {advanced && <div className="v2x-adv-body">
                {onShowDims && <Toggle label={t('แสดงเส้นบอกขนาดทั้งหมด', 'Show all dimension lines')} value={!!showDims} onChange={onShowDims} />}
                {onShowBleed && <Toggle label={t('แสดงระยะตัดตก', 'Show bleed area')} value={!!showBleed} onChange={onShowBleed} />}
                {backup}
              </div>}
            </div>}

            {production && <>
              <hr className="v2x-sep" />
              <h3>{t('รายละเอียดการผลิต', 'Production details')}</h3>
              <div className="v2x-row"><span>{t('จำนวนที่สั่งผลิต', 'Order quantity')}</span>{num(production.qty, production.onQty, t('จำนวนที่สั่งผลิต', 'Order quantity'), t('ชิ้น', 'pcs'), { min: 1, max: 9_999_999 })}</div>
              <div className="v2x-row"><span>{t('ระยะห่างระหว่างชิ้น', 'Gap between pieces')}</span>{num(production.gutter, production.onGutter, t('ระยะห่างระหว่างชิ้น (มม.)', 'Gap between pieces (mm)'), t('มม.', 'mm'), { min: production.gutterRange?.[0] ?? 0, max: production.gutterRange?.[1] ?? 30, step: 0.5 })}</div>
              <div className="v2x-field">
                <span>{t('ขนาดแผ่นพิมพ์', 'Press sheet size')}</span>
                <Dropdown label={t('ขนาดแผ่นพิมพ์', 'Press sheet size')} disabled={disabled}
                  current={production.sheetId === 'custom' ? `${toUnit(production.custom.w)} x ${toUnit(production.custom.h)} ${unitLabel(unit)}` : production.sheets.find((s) => s.id === production.sheetId)?.label}
                  options={[
                    ...production.sheets.map((s) => ({ id: s.id, selected: s.id === production.sheetId, node: <span className="v2x-sheet">{s.label}{s.recommended && <em className="v2x-pill">{t('แนะนำ', 'Recommended')}</em>}</span> })),
                    { id: 'custom', selected: production.sheetId === 'custom', node: <span className="v2x-sheet">{t('กำหนดขนาดเอง', 'Custom size')}<Plus size={18} aria-hidden="true" /></span> },
                  ]}
                  onPick={production.onSheet} />
              </div>
              {production.sheetId === 'custom' && <div className="v2x-custom">
                <div className="v2x-row">
                  <span>{t('กำหนดขนาดเอง', 'Custom size')}</span>
                  <Dropdown compact label={t('หน่วย', 'Unit')} disabled={disabled} current={unitLabel(unit)}
                    options={(['mm', 'cm', 'in'] as Unit[]).map((u) => ({ id: u, selected: u === unit, node: unitLabel(u) }))}
                    onPick={(u) => setUnit(u as Unit)} />
                </div>
                <div className="v2x-row v2x-wh">
                  <span>{t('กว้าง', 'Width')}</span>
                  {num(toUnit(production.custom.w), (v) => production.onCustom({ ...production.custom, w: Math.round(v * UNIT_MM[unit]) }), t('ความกว้างแผ่น', 'Sheet width'), '', { min: toUnit(production.customRange?.[0] ?? 50), max: toUnit(production.customRange?.[1] ?? 2000), step: unit === 'mm' ? 1 : 0.1 })}
                  <span>{t('สูง', 'Height')}</span>
                  {num(toUnit(production.custom.h), (v) => production.onCustom({ ...production.custom, h: Math.round(v * UNIT_MM[unit]) }), t('ความสูงแผ่น', 'Sheet height'), '', { min: toUnit(production.customRange?.[0] ?? 50), max: toUnit(production.customRange?.[1] ?? 2000), step: unit === 'mm' ? 1 : 0.1 })}
                </div>
              </div>}
              <div className="v2x-row v2x-mat"><span>{production.materialLabel ?? t('วัสดุ', 'Material')}</span><span>{production.material}</span></div>
              <section className="v2x-sim">
                <h3>{t('แบบจำลองการพิมพ์', 'Print layout preview')}</h3>
                <div className="v2x-diagram">{production.diagram}</div>
                <dl>
                  <div><dt>{t('จำนวนที่ต้องการสั่งผลิต', 'Order quantity')}</dt><dd>{production.qty.toLocaleString()}</dd></div>
                  <div><dt>{t('จำนวน/แผ่น', 'Pieces per sheet')}</dt><dd>{production.perSheet.toLocaleString()}</dd></div>
                  <div className="v2x-total"><dt>{t('ใช้แผ่นพิมพ์ทั้งหมด', 'Sheets needed')}</dt><dd>{production.perSheet > 0 ? production.sheetsNeeded.toLocaleString() : '–'} {t('แผ่น', 'sheets')}</dd></div>
                </dl>
              </section>
            </>}
            {warnings}
          </div>
          <div className="v2x-foot">
            <button type="button" className="v2x-go" disabled={disabled || toast === 'loading'} onClick={() => void runExport()}>
              {t('ส่งออก', 'Export')} <Share size={18} absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />{format.lock}
            </button>
          </div>
        </div>
      </div>
      {toast && (
        <div className={`v2x-toast ${toast}`} role="status" aria-live="polite">
          <span className="v2x-toast-label loading">{t('กำลังโหลด', 'Loading')}</span>
          <span className="v2x-toast-label done"><CircleCheck size={22} strokeWidth={1.6} aria-hidden="true" />{t('เสร็จสิ้น', 'Done')}</span>
          <span className="v2x-toast-bar" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}

// ช่องตัวเลข: พิมพ์อิสระ (ลบจนว่าง/พิมพ์ค่าระหว่างทางได้) แล้วค่อยตรวจช่วงตอน Enter/ออกจากช่อง · Esc คืนค่าเดิม
// · ลูกศรขึ้น-ลง ทีละ step (Shift ×10) — เดิมบีบค่าทุกตัวอักษร พิมพ์ 300 ในช่องต่ำสุด 50 ไม่ได้
function NumInput({ value, onCommit, label, disabled, min, max, step = 1 }: { value: number; onCommit(n: number): void; label: string; disabled?: boolean; min: number; max: number; step?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const clampN = (n: number) => Math.min(max, Math.max(min, n))
  const commit = () => {
    if (draft === null) return
    const n = Number(draft.replace(',', '.'))
    setDraft(null)
    if (draft.trim() !== '' && Number.isFinite(n)) onCommit(clampN(n))
  }
  return (
    <input type="text" inputMode="decimal" value={draft ?? String(value)} aria-label={label} disabled={disabled}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit() }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null) }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const base = draft !== null && Number.isFinite(Number(draft)) && draft.trim() !== '' ? Number(draft) : value
          setDraft(null)
          onCommit(clampN(Math.round((base + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)) * 100) / 100))
        }
      }} />
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <div className="v2x-row">
      <span>{label}</span>
      <button type="button" role="switch" className="v2x-switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)}><span /></button>
    </div>
  )
}

// ดรอปดาวน์แบบการ์ดลอย (ปุ่มเต็มกว้าง + รายการ) — ปิดเมื่อคลิกนอก/Esc
function Dropdown({ label, current, options, onPick, disabled, compact }: {
  compact?: boolean // แบบข้อความ+ลูกศร ไม่มีพื้น การ์ดรายการแคบชิดขวา (หน่วยขนาดแผ่น)
  label: string
  current: ReactNode
  options: { id: string; selected: boolean; node: ReactNode; className?: string }[]
  onPick(id: string): void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false) } }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true) }
  }, [open])
  return (
    <div className={`v2x-dd${compact ? ' compact' : ''}`} ref={wrap}>
      <button type="button" className="v2x-dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        <span>{current}</span><ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && <ul className="v2x-dd-list" role="listbox" aria-label={label}>
        {options.map((o) => (
          <li key={o.id} role="option" aria-selected={o.selected}>
            <button type="button" className={o.className} onClick={() => { onPick(o.id); setOpen(false) }}>{o.node}</button>
          </li>
        ))}
      </ul>}
    </div>
  )
}
