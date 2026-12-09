import { MATERIALS } from './materials'
import { TEMPLATES, templateMaxD, templateSizeRange } from './templates'
import { parseDecos, parseFillImage, parseGrad, type Deco, type FillImage, type GradientDef } from './artwork'
import { CAP_STYLES, LABEL_STYLES, SHOULDER_STYLES, type CapStyle, type LabelBox, type LabelStyle, type ShoulderStyle } from './vessel'
import { POUCH_STYLES, ZIP_AT_MAX, type PouchStyle, type PouchAddons } from './pouch'
import { parseVents, type VentConfig } from './vents'
import { parseStickerCut, type StickerCut } from './stickerContour'
import { BLEED_MM, clampBleed } from './guides'
import type { CurrentSpec } from './ai'

// โมเดลข้อมูลของ "งาน" หนึ่งชิ้น + ตัว parse ที่ตรวจ/ซ่อมข้อมูลจาก localStorage หรือไฟล์ที่นำเข้า
// แยกออกจาก App.tsx เพราะทั้งการโหลด store และการนำเข้าไฟล์ (.genpkg.json) ใช้ตัว validate ชุดเดียวกัน

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const MAX_HISTORY = 30
export const QTY_MIN = 1
export const QTY_MAX = 1_000_000
export const DEFAULT_QTY = 500

export const DEFAULT_SPEC: CurrentSpec = {
  template: 'tuck-end',
  materialId: 'carton-300',
  W: 80,
  D: 50,
  H: 120,
  handle: false,
}

// สิ่งที่ AI สันนิษฐาน/ให้เหตุผลตอนสร้างเวอร์ชันนี้ — เก็บติดไว้เพื่อย้อนดูภายหลัง
// และใช้พิมพ์ลงใบสเปกที่ส่งโรงงาน (assumptions คือจุดที่ต้องให้โรงงานทักท้วง)
export interface AiInfo {
  assumptions: string[]
  layoutNote: string
  reasoning: string
}

export interface DesignVersion {
  label: string
  spec: CurrentSpec
  ai?: AiInfo
}

// qty คือจำนวนที่จะสั่งผลิต ไม่ใช่สเปกของแบบ จึงเก็บระดับงาน ไม่ใช่ใน CurrentSpec
// (ไม่ส่งให้ AI และไม่สร้างเวอร์ชันใหม่เวลาแก้ — มันไม่เปลี่ยนรูปกล่องเลย)
export interface Project {
  id: string
  name: string
  updatedAt: number
  live: CurrentSpec
  qty: number
  fillColor: string | null
  fillImage?: FillImage | null // รูปพื้นแพ็กเกจ (ถ้ามี = ใช้แทน/ทับ fillColor)
  fillGrad?: GradientDef | null // ไล่สีพื้นแพ็กเกจ (PROJECT_FILE_VERSION 33) — คลุมทั้งแผ่นแบบรูปพื้น; มีค่า = fillColor เป็นสีต้นทาง (from) เสมอ
  labelStyle?: LabelStyle // รูปแบบฉลาก (เฉพาะโหมดภาชนะ) — ไม่ใส่ = 'body'
  neckH?: number // ความสูงคอขวด มม. (เฉพาะโหมดภาชนะ; H = สูงรวม) — ไม่ใส่ = สัดส่วนมาตรฐานตามวัสดุ
  shoulderH?: number // ความสูงไหล่ มม. (อยู่ในความสูงตัว) — ไม่ใส่ = สัดส่วนมาตรฐานตามวัสดุ
  rectDepth?: number // ขวดเหลี่ยม: ความลึกลำตัว มม. (แก้ว/PET) — ไม่ใส่ = ขวดกลม
  vesselPolygon?: boolean // ลำตัวขวดหกเหลี่ยม (แก้ว/PET)
  shoulderStyle?: ShoulderStyle // รูปทรงไหล่ — ไม่ใส่ = 'round'
  labelBox?: LabelBox // ฉลากกำหนดเอง (ขอบล่าง/สูง/ยาวรอบตัว มม., หมุนองศา) — เก็บเฉพาะคีย์ที่ตั้ง
  capStyle?: CapStyle // ฝาขวด (3D) — ไม่ใส่ = 'none'
  capColor?: string // สีฝา #rrggbb — ไม่ใส่ = ขาวมาตรฐาน
  bleed?: number // ระยะตัดตก มม. (3–10, ครึ่งมม.) — ไม่ใส่ = BLEED_MM 3; ไฟล์ผลิตขยายสีพื้น/รูปพื้นเลยเส้นตัดเท่านี้
  pouchStyle?: PouchStyle // รูปแบบถุง (เฉพาะโหมดถุง) — ไม่ใส่ = 'stand'
  zipper?: boolean // ซิปล็อก + รอยฉีก (เฉพาะโหมดถุง) — เก็บเฉพาะเมื่อ true
  pouchAddons?: PouchAddons // ออปชันเสริมถุง (รูแขวน/วาล์ว/tin-tie) — เก็บเฉพาะที่เปิด + ตำแหน่งซิป/รอยบากที่ตั้งเอง
  vents?: VentConfig // รูระบายอากาศบนผนังกล่อง (เฉพาะกล่องพับ) — เก็บเฉพาะเมื่อเปิด
  stickerCut?: StickerCut // สติกเกอร์: ไดคัทตามรูป — เก็บเฉพาะเมื่อไม่ใช่สี่เหลี่ยม (ค่าเริ่มต้น)
  decos: Deco[]
  history: DesignVersion[]
  histIdx: number
}

