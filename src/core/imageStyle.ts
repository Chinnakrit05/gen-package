import type { StrokeDash } from './artwork'

// สไตล์ของรูปภาพ (pure; ผู้ใช้ขอ 23 ธ.ค. 2026): โทนสี/ฟิลเตอร์ + ปรับละเอียด + เส้นขอบกรอบรูป
// (ขอบสติกเกอร์และเงา/เรืองแสงใช้ชนิดเดียวกับรูปทรง — shapeFx.ts; เส้นรอบรูปจริงของรูปอยู่ imageStyleRender.ts)
//
// โทนและการปรับทุกแบบเป็น "เมทริกซ์สี 4×5" (แบบ feColorMatrix) ไม่เกินสองชั้น ตัดค่าเข้าช่วง 0..1 ระหว่างชั้น →
// SVG ใช้ <feColorMatrix> ส่วน canvas (3D/PDF/ใบสเปก) คูณพิกเซลเอง ได้สีเดียวกันโดยไม่ต้องเก็บรูปที่แต่งแล้ว
// (ต้นฉบับอยู่ครบ ปรับ/ยกเลิกทีหลังได้เสมอ)

export type ImageFilterKind = 'mono' | 'sepia' | 'vintage' | 'warm'
export type ImageToneKind = ImageFilterKind | 'duo' | 'solid'
export const IMAGE_TONE_KINDS: ImageToneKind[] = ['mono', 'sepia', 'vintage', 'warm', 'duo', 'solid']

// ฟิลเตอร์ที่ให้เลือก — "สีเดียว" ถอดออกจากแผง (ผู้ใช้ขอ 23 ธ.ค. 2026: โลโก้ที่มีลายข้างในกลายเป็นก้อนสีทึบ มองไม่เห็นอะไร); งานที่ตั้งไว้แล้วยังวาดได้
export const IMAGE_TONE_CHOICES = IMAGE_TONE_KINDS.filter((k) => k !== 'solid')

export interface ImageTone {
  kind: ImageToneKind
  color?: string // duo = สีส่วนมืด, solid = สีของทั้งรูป
  color2?: string // duo = สีส่วนสว่าง
}

export type ImageAdjustKey = 'bright' | 'contrast' | 'sat' | 'temp'
export const IMAGE_ADJUST_KEYS: ImageAdjustKey[] = ['bright', 'contrast', 'sat', 'temp']
export type ImageAdjust = Partial<Record<ImageAdjustKey, number>> // −100..100 (ไม่ใส่ = 0)
export const IMAGE_ADJUST_RANGE = [-100, 100] as const

export interface ImageBorder {
  color: string
  w: number // มม. — วาดคร่อมเส้นกรอบ/มาสก์ของรูป
  dash?: StrokeDash
}
export const IMAGE_BORDER_RANGE = [0.25, 10] as const
export const IMAGE_BORDER_STEP = 0.25

export const DUO_DEFAULT: [string, string] = ['#154049', '#fbf3df'] // เขียวเข้ม → ครีม
export const SOLID_DEFAULT = '#154049'

interface Styled {
  tone?: ImageTone
  adjust?: ImageAdjust
}

const HEX = /^#[0-9a-f]{6}$/i
const rgb01 = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
export const lumaOf = (hex: string): number => {
  const [r, g, b] = rgb01(hex)
  return LR * r + LG * g + LB * b
}

export type ColorMatrix = number[] // 20 ค่า (แถว R,G,B,A × คอลัมน์ r,g,b,a,1) ค่าสีช่วง 0..1
const LR = 0.299
const LG = 0.587
const LB = 0.114

