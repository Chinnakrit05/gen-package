// Copilot: แผง AI ด้านขวาแบบคุยต่อเนื่อง (แทน popover "สั่ง AI" เดิม) — สองโหมดในช่องเดียว
//   spec    = เลือกแบบกล่อง/วัสดุ/ขนาดจากคำสั่ง (legacy /api/box-spec หรือ cloud requestAiSpec) ใช้ได้ทุกที่
//   artwork = ออกแบบหน้าตาบน template ปัจจุบัน (src/core/aiArtwork + /api/ai-artwork) — local dev ก่อน (cloud ยังไม่มี)
// ผลลัพธ์ทุกแบบถูก "วางลงงานทันที" (undo ได้) แล้วโชว์เป็นการ์ดในบทสนทนา; ผล artwork เก็บเป็น snapshot ให้เปิดดู/สลับบนเวที 3D
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ChevronLeft, ChevronRight, History, Image as ImageIcon, MoreVertical, Stamp } from 'lucide-react'
import { AI_MODEL_CHOICES, aiModelLabel, isAiModelChoice, type AiModelChoice, type AiUsageReport } from '../../shared/contracts/aiModels'
import { requestArtworkPlan, requestBoxSpec, type AiBoxSpec, type ArtworkImageInput, type ArtworkRequestInput, type CurrentSpec } from '../core/ai'
import { approxThb, formatUsd, modelPriceLabel, usageRows } from '../core/aiUsage'
import { compileArtworkPlan, labelFrontZone, panelBoxes, parseArtworkPlan, type ArtIssue } from '../core/aiArtwork'
import { loadImageFile, loadTextFont, measureText, type Deco, type FillImage } from '../core/artwork'
import { hexLabelFrontZone, type ArtworkAnchorPanel } from '../core/artworkResize'
import type { Dieline } from '../core/types'
import { useT } from '../i18n'
import { ApiClientError } from '../services/api/client'
import { AiHistoryPanel, type AiHistorySource } from './AiHistoryPanel'
import { toRefImage, type RefImage } from './refImage'
import { imgCreditCoin } from './editor-v2/assets'

export type CopilotMode = 'spec' | 'artwork'

export interface AiArtworkResult {
  decos: Deco[]
  fillColor: string | null
  fillImage: FillImage | null
  mode: 'replace' | 'append'
  explanation: string
  warnings: ArtIssue[]
  // ช่วงพัฒนา: รุ่นที่ตอบ + โทเคน/ค่าใช้จ่าย + เวลา ให้เวที 3D เทียบแบบจากหลายรุ่นได้
  model?: string
  usage?: AiUsageReport | null
  seconds?: number
}

// บริบทของโหมด artwork — App ส่งมาเมื่อใช้ได้ (local); null = ยังไม่เปิดบน cloud
export interface CopilotArtworkContext {
  dieline: Dieline
  kind: 'box' | 'vessel' | 'pouch'
  template: string
  materialId: string
  box: { W: number; D: number; H: number }
  anchorRegions?: readonly ArtworkAnchorPanel[]
  hexFaceWidth?: number
  fillColor: string | null
  existingCount: number
  onApply: (result: AiArtworkResult) => void
  request?: typeof requestArtworkPlan
  // cloud: รูปต้องเป็น PNG/JPEG (asset) — แปลงรูป SVG ของ AI ก่อนวางลงงาน (rasterizeArtworkImages) และไม่รับโลโก้ SVG
  prepareImages?: (
    images: { decos: Deco[]; fillImage: FillImage | null; fillColor: string | null },
    sheet: { w: number; h: number },
  ) => Promise<{ decos: Deco[]; fillImage: FillImage | null; dropped: number }>
}

// โหมด "โครงกล่องจากคำสั่ง" ปิดไว้พร้อมป้าย Coming soon (ตัดสินใจ 22 ต.ค. 2026) จนกว่า AI ประกอบโครงกล่องเอง (ภาษาแผง) จะพร้อม —
// แผงเปิดมาที่โหมดออกแบบหน้าตาเสมอ; โค้ดโหมด spec ยังอยู่ครบ เปิดคืนได้ด้วยการตั้งค่านี้เป็น false
export const SPEC_MODE_COMING_SOON = true

// prompt ที่ส่ง AI เป็นไทยเสมอ (system prompt ฝั่ง server เป็นไทย) — แปลเฉพาะป้ายบนปุ่ม
export const QUICK_ADJUSTS = [
  { label: 'หรูขึ้น', labelEn: 'More premium', prompt: 'ปรับให้ดูหรูพรีเมียมขึ้น' },
  { label: 'ถูกลง', labelEn: 'Cheaper', prompt: 'ปรับให้ต้นทุนถูกลง' },
  { label: 'โชว์ของข้างใน', labelEn: 'Show the product', prompt: 'อยากให้มองเห็นสินค้าข้างในกล่อง' },
  { label: 'แข็งแรงส่งไปรษณีย์', labelEn: 'Sturdy for shipping', prompt: 'ต้องส่งไปรษณีย์ ให้ทนแรงกระแทก' },
]
const STYLE_CHIPS: [string, string][] = [['สดใส', 'bright'], ['อบอุ่น', 'warm'], ['เรียบง่าย', 'minimal'], ['พรีเมียม', 'premium'], ['ธรรมชาติ', 'natural']]
// แผง Copilot แบบแถบซ้าย (V2): ระดับงาน Basic/Quality/Detailed = รุ่น AI (โชว์เมื่อเลือกรุ่นได้ — production ปิด)
const QUALITY_TIERS: { label: string; model: AiModelChoice }[] = [
  { label: 'Basic', model: 'claude-haiku-5-5' },
  { label: 'Quality', model: 'claude-sonnet-5-5' },
  { label: 'Detailed', model: 'claude-opus-5-5' },
]
const MAX_REFS = 3
// ลำดับงานของ AI ออกแบบหน้าตา ตามเวลาที่ผ่านไป (โดยประมาณ — server ไม่ได้สตรีมความคืบหน้า)
const ART_PHASES: { at: number; th: string; en: string }[] = [
  { at: 0, th: 'อ่านโจทย์และรูปอ้างอิง', en: 'Reading the brief and references' },
  { at: 20, th: 'วางหน้ากล่อง: แบรนด์ สโลแกน โลโก้', en: 'Laying out the front panel' },
  { at: 50, th: 'วาดภาพหลักและลายประดับ', en: 'Drawing the hero art' },
  { at: 95, th: 'ข้อมูลด้านหลังและด้านข้าง', en: 'Back and side information' },
  { at: 140, th: 'ตรวจระยะขอบและวางลงแผ่นคลี่', en: 'Checking margins and placing on the sheet' },
]
const ART_EXPECTED_S = 160
// รุ่นที่เลือกล่าสุด (จำต่อเบราว์เซอร์ — เปิดแผงใหม่ไม่ต้องเลือกซ้ำ); ยังไม่เคยเลือก/อ่านไม่ได้ (โหมดส่วนตัว) = Basic (Haiku)
// — ค่าเริ่มต้น Basic ตามที่ผู้ใช้ขอ 8 ธ.ค. 2026 (เดิม Opus)
const MODEL_KEY = 'packit-ai-model'
const DEFAULT_MODEL_CHOICE: AiModelChoice = 'claude-haiku-5-5'
function loadModelChoice(): AiModelChoice {
  try {
    const v = localStorage.getItem(MODEL_KEY)
    return isAiModelChoice(v) ? v : DEFAULT_MODEL_CHOICE
  } catch {
    return DEFAULT_MODEL_CHOICE
  }
}