export const parseQty = (v: unknown): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? clamp(n, QTY_MIN, QTY_MAX) : DEFAULT_QTY
}

export function parseSpec(s: unknown): CurrentSpec | null {
  if (typeof s !== 'object' || s === null) return null
  const o = s as Record<string, unknown>
  const template = TEMPLATES.some((t) => t.id === o.template) ? (o.template as string) : null
  const materialId = MATERIALS.some((m) => m.id === o.materialId) ? (o.materialId as string) : null
  const W = Number(o.W)
  const D = Number(o.D)
  const H = Number(o.H)
  if (!template || !materialId || !Number.isFinite(W) || !Number.isFinite(D) || !Number.isFinite(H)) {
    return null
  }
  // ช่วงขนาดตาม template: สติกเกอร์เล็กได้ถึง 10 มม. (แผ่นหลายดวง), แบนเนอร์/โปสเตอร์ใหญ่ได้ถึง 640/900 — กล่อง/งานอื่น 30..250 × 30..300
  const range = templateSizeRange(template)
  return {
    template,
    materialId,
    W: clamp(W, range.min, range.maxW),
    D: clamp(D, 20, templateMaxD(template, MATERIALS.find((m) => m.id === materialId)!.foldable)),
    H: clamp(H, range.min, range.maxH),
    handle: o.handle === true,
  }
}

export function parseAiInfo(v: unknown): AiInfo | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const assumptions = Array.isArray(o.assumptions)
    ? o.assumptions.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 300))
    : []
  const layoutNote = typeof o.layoutNote === 'string' ? o.layoutNote.slice(0, 200) : ''
  const reasoning = typeof o.reasoning === 'string' ? o.reasoning.slice(0, 600) : ''
  if (!assumptions.length && !layoutNote && !reasoning) return undefined
  return { assumptions, layoutNote, reasoning }
}

export function parseHistory(v: unknown): DesignVersion[] {
  if (!Array.isArray(v)) return []
  return v
    .map((item: unknown): DesignVersion | null => {
      const o = item as Record<string, unknown> | null
      const spec = parseSpec(o?.spec)
      if (!spec) return null
      return { label: String(o?.label ?? 'เวอร์ชัน').slice(0, 120), spec, ai: parseAiInfo(o?.ai) }
    })
    .filter((item): item is DesignVersion => item !== null)
    .slice(-MAX_HISTORY)
}

export function clampIdx(raw: unknown, len: number): number {
  const n = Number(raw)
  return Math.min(Math.max(-1, Number.isInteger(n) ? n : len - 1), len - 1)
}

// ออปชันเสริมถุง — เก็บเฉพาะคีย์ที่เป็น true; คืน undefined ถ้าไม่มีอันไหนเปิด (JSON ไม่บวม)
function parsePouchAddons(v: unknown): PouchAddons | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const a: PouchAddons = {}
  if (o.hangHole === true) a.hangHole = true
  if (o.valve === true) a.valve = true
  if (o.tinTie === true) a.tinTie = true
  // ตำแหน่งซิป/รอยบาก (มม. จากขอบบน) — ปัดครึ่งมม. จำกัดช่วงกันค่าเพี้ยน
  const mm = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(ZIP_AT_MAX, Math.max(1, Math.round(v * 2) / 2)) : undefined
  const zipAt = mm(o.zipAt)
  const tearAt = mm(o.tearAt)
  if (zipAt !== undefined) a.zipAt = zipAt
  if (tearAt !== undefined) a.tearAt = tearAt
  if (o.spoutAt === 'left' || o.spoutAt === 'right') a.spoutAt = o.spoutAt
  if (o.tear === 'none' || o.tear === 'notch' || o.tear === 'zigzag') a.tear = o.tear
  return Object.keys(a).length ? a : undefined
}