const mat = (r: number[], g: number[], b: number[]): ColorMatrix => [r, g, b].flatMap((v) => [v[0], v[1], v[2], 0, v[3]]).concat([0, 0, 0, 1, 0])
// คูณเมทริกซ์: ทำ `a` ก่อนแล้ว `b`
function then(a: ColorMatrix, b: ColorMatrix): ColorMatrix {
  const out: number[] = []
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) {
      let v = j === 4 ? b[i * 5 + 4] : 0
      for (let k = 0; k < 4; k++) v += b[i * 5 + k] * a[k * 5 + j]
      out.push(v)
    }
  return out
}
// ผสมกับภาพเทา: 0 = ขาวดำ, 1 = เดิม, >1 = จัดขึ้น
const saturate = (s: number): ColorMatrix => {
  const row = (i: number) => [LR, LG, LB].map((l, j) => l * (1 - s) + (i === j ? s : 0)).concat(0)
  return mat(row(0), row(1), row(2))
}
const scaleRGB = (r: number, g: number, b: number, off: [number, number, number] = [0, 0, 0]): ColorMatrix =>
  mat([r, 0, 0, off[0]], [0, g, 0, off[1]], [0, 0, b, off[2]])

function toneMatrix(t: ImageTone): ColorMatrix {
  switch (t.kind) {
    case 'mono': return saturate(0)
    case 'sepia': return mat([0.393, 0.769, 0.189, 0], [0.349, 0.686, 0.168, 0], [0.272, 0.534, 0.131, 0])
    // วินเทจ: สีซีดลง เงาถูกยก (ดำไม่สนิท) ไฮไลต์อมเหลือง
    case 'vintage': return then(saturate(0.55), scaleRGB(0.84, 0.78, 0.62, [0.13, 0.1, 0.12]))
    case 'warm': return then(saturate(1.08), scaleRGB(1.1, 1.02, 0.8, [0.015, 0, 0]))
    case 'duo': {
      const a = rgb01(t.color ?? DUO_DEFAULT[0])
      const b = rgb01(t.color2 ?? DUO_DEFAULT[1])
      const row = (i: number) => { const d = b[i] - a[i]; return [LR * d, LG * d, LB * d, a[i]] }
      return mat(row(0), row(1), row(2))
    }
    case 'solid': {
      const c = rgb01(t.color ?? SOLID_DEFAULT)
      return mat([0, 0, 0, c[0]], [0, 0, 0, c[1]], [0, 0, 0, c[2]])
    }
  }
}

function adjustMatrix(a: ImageAdjust): ColorMatrix | null {
  const v = (k: ImageAdjustKey) => (a[k] ?? 0) / 100
  if (!IMAGE_ADJUST_KEYS.some((k) => a[k])) return null
  const t = v('temp')
  const br = 1 + 0.6 * v('bright')
  const c = 1 + v('contrast') * (v('contrast') > 0 ? 1 : 0.75)
  const o = 0.5 * (1 - c)
  return then(
    then(scaleRGB(1 + 0.22 * t, 1 + 0.04 * t, 1 - 0.28 * t), saturate(1 + v('sat'))),
    then(scaleRGB(br, br, br), scaleRGB(c, c, c, [o, o, o])),
  )
}

// ชั้นสีที่ต้องทำตามลำดับ (0–2 ชั้น): ฟิลเตอร์ → ปรับละเอียด; แต่ดูโอโทนปรับก่อน (สองสีที่เลือกต้องเป็นปลายจริงของโทน)
// และสีเดียวไม่มีอะไรให้ปรับ
export function imageColorStages(e: Styled): ColorMatrix[] {
  const adj = e.adjust ? adjustMatrix(e.adjust) : null
  const t = e.tone
  if (!t) return adj ? [adj] : []
  const m = toneMatrix(t)
  if (t.kind === 'solid' || !adj) return [m]
  return t.kind === 'duo' ? [adj, m] : [m, adj]
}

/** แปลงพิกเซล RGBA ในที่ (ไม่แตะ alpha) — ตัดค่าเข้าช่วงระหว่างชั้นแบบเดียวกับ feColorMatrix */
export function applyColorStages(data: Uint8ClampedArray, stages: readonly ColorMatrix[]): void {
  for (const m of stages) {
    const [a, b, c, , o1, d, e, f, , o2, g, h, i, , o3] = m
    const p1 = o1 * 255
    const p2 = o2 * 255
    const p3 = o3 * 255
    for (let k = 0; k < data.length; k += 4) {
      const r = data[k]
      const gg = data[k + 1]
      const bb = data[k + 2]
      data[k] = a * r + b * gg + c * bb + p1
      data[k + 1] = d * r + e * gg + f * bb + p2
      data[k + 2] = g * r + h * gg + i * bb + p3
    }
  }
}