type Msg =
  | { id: string; role: 'user'; text: string; mode: CopilotMode; images: RefImage[]; logo: RefImage | null }
  | { id: string; role: 'ai'; kind: 'spec'; spec: AiBoxSpec; label: string }
  | { id: string; role: 'ai'; kind: 'artwork'; snapshotId: string; explanation: string; count: number; warnings: ArtIssue[]; placeholders: string[]; model: string; mock: boolean; usage: AiUsageReport | null; seconds: number }
  | { id: string; role: 'ai'; kind: 'error'; text: string }
  | { id: string; role: 'ai'; kind: 'cancelled' }

export type CopilotJobKind = 'box' | 'vessel' | 'tube' | 'pouch' | 'card' | 'banner' | 'poster' | 'sticker'
export interface CopilotJob { kind: CopilotJobKind; name: string; size: string; material: string }

// ตัวอย่างคำสั่งในแผงทักทาย V2 — กดแล้วเติมลงช่องพิมพ์ (ตัวอย่างกล่องตามดีไซน์ผู้ใช้ 3 ธ.ค. 2026)
function copilotExample(kind: CopilotJobKind, t: (th: string, en: string) => string): string {
  switch (kind) {
    case 'vessel': return t('แบรนด์ ลมหาย น้ำดื่มแร่ธาตุ สไตล์สดชื่นเรียบง่าย โทนสีฟ้าใส', 'Lomhai mineral water — fresh, simple style in clear blue tones')
    case 'tube': return t('แบรนด์ NARA ครีมบำรุงผิวหน้า สไตล์พรีเมียม โทนสีขาวทอง', 'NARA face cream — premium style in white and gold')
    case 'pouch': return t('แบรนด์ ดอยบน กาแฟคั่วบด สไตล์ธรรมชาติ โทนสีน้ำตาลคราฟท์', 'Doi Bon ground coffee — natural style in kraft brown tones')
    case 'card': return t('นามบัตรร้านกาแฟ Slow Bar สไตล์มินิมอล โทนสีครีม', 'Business card for Slow Bar café — minimal style in cream tones')
    case 'banner': return t('แบนเนอร์โปรโมชันร้านกาแฟ Slow Bar ลด 20% สไตล์สดใส โทนสีส้มครีม', 'Promo banner for Slow Bar café, 20% off — bright style in orange and cream')
    case 'poster': return t('โปสเตอร์งานคอนเสิร์ตดนตรีในสวน Garden Live สไตล์วินเทจ โทนสีเขียวเหลือง', 'Poster for the Garden Live outdoor concert — vintage style in green and yellow')
    case 'sticker': return t('สติกเกอร์โลโก้ร้านขนม Honey Crumb สไตล์น่ารัก โทนสีพาสเทล', 'Logo sticker for Honey Crumb bakery — cute style in pastel tones')
    default: return t('แบรนด์ HWH กล่องใส่เสื้อผ้า สไตล์อบอุ่นมินิมอล โทนสีน้ำเงินทะเล เหมาะกับทุกวัย', 'HWH clothing box — warm minimal style in sea-blue tones for all ages')
  }
}

export interface CopilotDrawerProps {
  open: boolean
  onClose: () => void
  current: CurrentSpec
  hasDesign: boolean
  onApplySpec: (spec: AiBoxSpec, label: string) => void
  requestSpec?: typeof requestBoxSpec
  historySource?: AiHistorySource
  artwork: CopilotArtworkContext | null
  // snapshot id ที่ App สร้างหลัง onApply (ใช้ผูกการ์ดกับเวที)
  lastSnapshotId: string | null
  onOpenStage: () => void
  onLoadingChange: (loading: boolean) => void
  allowApiKey?: boolean
  credits?: number | null
  blockedReason?: string
  onBlocked?: () => void
  onError?: (code: string, message: string) => void
  // ช่วงพัฒนา: โชว์ตัวเลือกรุ่น AI (Opus/Sonnet/Haiku) + โทเคน/ค่าใช้จ่ายจริงหลังทำเสร็จ — cloud ตาม Entitlements.aiModelChoice
  modelChoice?: boolean
  // 'drawer' = แผงขวาเดิม (V1); 'panel' = แผงในแถบซ้ายของ V2 ตามดีไซน์ผู้ใช้ 3 ธ.ค. 2026
  variant?: 'drawer' | 'panel'
  /** สรุปงานปัจจุบันเป็นชื่อที่คนอ่าน (แผง V2 ทักทาย: ชื่อบรรจุภัณฑ์/ขนาด/วัสดุ + ตัวอย่างคำสั่งตามชนิดงาน) */
  job?: CopilotJob
}