// ฉลากกำหนดเอง — เก็บเฉพาะคีย์ที่เป็นตัวเลข (ปัดครึ่งมม.); ไม่มีสักคีย์ = undefined
export function parseLabelBox(v: unknown): LabelBox | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const out: LabelBox = {}
  for (const k of ['y', 'h', 'w'] as const) {
    const n = o[k]
    if (typeof n === 'number' && Number.isFinite(n)) out[k] = clamp(Math.round(n * 2) / 2, 0, 2000)
  }
  if (typeof o.rot === 'number' && Number.isFinite(o.rot) && o.rot !== 0) out.rot = clamp(Math.round(o.rot), -180, 180)
  return Object.keys(out).length ? out : undefined
}

export function parseProject(v: unknown, idx: number): Project | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const live = parseSpec(o.live)
  if (!live) return null
  const history = parseHistory(o.history)
  return {
    id: typeof o.id === 'string' && o.id ? o.id : crypto.randomUUID(),
    name: String(o.name ?? `งาน ${idx + 1}`).slice(0, 60) || `งาน ${idx + 1}`,
    updatedAt: Number(o.updatedAt) || Date.now(),
    live,
    qty: parseQty(o.qty),
    fillColor: typeof o.fillColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.fillColor) ? o.fillColor : null,
    fillImage: parseFillImage(o.fillImage),
    fillGrad: parseGrad(o.fillGrad) ?? undefined,
    labelStyle: LABEL_STYLES.some((s) => s.id === o.labelStyle) ? (o.labelStyle as LabelStyle) : undefined,
    neckH: typeof o.neckH === 'number' && Number.isFinite(o.neckH) ? clamp(Math.round(o.neckH * 2) / 2, 1, 300) : undefined,
    shoulderH: typeof o.shoulderH === 'number' && Number.isFinite(o.shoulderH) ? clamp(Math.round(o.shoulderH * 2) / 2, 1, 300) : undefined,
    rectDepth: typeof o.rectDepth === 'number' && Number.isFinite(o.rectDepth) ? clamp(Math.round(o.rectDepth * 2) / 2, 10, 250) : undefined,
    vesselPolygon: o.vesselPolygon === true ? true : undefined,
    labelBox: parseLabelBox(o.labelBox),
    capStyle:
      o.capStyle === 'oval' || CAP_STYLES.some((s) => s.id === o.capStyle && s.id !== 'none') ? (o.capStyle as CapStyle) : undefined,
    capColor: typeof o.capColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.capColor) ? o.capColor : undefined,
    bleed: o.bleed !== undefined && clampBleed(o.bleed) !== BLEED_MM ? clampBleed(o.bleed) : undefined,
    shoulderStyle: SHOULDER_STYLES.some((s) => s.id === o.shoulderStyle && s.id !== 'round') ? (o.shoulderStyle as ShoulderStyle) : undefined,
    pouchStyle: POUCH_STYLES.some((s) => s.id === o.pouchStyle) ? (o.pouchStyle as PouchStyle) : undefined,
    zipper: o.zipper === true ? true : undefined,
    pouchAddons: parsePouchAddons(o.pouchAddons),
    vents: parseVents(o.vents),
    stickerCut: parseStickerCut(o.stickerCut),
    decos: parseDecos(o.decos, o.artwork),
    history,
    histIdx: clampIdx(o.histIdx, history.length),
  }
}

// prefix = คำนำหน้าชื่องานอัตโนมัติตามภาษา UI ('งาน' / 'Project')
export function freshProject(n: number, prefix = 'งาน'): Project {
  return {
    id: crypto.randomUUID(),
    name: `${prefix} ${n}`,
    updatedAt: Date.now(),
    live: { ...DEFAULT_SPEC },
    qty: DEFAULT_QTY,
    fillColor: null,
    decos: [],
    history: [],
    histIdx: -1,
  }
}