export function stageHex(hex: string, stages: readonly ColorMatrix[]): string {
  if (!HEX.test(hex)) return hex
  const n = parseInt(hex.slice(1), 16)
  const px = new Uint8ClampedArray([n >> 16, (n >> 8) & 255, n & 255, 255])
  applyColorStages(px, stages)
  return `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

const num = (v: number) => String(Math.round(v * 1e5) / 1e5)
export const colorStagesKey = (stages: readonly ColorMatrix[]) => stages.map((m) => m.map(num).join(' ')).join('|')
export const imageToneFilterId = (id: string) => `itone-${id}`
/** <filter> ของโทนสี — sRGB ให้ตรงกับการคูณพิกเซลบน canvas; ขอบเขต = กรอบรูปพอดี */
export const imageToneFilterSVG = (id: string, stages: readonly ColorMatrix[]): string =>
  stages.length
    ? `<filter id="${imageToneFilterId(id)}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
      stages.map((m) => `<feColorMatrix type="matrix" values="${m.map(num).join(' ')}"/>`).join('') + '</filter>'
    : ''

// คู่สีดูโอโทนจากชุดสีของงาน (มืด, สว่าง) ตามลำดับที่ใช้บนแบบ แล้วเติมคู่สำเร็จรูปให้ครบ `max`
export function duoPairs(colors: readonly string[], max = 5): [string, string][] {
  const hexes = [...new Set(colors.filter((c) => HEX.test(c)).map((c) => c.toLowerCase()))]
  const out: [string, string][] = []
  const add = (a: string, b: string) => {
    if (out.length < max && !out.some((p) => p[0] === a && p[1] === b)) out.push([a, b])
  }
  const cand = hexes
    .flatMap((a) => hexes.map((b) => [a, b] as [string, string]))
    .filter(([a, b]) => lumaOf(b) - lumaOf(a) >= 0.4)
  // สองคู่แรกมาจากงานเสมอ (ถ้ามี) แล้วที่เหลือสีเข้มของงานคู่ครีม กันได้แต่คู่ซ้ำสีเดียว
  for (const [a, b] of cand) if (out.length < max - 1) add(a, b)
  for (const a of hexes) if (out.length < max - 1 && lumaOf(a) < 0.5) add(a, DUO_DEFAULT[1])
  for (const [a, b] of [DUO_DEFAULT, ['#154049', '#9adbd2'], ['#3b1f5b', '#ffd27a'], ['#7a1f2b', '#ffe3d6'], ['#1b1f3b', '#ff9e7a']] as [string, string][]) add(a, b)
  return out
}

// --- parse ---
export function parseImageTone(raw: unknown): ImageTone | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  if (!IMAGE_TONE_KINDS.includes(o.kind as ImageToneKind)) return undefined
  const kind = o.kind as ImageToneKind
  const hex = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v : undefined)
  const color = kind === 'duo' || kind === 'solid' ? hex(o.color) : undefined
  const color2 = kind === 'duo' ? hex(o.color2) : undefined
  return { kind, ...(color ? { color } : {}), ...(color2 ? { color2 } : {}) }
}

export function parseImageAdjust(raw: unknown): ImageAdjust | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const out: ImageAdjust = {}
  for (const k of IMAGE_ADJUST_KEYS) {
    const v = Math.round(Number((raw as Record<string, unknown>)[k]))
    if (Number.isFinite(v) && v) out[k] = Math.min(IMAGE_ADJUST_RANGE[1], Math.max(IMAGE_ADJUST_RANGE[0], v))
  }
  return Object.keys(out).length ? out : undefined
}

export function parseImageBorder(raw: unknown): ImageBorder | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const w = Number(o.w)
  if (!(w > 0) || !Number.isFinite(w) || typeof o.color !== 'string' || !HEX.test(o.color)) return undefined
  const dash = o.dash === true || o.dash === 'short' || o.dash === 'dot' ? o.dash : undefined
  return { color: o.color, w: Math.min(IMAGE_BORDER_RANGE[1], Math.max(IMAGE_BORDER_RANGE[0], Math.round(w * 100) / 100)), ...(dash ? { dash } : {}) }
}