let seq = 0
const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`

// ช่องที่ AI เว้นไว้ให้กรอก เช่น "[กรอกที่อยู่]" — ดึงจากข้อความทุกชิ้นมาเตือน
export function placeholderFields(decos: Deco[]): string[] {
  const out = new Set<string>()
  for (const d of decos) {
    if (d.type !== 'text') continue
    for (const m of d.text.matchAll(/\[([^\]\n]{1,30})\]/g)) out.add(m[1].trim())
  }
  return [...out].slice(0, 8)
}

export function CopilotDrawer({
  open,
  onClose,
  current,
  hasDesign,
  onApplySpec,
  requestSpec = requestBoxSpec,
  historySource,
  artwork,
  lastSnapshotId,
  onOpenStage,
  onLoadingChange,
  allowApiKey = false,
  credits,
  blockedReason,
  onBlocked,
  onError,
  modelChoice = false,
  variant = 'drawer',
  job,
}: CopilotDrawerProps) {
  const t = useT()
  const [historyOpen, setHistoryOpen] = useState(false)
  const showHistory = historyOpen && !!historySource
  const [mode, setMode] = useState<CopilotMode>(SPEC_MODE_COMING_SOON || (artwork && hasDesign) ? 'artwork' : 'spec')
  const [text, setText] = useState('')
  const [refs, setRefs] = useState<RefImage[]>([])
  const [logo, setLogo] = useState<{ ref: RefImage; asset: { src: string; aspect: number } } | null>(null)
  const [artMode, setArtMode] = useState<'replace' | 'append'>('replace')
  const [aiModel, setAiModel] = useState<AiModelChoice>(loadModelChoice)
  const [apiKey, setApiKey] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // แผง V2: ยืนยันงานก่อน (การ์ด "ออกแบบแพคเกจบนพื้นที่นี้" + ชื่อ/ขนาด/วัสดุ) แล้วค่อยทักทาย+ตัวอย่างคำสั่ง — จำตามชนิด/แบบของงาน (ผู้ใช้ขอ 4 ธ.ค. 2026)
  const [confirmedJob, setConfirmedJob] = useState<string | null>(null)
  // ไม่กดการ์ดแต่พิมพ์/ส่งคำสั่งเลย = ยอมรับงาน (บรรจุภัณฑ์/ขนาดนี้) เหมือนกดการ์ด (ผู้ใช้ขอ 4 ธ.ค. 2026)
  const jobKeyOf = (j: CopilotJob | undefined) => (j ? `${j.kind}|${j.name}` : '')
  const acceptJob = () => { if (job) setConfirmedJob(jobKeyOf(job)) }
  const [scopeOpen, setScopeOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [busy, setBusy] = useState<{ mode: CopilotMode; startedAt: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const abortRef = useRef<AbortController | null>(null)
  const refInput = useRef<HTMLInputElement>(null)
  const logoInput = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // นาฬิกาตอนรอ AI
  useEffect(() => {
    if (!busy) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [busy])

  // เลื่อนบทสนทนาลงล่างเมื่อมีข้อความใหม่
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy, showHistory])

  useEffect(() => {
    if (open) textRef.current?.focus()
  }, [open])

  const push = (m: Msg) => setMessages((ms) => [...ms, m])
  const pickModel = (id: AiModelChoice) => {
    setAiModel(id)
    try {
      localStorage.setItem(MODEL_KEY, id)
    } catch {
      // เก็บไม่ได้ (โหมดส่วนตัว) ก็ใช้ได้ในแท็บนี้
    }
  }
  const setLoading = (v: boolean) => {
    onLoadingChange(v)
  }

  const pickRefs = async (files: FileList | null) => {
    if (!files?.length) return
    try {
      const picked: RefImage[] = []
      for (const f of Array.from(files).slice(0, MAX_REFS - refs.length)) picked.push(await toRefImage(f))
      setRefs((r) => [...r, ...picked].slice(0, MAX_REFS))
    } catch {
      push({ id: nextId(), role: 'ai', kind: 'error', text: t('อ่านไฟล์รูปไม่ได้ — รองรับ JPG / PNG / WebP', 'Could not read the image — JPG / PNG / WebP only') })
    } finally {
      if (refInput.current) refInput.current.value = ''
    }
  }

  const pickLogo = async (file: File | undefined) => {
    if (!file) return
    if (artwork?.prepareImages && (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name))) {
      push({ id: nextId(), role: 'ai', kind: 'error', text: t('Cloud ยังไม่รองรับ SVG ที่นำเข้า กรุณาแปลงเป็น PNG หรือ JPG ก่อน', 'Cloud does not take imported SVG yet — convert it to PNG or JPG first') })
      if (logoInput.current) logoInput.current.value = ''
      return
    }
    try {
      const [ref, asset] = await Promise.all([toRefImage(file), loadImageFile(file)])
      setLogo({ ref, asset })
    } catch {
      push({ id: nextId(), role: 'ai', kind: 'error', text: t('อ่านไฟล์โลโก้ไม่ได้ — รองรับ PNG / JPG / SVG', 'Could not read the logo — PNG / JPG / SVG only') })
    } finally {
      if (logoInput.current) logoInput.current.value = ''
    }
  }

  const runSpec = async (prompt: string, withCurrent: boolean, label: string) => {
    const spec = await requestSpec(prompt, withCurrent ? current : undefined, refs[0]?.base64, allowApiKey && apiKey.trim() ? apiKey.trim() : undefined)
    onApplySpec(spec, label)
    push({ id: nextId(), role: 'ai', kind: 'spec', spec, label })
  }

  const runArtwork = async (prompt: string, signal: AbortSignal, startedAt: number) => {
    if (!artwork) throw new Error(t('ยังไม่มีแบบให้ออกแบบหน้าตา', 'There is no design to decorate yet'))
    const panels = panelBoxes(artwork.dieline)
    const images: ArtworkImageInput[] = [
      ...refs.map((r) => ({ data: r.base64, mediaType: 'image/jpeg', role: 'reference' as const, note: r.name })),
      ...(logo ? [{ data: logo.ref.base64, mediaType: 'image/jpeg', role: 'logo' as const, assetId: 'logo', note: logo.ref.name }] : []),
    ]
    // ส่งช่วงด้านหน้าที่อ่านได้ตรงให้ AI และใช้จำกัดความกว้างชื่อแบรนด์/โลโก้ตอน compile
    const front = artwork.hexFaceWidth !== undefined
      ? hexLabelFrontZone(panels, artwork.hexFaceWidth)
      : artwork.kind === 'vessel' ? labelFrontZone(panels, artwork.box.W, artwork.dieline.frontX) : null
    const input: ArtworkRequestInput = {
      prompt,
      kind: artwork.kind,
      template: artwork.template,
      materialId: artwork.materialId,
      box: artwork.box,
      sheet: { w: artwork.dieline.width, h: artwork.dieline.height },
      panels,
      fillColor: artwork.fillColor,
      existing: artMode === 'replace' ? 0 : artwork.existingCount,
      images,
      ...(front ? { front } : {}),
      ...(modelChoice ? { model: aiModel } : {}),
    }
    const request = artwork.request ?? requestArtworkPlan
    const res = await request(input, allowApiKey && apiKey.trim() ? apiKey.trim() : undefined, signal)
    const parsed = parseArtworkPlan(res.plan)
    if (!parsed.ok) throw new Error(res.issues[0]?.message ?? t('AI ยังออกแบบไม่สำเร็จ ลองใหม่อีกครั้ง', 'The AI could not finish the design, please retry'))
    // วัดความกว้างข้อความด้วยฟอนต์จริง — ฟอนต์ที่ AI เลือก (Kanit/Prompt …) อาจยังไม่โหลด วัดตอนนั้นจะได้ค่าของฟอนต์สำรอง
    await Promise.all(parsed.plan.elements.filter((el) => el.type === 'text').map((el) => loadTextFont(el.font, el.weight ?? 400, el.text)))
    const compiled = compileArtworkPlan(parsed.plan, panels, {
      measure: (txt, size, font, weight) => measureText(txt, size, font, weight),
      assets: logo ? { logo: logo.asset } : undefined,
      front,
      anchorPanels: artwork.anchorRegions !== undefined || (artwork.kind === 'box' && artwork.template === 'tuck-end'),
      anchorRegions: artwork.anchorRegions,
    })
    if (!compiled.decos.length) throw new Error(t('AI ไม่ได้วางชิ้นงานบนแผงที่พิมพ์ได้เลย ลองใหม่', 'The AI placed nothing on a printable panel, please retry'))
    let { decos, fillImage } = compiled
    let warnings = compiled.warnings
    if (artwork.prepareImages) {
      const prepared = await artwork.prepareImages({ decos, fillImage, fillColor: compiled.fillColor }, { w: artwork.dieline.width, h: artwork.dieline.height })
      ;({ decos, fillImage } = prepared)
      if (prepared.dropped) {
        warnings = [...warnings, { severity: 'warning', code: 'raster-failed', message: t(`แปลงรูป ${prepared.dropped} ชิ้นเป็นภาพสำหรับ cloud ไม่สำเร็จ จึงตัดออก`, `${prepared.dropped} image(s) could not be converted for cloud and were removed`) }]
      }
    }
    const usage = res.usage ?? null
    const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
    artwork.onApply({ decos, fillColor: compiled.fillColor, fillImage, mode: artMode, explanation: parsed.plan.explanation, warnings, model: res.model, usage, seconds })
    push({
      id: nextId(), role: 'ai', kind: 'artwork', snapshotId: '', explanation: parsed.plan.explanation, count: decos.length,
      warnings, placeholders: placeholderFields(decos), model: res.model, mock: res.mock, usage, seconds,
    })
  }

  const send = async (prompt: string, label = prompt.trim(), withCurrent = hasDesign) => {
    const p = prompt.trim()
    if (!p || busy) return
    acceptJob()
    if (blockedReason) {
      onBlocked?.()
      return
    }
    const runMode: CopilotMode = mode === 'artwork' && artwork ? 'artwork' : 'spec'
    if (runMode === 'spec' && SPEC_MODE_COMING_SOON) return
    push({ id: nextId(), role: 'user', text: p, mode: runMode, images: refs, logo: runMode === 'artwork' ? logo?.ref ?? null : null })
    setText('')
    const ac = new AbortController()
    abortRef.current = ac
    const startedAt = Date.now()
    setBusy({ mode: runMode, startedAt })
    setNow(startedAt)
    setLoading(true)
    try {
      if (runMode === 'artwork') await runArtwork(p, ac.signal, startedAt)
      else await runSpec(p, withCurrent, label)
      setRefs([])
    } catch (e) {
      if (ac.signal.aborted) push({ id: nextId(), role: 'ai', kind: 'cancelled' })
      else {
        const message =
          e instanceof ApiClientError && e.code === 'AI_CREDITS_EXHAUSTED'
            ? t('เครดิต AI หมดแล้ว — ดูแพ็กเกจเพื่อเติม', 'AI credits are used up — see plans to top up')
            : e instanceof ApiClientError && e.code === 'NETWORK_ERROR'
              ? t('เชื่อมต่อ server ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', 'Cannot reach the server — check your connection and try again')
              : e instanceof Error ? e.message : t('เกิดข้อผิดพลาด', 'Something went wrong')
        if (e instanceof ApiClientError) onError?.(e.code, message)
        push({ id: nextId(), role: 'ai', kind: 'error', text: message })
      }
    } finally {
      abortRef.current = null
      setBusy(null)
      setLoading(false)
    }
  }

  // ผูกการ์ด artwork ล่าสุดกับ snapshot ที่ App สร้าง (App ตั้ง lastSnapshotId หลัง onApply)
  useEffect(() => {
    if (!lastSnapshotId) return
    setMessages((ms) => {
      const i = [...ms].reverse().findIndex((m) => m.role === 'ai' && m.kind === 'artwork' && !m.snapshotId)
      if (i < 0) return ms
      const idx = ms.length - 1 - i
      const m = ms[idx]
      if (m.role !== 'ai' || m.kind !== 'artwork') return ms
      const next = ms.slice()
      next[idx] = { ...m, snapshotId: lastSnapshotId }
      return next
    })
  }, [lastSnapshotId])

  if (!open) return null

  // แผง Copilot ในแถบซ้าย (V2): หัว ‹ Copilot เครดิต ⋮ · ระดับงาน · หน้าเริ่ม (โหมด) · ชิปสไตล์ · ขอบเขต · ช่องพิมพ์
  function renderPanel() {
    const empty = messages.length === 0 && !busy
    const canAppend = !!artwork && artwork.existingCount > 0
    const showCredits = credits !== undefined && credits !== null
    const jobKey = jobKeyOf(job)
    const jobReady = !!job && artworkOn && (confirmedJob === jobKey || !empty)
    // หน้าเริ่ม (การ์ดโหมด) มีแค่หัวข้อ + การ์ด — ชิปสไตล์/ขอบเขต/ช่องพิมพ์โผล่หลังกด "ออกแบบแพคเกจบนพื้นที่นี้" (ดีไซน์ผู้ใช้ 8 ธ.ค. 2026)
    const startScreen = empty && !(jobReady && job)
    return (
      <section className="copilot copilot-panel" aria-label={t('แผง Copilot AI', 'AI Copilot panel')}>
        <div className="cpp-head">
          <button type="button" className="cpp-icon-btn" aria-label={t('ปิด Copilot', 'Close Copilot')} title={t('ปิด Copilot', 'Close Copilot')} onClick={onClose}><ChevronLeft size={20} aria-hidden="true" /></button>
          <span className="cpp-avatar" aria-hidden="true" />
          <strong className="cpp-title">Copilot</strong>
          <span className="copilot-spacer" />
          {showCredits && <span className="cpp-credits" title={t(`เครดิต AI คงเหลือ ${credits}`, `${credits} AI credits left`)}>{credits}<span className="v2-credit-coin cpp-coin"><img src={imgCreditCoin} alt="" /></span></span>}
          {/* เมนู ⋮ มีแค่ประวัติ AI (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026) — เวที 3D ยังเปิดจากการ์ดผลลัพธ์ */}
          {historySource && <div className="cpp-menu-wrap">
            <button type="button" className="cpp-icon-btn" aria-label={t('เมนู Copilot', 'Copilot menu')} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}><MoreVertical size={20} aria-hidden="true" /></button>
            {menuOpen && (
              <div className="cpp-menu" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false) }}>
                <button type="button" role="menuitem" onClick={() => { setHistoryOpen((v) => !v); setMenuOpen(false) }}><History size={18} aria-hidden="true" />{showHistory ? t('กลับไปแชท', 'Back to chat') : t('ประวัติ AI', 'AI history')}</button>
              </div>
            )}
          </div>}
        </div>
        {modelChoice && artworkOn && (
          <div className="cpp-tiers" role="radiogroup" aria-label={t('ระดับงาน AI', 'AI quality')}>
            {QUALITY_TIERS.map((tier) => (
              <button key={tier.model} type="button" role="radio" aria-checked={aiModel === tier.model} disabled={!!busy}
                title={`${aiModelLabel(tier.model)} · ${modelPriceLabel(tier.model)}`} onClick={() => pickModel(tier.model)}>{tier.label}</button>
            ))}
          </div>
        )}
        {showHistory && <AiHistoryPanel source={historySource} />}
        <div className={`copilot-list cpp-list${startScreen ? ' start' : ''}`} ref={listRef} hidden={showHistory}>
          {jobReady && job && (
            <div className="cpp-greet">
              <p>{t('สวัสดีครับ งานนี้คือ', 'Hi — this job is a')} <strong>{job.name}</strong></p>
              <p>{t('ขนาด', 'Size')} {job.size}</p>
              <p>{t('วัสดุ', 'Material')} {job.material}</p>
              <p>{t('ต้องการให้ช่วยอย่างไรครับ ?', 'How can I help?')}</p>
            </div>
          )}
          {/* ตัวอย่างคำสั่งต่อชนิดงานย้ายไปเป็น placeholder ของช่องพิมพ์ "เช่น …" (ผู้ใช้ขอ 11 ธ.ค. 2026; เดิมเป็นการ์ดในบทสนทนา) */}
          {jobReady && job ? (empty ? null : messageNodes) : empty ? (
            <div className="cpp-empty">
              <h2>{t('เริ่มออกแบบแพคเกจของคุณได้ง่าย ๆ ที่นี่', 'Start designing your package right here')}</h2>
              <div className="cpp-modes" role="radiogroup" aria-label={t('โหมด AI', 'AI mode')}>
                <button type="button" role="radio" aria-checked={mode === 'artwork'} className={`cpp-mode${job ? ' job' : ''}`} disabled={!artwork}
                  title={artwork ? undefined : t('ต้องมีแบบในงานก่อน', 'Needs a design in the job first')}
                  onClick={() => { if (!artwork) return; setMode('artwork'); if (job) setConfirmedJob(jobKey) }}>
                  <strong>{t('ออกแบบแพคเกจบนพื้นที่นี้', 'Design the package on this sheet')}</strong>
                  {job && <small>{job.name}&emsp;{t('ขนาด', 'Size')} {job.size}<br />{t('วัสดุ', 'Material')} {job.material}</small>}
                </button>
                <div className="cpp-mode soon" role="radio" aria-checked={false} aria-disabled="true">
                  <span>{t('สร้างแพคเกจใหม่จากไอเดียของคุณ', 'Create a new package from your idea')}</span>
                  <em>Coming Soon</em>
                </div>
              </div>
            </div>
          ) : messageNodes}
          {busyNode}
        </div>
        {blockedReason && (
          <div className="cp-blocked" role="status" hidden={showHistory}>
            <span>{blockedReason}</span>
            <button type="button" onClick={onBlocked}>{t('ดูแพ็กเกจ', 'See plans')}</button>
          </div>
        )}
        <form className="cpp-composer" hidden={showHistory || startScreen} onSubmit={(e) => { e.preventDefault(); void send(text) }}>
          {(refs.length > 0 || (artworkOn && logo)) && (
            <div className="cp-attach-row">
              {refs.map((r, i) => (
                <span key={i} className="cp-attach">
                  <img src={r.preview} alt={r.name} />
                  <button type="button" aria-label={t('เอารูปออก', 'Remove image')} onClick={() => setRefs((xs) => xs.filter((_, j) => j !== i))}>×</button>
                </span>
              ))}
              {artworkOn && logo && (
                <span className="cp-attach logo">
                  <img src={logo.asset.src} alt={logo.ref.name} />
                  <em>{t('โลโก้', 'Logo')}</em>
                  <button type="button" aria-label={t('เอาโลโก้ออก', 'Remove logo')} onClick={() => setLogo(null)}>×</button>
                </span>
              )}
            </div>
          )}
          {/* ชิปสไตล์โผล่เมื่อเริ่มพิมพ์คำสั่ง (เลื่อนขึ้นจากด้านล่าง+จาง) — ช่องว่างไม่มีชิป (ผู้ใช้ขอ 11 ธ.ค. 2026) */}
          {artworkOn && text.trim() !== '' && (
            <div className="cpp-chips">
              {STYLE_CHIPS.map(([th, en]) => {
                const label = t(th, en)
                const on = text.includes(label)
                return <button key={th} type="button" aria-pressed={on} disabled={!!busy}
                  onClick={() => setText((v) => (v.includes(label) ? v.replace(t(` สไตล์ ${label}`, ` ${label} style`), '').replace(label, '').trim() : t(`${v.trim()} สไตล์ ${label}`, `${v.trim()} ${label} style`).trim()))}>{label}</button>
              })}
            </div>
          )}
          {/* ขอบเขตการออกแบบ (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026): แถวเดียวโชว์ตัวที่เลือก กดแล้วกางเป็นการ์ดสามตัวเลือก
              ปรับแต่งทั้งแพคเกจ (แทนที่ลายเดิม) / ออกแบบต่อจากเดิม (เพิ่มต่อ — ต้องมีลายอยู่แล้ว) / สร้างแพคเกจใหม่ (Coming Soon);
              การ์ดลอยทับชิปสไตล์ด้านบน ไม่ดันช่องพิมพ์ (ผู้ใช้ขอ 5 ธ.ค. 2026) */}
          {artworkOn && (() => {
            const mode = artMode === 'append' && canAppend ? 'append' : 'replace'
            const cost = showCredits && <span className="cpp-cost" title={t('ใช้ 1 เครดิตต่อครั้ง', '1 credit per request')}>1<span className="v2-credit-coin cpp-coin"><img src={imgCreditCoin} alt="" /></span></span>
            const label = (m: 'replace' | 'append') => (m === 'replace' ? t('ปรับแต่งทั้งแพคเกจ', 'Redesign the whole package') : t('ออกแบบต่อจากเดิม', 'Continue from current design'))
            return (
              <div className="cpp-scope-wrap">
                <button type="button" className="cpp-scope" disabled={!!busy} aria-expanded={scopeOpen} tabIndex={scopeOpen ? -1 : undefined}
                  aria-label={`${t('ขอบเขตการออกแบบ', 'Design scope')}: ${label(mode)}`} onClick={() => setScopeOpen(true)}>
                  <span>{label(mode)}</span>{cost}
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                {scopeOpen && (
                  <div className="cpp-scope-list" role="radiogroup" aria-label={t('ขอบเขตการออกแบบ', 'Design scope')}
                    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setScopeOpen(false) }}
                    onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setScopeOpen(false) } }}>
                    {(['replace', 'append'] as const).map((m) => (
                      <button key={m} type="button" role="radio" aria-checked={mode === m} className="cpp-scope-opt" autoFocus={mode === m}
                        disabled={!!busy || (m === 'append' && !canAppend)}
                        title={m === 'append' && !canAppend ? t('ยังไม่มีลายในงานให้ออกแบบต่อ', 'No artwork yet to continue from') : undefined}
                        onClick={() => { setArtMode(m); setScopeOpen(false) }}>
                        <span>{label(m)}</span>{cost}
                      </button>
                    ))}
                    <button type="button" role="radio" aria-checked={false} className="cpp-scope-opt soon" disabled
                      title={t('เร็ว ๆ นี้', 'Coming soon')}>
                      <span>{t('สร้างแพคเกจใหม่', 'Create a new package')}</span><em>Coming Soon</em>
                    </button>
                  </div>
                )}
              </div>
            )
          })()}
          <div className="cpp-box">
            <label htmlFor="copilot-text" className="sr-only">{t('ข้อความถึง Copilot', 'Message to Copilot')}</label>
            <textarea id="copilot-text" ref={textRef} rows={3} value={text} disabled={!!busy}
              placeholder={jobReady && job ? t(`เช่น ${copilotExample(job.kind, t)}`, `e.g. ${copilotExample(job.kind, t)}`) : t('เช่น ขวดครีมสไตล์เรียบง่าย โทนสีน้ำตาล…', 'e.g. a simple cream bottle in brown tones…')}
              onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) acceptJob() }}
              onKeyDown={(e) => {
                // Tab ตอนช่องว่าง = ใช้ตัวอย่างใน placeholder เป็นคำสั่ง
                if (e.key === 'Tab' && !e.shiftKey && !text && jobReady && job) { e.preventDefault(); setText(copilotExample(job.kind, t)); acceptJob(); return }
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text) }
              }} />
            <div className="cpp-box-tools">
              <input ref={refInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label={t('แนบรูปอ้างอิง', 'Attach reference images')} onChange={(e) => void pickRefs(e.target.files)} />
              <input ref={logoInput} type="file" accept={artwork?.prepareImages ? 'image/png,image/jpeg' : 'image/png,image/jpeg,image/svg+xml,.svg'} hidden aria-label={t('แนบโลโก้', 'Attach logo')} onChange={(e) => void pickLogo(e.target.files?.[0])} />
              <button type="button" className="cpp-icon-btn" disabled={!!busy || refs.length >= MAX_REFS} title={t('แนบรูปอ้างอิง', 'Attach reference images')} aria-label={t('แนบรูปอ้างอิง', 'Attach reference images')} onClick={() => refInput.current?.click()}><ImageIcon size={20} aria-hidden="true" /></button>
              {/* แนบโลโก้ข้างปุ่มแนบรูป (ย้ายจากเมนู ⋮ — ผู้ใช้ขอ 4 ธ.ค. 2026); แนบแล้วเอาออกได้ที่ × บนชิปโลโก้ */}
              {artworkOn && <button type="button" className={`cpp-icon-btn${logo ? ' on' : ''}`} disabled={!!busy} aria-pressed={!!logo}
                title={logo ? t('เปลี่ยนโลโก้', 'Change logo') : t('แนบโลโก้', 'Attach logo')} aria-label={logo ? t('เปลี่ยนโลโก้', 'Change logo') : t('แนบโลโก้', 'Attach logo')}
                onClick={() => logoInput.current?.click()}><Stamp size={20} aria-hidden="true" /></button>}
              <span className="copilot-spacer" />
              <button type="submit" className="cpp-send" disabled={!canSend} aria-disabled={!canSend} aria-label={busy ? t('กำลังทำ…', 'Working…') : t('ส่งให้ Copilot ออกแบบ', 'Send to Copilot')}><ArrowUp size={20} aria-hidden="true" /></button>
            </div>
          </div>
          {allowApiKey && keyOpen && (
            <div className="pb-keyrow">
              <label htmlFor="copilot-api-key">Anthropic API key</label>
              <input id="copilot-api-key" type="password" value={apiKey} autoComplete="off" spellCheck={false} placeholder={t('sk-ant-… (ไม่บันทึก)', 'sk-ant-… (not saved)')} onChange={(e) => setApiKey(e.target.value)} />
              <span className="hint">{t('ใช้เฉพาะแท็บนี้ ส่งตรงไป backend ของแอป (ไม่ใส่ = ใช้คีย์/CLI ของเครื่อง)', 'Used only in this tab and sent straight to the app backend (empty = this machine’s key/CLI)')}</span>
            </div>
          )}
        </form>
      </section>
    )
  }

  const elapsed = busy ? Math.max(0, Math.round((now - busy.startedAt) / 1000)) : 0
  const phaseIdx = ART_PHASES.reduce((acc, p, i) => (elapsed >= p.at ? i : acc), 0)
  const pct = Math.min(96, Math.round((elapsed / ART_EXPECTED_S) * 100))
  const mm = String(Math.floor(elapsed / 60))
  const ss = String(elapsed % 60).padStart(2, '0')
  const artworkOn = mode === 'artwork' && !!artwork
  const modeReady = mode === 'artwork' ? !!artwork : !SPEC_MODE_COMING_SOON
  const canSend = !busy && !!text.trim() && !blockedReason && modeReady
  const messageNodes = messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div className="cp-user" key={m.id}>
                <div className="cp-bubble user">
                  <span className="cp-tag">{m.mode === 'artwork' ? t('หน้าตา', 'Artwork') : t('โครงกล่อง', 'Box')}</span>
                  {m.text}
                </div>
                {(m.images.length > 0 || m.logo) && (
                  <div className="cp-thumbs">
                    {m.images.map((im, i) => <img key={i} src={im.preview} alt={t(`รูปอ้างอิง ${im.name}`, `Reference ${im.name}`)} />)}
                    {m.logo && <img className="logo" src={m.logo.preview} alt={t(`โลโก้ ${m.logo.name}`, `Logo ${m.logo.name}`)} />}
                  </div>
                )}
              </div>
            )
          }
          if (m.kind === 'error') {
            return (
              <div className="cp-ai" key={m.id}>
                <span className="cp-avatar" aria-hidden="true">✦</span>
                <div className="cp-bubble error" role="alert">{m.text}</div>
              </div>
            )
          }
          if (m.kind === 'cancelled') {
            return (
              <div className="cp-ai" key={m.id}>
                <span className="cp-avatar" aria-hidden="true">✦</span>
                <div className="cp-bubble">{t('ยกเลิกแล้ว ไม่มีอะไรถูกเปลี่ยนในงาน', 'Cancelled — nothing in the job was changed')}</div>
              </div>
            )
          }
          if (m.kind === 'spec') {
            const s = m.spec
            const chips = s.assumptions.length > 0 || s.layoutNote !== '-'
            return (
              <div className="cp-ai" key={m.id}>
                <span className="cp-avatar" aria-hidden="true">✦</span>
                <div className="cp-card">
                  <div className="cp-card-head">
                    <strong>{t('ตั้งค่ากล่องให้แล้ว', 'Box set up')}</strong>
                    <span>{s.template} · {s.W}×{s.D}×{s.H} {t('มม.', 'mm')} · {s.materialId}{s.handle ? ` · ${t('มีหูหิ้ว', 'with handle')}` : ''}</span>
                  </div>
                  {s.mock && <div className="cp-note">{t('โหมดจำลอง — ไม่พบคีย์/CLI จึงใช้ตัวเดาอย่างง่าย', 'Mock mode — no key/CLI found, a simple guesser stood in')}</div>}
                  {chips && (
                    <div className="pb-chips">
                      {s.assumptions.map((a, i) => (
                        <span key={i} className={`pb-chip${a.startsWith('ข้อจำกัด') ? ' limit' : ''}${a.startsWith('จากรูป') ? ' fromimg' : ''}`}>{a}</span>
                      ))}
                      {s.layoutNote !== '-' && <span className="pb-chip">{s.layoutNote}</span>}
                    </div>
                  )}
                  {s.reasoning && <p className="cp-reason">{s.reasoning}</p>}
                  <div className="cp-quick">
                    {QUICK_ADJUSTS.map((q) => (
                      <button key={q.label} type="button" disabled={!!busy} onClick={() => { setMode('spec'); void send(q.prompt, q.label, true) }}>
                        {t(q.label, q.labelEn)}
                      </button>
                    ))}
                    {artwork && (
                      <button type="button" className="accent" disabled={!!busy} onClick={() => { setMode('artwork'); textRef.current?.focus() }}>
                        {t('ต่อไป: ออกแบบหน้าตา →', 'Next: design the artwork →')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          }
          // artwork
          return (
            <div className="cp-ai" key={m.id}>
              <span className="cp-avatar" aria-hidden="true">✦</span>
              <div className="cp-card">
                <div className="cp-card-head">
                  <strong>{t(`วางลายแล้ว ${m.count} ชิ้น`, `Placed ${m.count} elements`)}</strong>
                  <span>{m.mock ? t('โหมดจำลอง', 'mock mode') : aiModelLabel(m.model)} · {t('วางในงานแล้ว · Ctrl+Z ย้อนได้', 'applied to the job · Ctrl+Z to undo')}</span>
                </div>
                {m.usage ? (
                  <div className="cp-usage" aria-label={t('โทเคนและค่าใช้จ่ายของแบบนี้', 'Tokens and cost of this design')}>
                    <div className="cp-usage-head">
                      <strong>{aiModelLabel(m.usage.model)}</strong>
                      <span className="cp-usage-cost">
                        {m.usage.costUsd === null
                          ? t('ไม่ทราบราคารุ่นนี้', 'Unknown price for this model')
                          : `${formatUsd(m.usage.costUsd)} · ${t(`≈ ${approxThb(m.usage.costUsd)} บาท`, `≈ ${approxThb(m.usage.costUsd)} THB`)}`}
                      </span>
                      <span className="cp-usage-time">{t(`${m.seconds} วิ`, `${m.seconds}s`)}</span>
                    </div>
                    <dl>
                      {usageRows(m.usage).map((r) => (
                        <div key={r.en}><dt>{t(r.th, r.en)}</dt><dd>{r.value}</dd></div>
                      ))}
                    </dl>
                  </div>
                ) : modelChoice && !m.mock ? (
                  <div className="cp-note">{t('ไม่มีข้อมูลโทเคน — เรียกผ่าน Claude CLI ไม่ใช่ API (ใส่คีย์เพื่อดูค่าใช้จ่ายจริง)', 'No token data — this ran through the Claude CLI, not the API (add a key to see the real cost)')}</div>
                ) : null}
                <p className="cp-reason">{m.explanation}</p>
                {m.placeholders.length > 0 && (
                  <div className="cp-fill">
                    <span>{t('ต้องกรอกเอง', 'Fill in yourself')}</span>
                    {m.placeholders.map((p) => <span key={p} className="cp-fill-chip">{p}</span>)}
                  </div>
                )}
                {m.warnings.length > 0 && (
                  <details className="cp-details">
                    <summary>{t(`ระบบปรับให้อัตโนมัติ (${m.warnings.length})`, `Auto-adjusted (${m.warnings.length})`)}</summary>
                    <ul>{m.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
                  </details>
                )}
                <div className="cp-quick">
                  <button type="button" className="accent" disabled={!!busy} onClick={onOpenStage}>{t('ดูบนเวที 3D', 'View on the 3D stage')}</button>
                  <button type="button" disabled={!!busy} onClick={() => {
                    const last = [...messages].reverse().find((x) => x.role === 'user' && x.mode === 'artwork')
                    if (last && last.role === 'user') { setMode('artwork'); setArtMode('replace'); void send(last.text) }
                  }}>{t('ลองอีกแบบ', 'Try another')}</button>
                </div>
              </div>
            </div>
          )
        })
  const busyNode = busy && (
          <div className="cp-ai">
            <span className="cp-avatar" aria-hidden="true">✦</span>
            <div className="cp-card progress" aria-live="polite">
              <div className="cp-card-head">
                <strong>{busy.mode === 'artwork' ? t('กำลังออกแบบหน้าตา…', 'Designing the artwork…') : t('กำลังคิดโครงกล่อง…', 'Working out the box…')}</strong>
                <span>{mm}:{ss}{busy.mode === 'artwork' ? ` · ${t('ปกติ 1–3 นาที', 'usually 1–3 min')}` : ''}</span>
              </div>
              {busy.mode === 'artwork' ? (
                <>
                  <div className="cp-bar"><div style={{ width: `${pct}%` }} /></div>
                  <ol className="cp-phases">
                    {ART_PHASES.map((p, i) => (
                      <li key={p.at} className={i < phaseIdx ? 'done' : i === phaseIdx ? 'now' : ''}>{t(p.th, p.en)}</li>
                    ))}
                  </ol>
                  <span className="hint">{t('ลำดับงานโดยประมาณ · ปิดแผงได้ งานจะทำต่อเอง', 'Approximate steps · you can close the panel, the job continues')}</span>
                </>
              ) : (
                <div className="cp-bar indeterminate"><div /></div>
              )}
              <div className="cp-quick">
                <button type="button" onClick={() => abortRef.current?.abort()}>{t('ยกเลิก', 'Cancel')}</button>
              </div>
            </div>
          </div>
        )

  if (variant === 'panel') return renderPanel()

  return (
    <section className="copilot" aria-label={t('แผง Copilot AI', 'AI Copilot panel')}>
      <div className="copilot-head">
        <span className="copilot-logo" aria-hidden="true">✦</span>
        <div className="copilot-title">
          <strong>Copilot</strong>
          <span>
            {credits !== undefined && credits !== null
              ? t(`เครดิตคงเหลือ ${credits}`, `${credits} credits left`)
              : t('สร้างกล่องหรือออกแบบหน้าตาด้วยข้อความ', 'Create a box or design artwork with text')}
          </span>
        </div>
        <span className="copilot-spacer" />
        {historySource && (
          <button type="button" className="cp-tool cp-history-toggle" aria-pressed={showHistory} onClick={() => setHistoryOpen((value) => !value)}>
            <History size={15} aria-hidden="true" />
            {t('ประวัติ AI', 'AI history')}
          </button>
        )}
        <button type="button" className="copilot-close" aria-label={t('ปิดแผง Copilot', 'Close Copilot')} onClick={onClose}>✕</button>
      </div>

      {showHistory && <AiHistoryPanel source={historySource} />}

      <div className="copilot-list" ref={listRef} hidden={showHistory}>
        <div className="cp-ai">
          <span className="cp-avatar" aria-hidden="true">✦</span>
          <div className="cp-bubble">
            {t('สวัสดีครับ งานนี้คือ', 'Hi — this job is')} {current.template} {current.W}×{current.D}×{current.H} {t('มม.', 'mm')} · {current.materialId}
            <br />
            {t('อยากให้ช่วยแบบไหน', 'What would you like me to do?')}
          </div>
        </div>
        <div className="cp-modes" role="radiogroup" aria-label={t('โหมด AI', 'AI mode')}>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'spec'}
            className={`cp-mode${mode === 'spec' ? ' on' : ''}${SPEC_MODE_COMING_SOON ? ' soon' : ''}`}
            onClick={() => !SPEC_MODE_COMING_SOON && setMode('spec')}
            disabled={!!busy || SPEC_MODE_COMING_SOON}
            title={SPEC_MODE_COMING_SOON ? t('เร็ว ๆ นี้ — ตอนนี้ใช้ "ออกแบบหน้าตาบนแบบนี้" ได้', 'Coming soon — use "Design artwork on this box" for now') : undefined}
          >
            <span className="cp-mode-head">
              <strong>{t('โครงกล่องจากคำสั่ง', 'Box from a prompt')}</strong>
              {SPEC_MODE_COMING_SOON && <em className="cp-soon">Coming soon</em>}
            </span>
            <span>{t('เลือกแบบ วัสดุ ขนาด ให้ตรงสินค้า', 'Pick the template, material and size')}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'artwork'}
            className={`cp-mode${mode === 'artwork' ? ' on' : ''}`}
            onClick={() => artwork && setMode('artwork')}
            disabled={!!busy || !artwork}
            title={artwork ? undefined : t('ยังไม่เปิดบน cloud ในเวอร์ชันนี้', 'Not available on cloud yet')}
          >
            <strong>{t('ออกแบบหน้าตาบนแบบนี้', 'Design artwork on this box')}</strong>
            <span>{artwork ? t('ลาย ข้อความ โลโก้ ครบทุกแผง', 'Art, text and logo on every panel') : t('ต้องมีแบบในงานก่อน', 'Needs a design in the job first')}</span>
          </button>
        </div>

        {messageNodes}

        {busyNode}
      </div>

      {blockedReason && (
        <div className="cp-blocked" role="status" hidden={showHistory}>
          <span>{blockedReason}</span>
          <button type="button" onClick={onBlocked}>{t('ดูแพ็กเกจ', 'See plans')}</button>
        </div>
      )}

      <form
        className="copilot-composer"
        hidden={showHistory}
        onSubmit={(e) => {
          e.preventDefault()
          void send(text)
        }}
      >
        {(refs.length > 0 || (artworkOn && logo)) && (
          <div className="cp-attach-row">
            {refs.map((r, i) => (
              <span key={i} className="cp-attach">
                <img src={r.preview} alt={r.name} />
                <button type="button" aria-label={t('เอารูปออก', 'Remove image')} onClick={() => setRefs((xs) => xs.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
            {artworkOn && logo && (
              <span className="cp-attach logo">
                <img src={logo.asset.src} alt={logo.ref.name} />
                <em>{t('โลโก้', 'Logo')}</em>
                <button type="button" aria-label={t('เอาโลโก้ออก', 'Remove logo')} onClick={() => setLogo(null)}>×</button>
              </span>
            )}
          </div>
        )}
        {artworkOn && modelChoice && (
          <div className="cp-models" role="radiogroup" aria-label={t('รุ่น AI (ทดสอบช่วงพัฒนา)', 'AI model (dev testing)')}>
            <span className="cp-models-k">{t('รุ่น AI', 'Model')}</span>
            {AI_MODEL_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={aiModel === c.id}
                className={`cp-model${aiModel === c.id ? ' on' : ''}`}
                disabled={!!busy}
                aria-label={t(`${c.label} (${modelPriceLabel(c.id)} ต่อ 1 ล้านโทเคน)`, `${c.label} (${modelPriceLabel(c.id)} per 1M tokens)`)}
                title={t(`ราคา input / output ต่อ 1 ล้านโทเคน: ${modelPriceLabel(c.id)}`, `Input / output price per 1M tokens: ${modelPriceLabel(c.id)}`)}
                onClick={() => pickModel(c.id)}
              >
                <strong>{c.label}</strong>
                <em>{modelPriceLabel(c.id)}</em>
              </button>
            ))}
          </div>
        )}
        {artworkOn && (
          <div className="cp-chiprow">
            {STYLE_CHIPS.map(([th, en]) => {
              const s = t(th, en)
              return <button key={th} type="button" disabled={!!busy} onClick={() => setText((v) => (v.includes(s) ? v : t(`${v.trim()} สไตล์ ${s}`, `${v.trim()} ${s} style`).trim()))}>{s}</button>
            })}
            {artwork && artwork.existingCount > 0 && (
              <label className="cp-switch">
                <input type="checkbox" checked={artMode === 'append'} disabled={!!busy} onChange={(e) => setArtMode(e.target.checked ? 'append' : 'replace')} />
                {t(`เพิ่มต่อจากลายเดิม (${artwork.existingCount})`, `Add to current artwork (${artwork.existingCount})`)}
              </label>
            )}
          </div>
        )}
        <label htmlFor="copilot-text" className="sr-only">{t('ข้อความถึง Copilot', 'Message to Copilot')}</label>
        <textarea
          id="copilot-text"
          ref={textRef}
          rows={3}
          value={text}
          disabled={!!busy}
          placeholder={
            artworkOn
              ? t('บอกสินค้า อารมณ์ สี และข้อมูลที่ต้องมี เช่น "ชาดอกอัญชัน 20 ซอง โทนครามกับทอง มินิมอล"', 'Describe the product, mood, colours and required info')
              : hasDesign
                ? t('ปรับต่อจากแบบปัจจุบันได้เลย เช่น "เพิ่มเป็น 6 ขวด" หรือสั่งแบบใหม่ทั้งหมด', 'Refine the current design, e.g. "make it 6 bottles", or ask for something new')
                : t('บอกมาเลยว่าอยากได้กล่องแบบไหน เช่น "กล่องของฝาก ใส่ขวดแยม 3 ขวด แนวอีโค่"', 'Describe the box you want, e.g. "gift box for 3 jam jars, eco style"')
          }
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send(text)
            }
          }}
        />
        <div className="cp-tools">
          <input ref={refInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label={t('แนบรูปอ้างอิง', 'Attach reference images')} onChange={(e) => void pickRefs(e.target.files)} />
          <button type="button" className="cp-tool" disabled={!!busy || refs.length >= (artworkOn ? MAX_REFS : 1)} title={t('แนบรูปอ้างอิง', 'Attach reference images')} aria-label={t('แนบรูปอ้างอิง', 'Attach reference images')} onClick={() => refInput.current?.click()}>📎</button>
          {artworkOn && (
            <>
              <input ref={logoInput} type="file" accept={artwork?.prepareImages ? 'image/png,image/jpeg' : 'image/png,image/jpeg,image/svg+xml,.svg'} hidden aria-label={t('แนบโลโก้', 'Attach logo')} onChange={(e) => void pickLogo(e.target.files?.[0])} />
              <button type="button" className="cp-tool" disabled={!!busy} onClick={() => logoInput.current?.click()}>{logo ? t('เปลี่ยนโลโก้', 'Change logo') : t('+ โลโก้', '+ Logo')}</button>
            </>
          )}
          <span className="cp-modepill">{artworkOn ? t('หน้าตาบนแบบนี้', 'Artwork') : t('โครงกล่อง', 'Box')}</span>
          <span className="copilot-spacer" />
          {allowApiKey && (
            <button type="button" className="cp-tool" aria-expanded={keyOpen} onClick={() => setKeyOpen((v) => !v)}>{apiKey ? t('คีย์ ✓', 'Key ✓') : t('คีย์', 'Key')}</button>
          )}
          <button type="submit" className="primary cp-send" disabled={!canSend} aria-disabled={!canSend}>
            {busy ? t('กำลังทำ…', 'Working…') : artworkOn ? t('ออกแบบ', 'Design') : t('สร้างกล่อง', 'Generate')}
          </button>
        </div>
        {allowApiKey && keyOpen && (
          <div className="pb-keyrow">
            <label htmlFor="copilot-api-key">Anthropic API key</label>
            <input id="copilot-api-key" type="password" value={apiKey} autoComplete="off" spellCheck={false} placeholder={t('sk-ant-… (ไม่บันทึก)', 'sk-ant-… (not saved)')} onChange={(e) => setApiKey(e.target.value)} />
            <span className="hint">{t('ใช้เฉพาะแท็บนี้ ส่งตรงไป backend ของแอป (ไม่ใส่ = ใช้คีย์/CLI ของเครื่อง)', 'Used only in this tab and sent straight to the app backend (empty = this machine’s key/CLI)')}</span>
          </div>
        )}
      </form>
    </section>
  )
}

// เปิด Copilot เพื่อดูประวัติได้แม้เครดิตหมด ส่วนปุ่มส่งคำขอถูกปิดในแผง
export function AiTrigger({ open, onToggle, credits, blockedReason, icon }: { icon?: string; open: boolean; onToggle: () => void; credits?: number | null; blockedReason?: string }) {
  const t = useT()
  const creditsLabel = credits === undefined || credits === null ? null : t(`เครดิต AI: ${credits}`, `AI credits: ${credits}`)
  const fabTitle = t('เปิดแผง Copilot', 'Open Copilot')
  const blocked = Boolean(blockedReason)
  return (
    <button
      type="button"
      className={`pb-fab primary${blocked ? ' blocked' : ''}${open ? ' open' : ''}`}
      aria-expanded={open}
      title={creditsLabel ? `${fabTitle} · ${creditsLabel}` : fabTitle}
      onClick={onToggle}
    >
      <span aria-hidden="true">{icon ? <img src={icon} alt="" /> : '✨'}</span> {t('สั่ง AI', 'Ask AI')}
      {creditsLabel && !blocked && <span className="pb-credits">{creditsLabel}</span>}
      {blocked && (
        <>
          <span className="pb-fab-zero" aria-hidden="true">0</span>
          <span className="sr-only"> — {blockedReason}</span>
        </>
      )}
    </button>
  )
}
