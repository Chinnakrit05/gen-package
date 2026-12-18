// เงา / เรืองแสงของรูปทรงและเส้นวาดเอง (pure; ผู้ใช้ขอ 9 ธ.ค. 2026) — ป้ายราคา/แถบชื่อสินค้าลอยเด่นจากพื้น
// ตัววาดทุกทางวาดตามค่าเดียวกัน: ชั้นเงา = เงาทึบสีเดียว (silhouette) ของชิ้น เยื้อง (dx,dy) เบลอ σ ทึบ alpha อยู่ใต้ตัวชิ้น
//   SVG (blueprint + ไฟล์) `shapeFxSVG` ใน artwork.ts · canvas (3D/PDF/contour/หมึกขาว) `drawShapeFx2D`
// ต่างจากข้อความตรงที่ระยะเป็นมม. (ข้อความเป็น % ขนาดฟอนต์) — รูปทรงมีทั้งชิ้นเล็กและพื้นหลังเต็มแผง
// ค่าที่เป็น % ของขนาดชิ้นจึงได้เงาใหญ่เกินกับพื้นหลัง; ระยะ/ทิศอยู่ในกรอบของชิ้น (หมุนตามชิ้นแบบเดียวกับเงาข้อความ)

export type ShapeFxKind = 'drop' | 'glow'
export const SHAPE_FX_KINDS: ShapeFxKind[] = ['drop', 'glow']

export interface ShapeFx {
  kind: ShapeFxKind
  color?: string // '' / ไม่ใส่ (glow) = ตามสีชิ้น — ดู shapeFxAutoColor
  dist?: number // ระยะเยื้อง มม.
  angle?: number // ทิศเยื้อง องศา (0 = ขวา, 90 = ลง)
  blur?: number // ความฟุ้ง σ มม.
  alpha?: number // ความทึบ 0–100
}

export interface ResolvedShapeFx {
  kind: ShapeFxKind
  color: string
  dist: number
  angle: number
  blur: number
  alpha: number
}

export const SHAPE_FX_DEFAULTS: Record<ShapeFxKind, ResolvedShapeFx> = {
  drop: { kind: 'drop', color: '#000000', dist: 2, angle: 45, blur: 1.5, alpha: 35 },
  glow: { kind: 'glow', color: '', dist: 0, angle: 0, blur: 3, alpha: 80 },
}

export const SHAPE_FX_RANGE = {
  dist: [0, 20],
  angle: [-180, 180],
  blur: [0, 15],
  alpha: [0, 100],
} as const

const HEX = /^#[0-9a-f]{6}$/i

export function parseShapeFx(raw: unknown): ShapeFx | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  if (!SHAPE_FX_KINDS.includes(o.kind as ShapeFxKind)) return undefined
  const out: ShapeFx = { kind: o.kind as ShapeFxKind }
  if (typeof o.color === 'string' && (o.color === '' || HEX.test(o.color))) out.color = o.color
  for (const k of ['dist', 'angle', 'blur', 'alpha'] as const) {
    const v = Number(o[k])
    if (o[k] !== undefined && Number.isFinite(v)) out[k] = Math.min(SHAPE_FX_RANGE[k][1], Math.max(SHAPE_FX_RANGE[k][0], Math.round(v * 10) / 10))
  }
  return out
}

interface FxPaintSource {
  fill: string
  stroke: string
  strokeW: number
  grad?: { from: string }
  fx?: ShapeFx
  finish?: string
}

// เรืองแสง/เงาสีอัตโนมัติ = สีหลักของชิ้น (สีพื้น → สีแรกของไล่สี → สีเส้น)
export function shapeFxAutoColor(e: FxPaintSource): string {
  if (e.grad) return e.grad.from
  if (e.fill && e.fill !== 'none') return e.fill
  if (e.stroke && e.stroke !== 'none') return e.stroke
  return '#000000'
}

// ค่าที่ใช้วาดจริง — null = ไม่มีเอฟเฟกต์; ชิ้นงานพิมพ์พิเศษ (ฟอยล์/ปั๊ม/UV) ไม่วาดเงา
// เพราะเพลตของชิ้นนั้น trace จาก alpha ทั้งชิ้น เงาจะกลายเป็นฟอยล์/รอยปั๊มไปด้วย
export function resolveShapeFx(e: FxPaintSource): ResolvedShapeFx | null {
  if (!e.fx || e.finish) return null
  const d = SHAPE_FX_DEFAULTS[e.fx.kind]
  const r: ResolvedShapeFx = {
    kind: e.fx.kind,
    color: e.fx.color ?? d.color,
    dist: e.fx.dist ?? d.dist,
    angle: e.fx.angle ?? d.angle,
    blur: e.fx.blur ?? d.blur,
    alpha: e.fx.alpha ?? d.alpha,
  }
  if (!r.color) r.color = shapeFxAutoColor(e)
  if (r.alpha <= 0) return null
  return r
}

// เยื้องในกรอบของชิ้น (มม.)
export function shapeFxOffset(fx: ResolvedShapeFx): { dx: number; dy: number } {
  const rad = (fx.angle * Math.PI) / 180
  return { dx: fx.dist * Math.cos(rad), dy: fx.dist * Math.sin(rad) }
}

// ระยะที่เงาฟุ้งพ้นตัวชิ้น (มม.) — ขอบเขต filter ของ SVG
export function shapeFxReach(fx: ResolvedShapeFx): number {
  return fx.dist + 3 * fx.blur + 1
}

// ---- ขอบนอกแบบสติกเกอร์ (ผู้ใช้ขอ 9 ธ.ค. 2026; ข้อ 3 ของตารางสไตล์รูปทรง) ----
// วงรอบตัวชิ้นทึบหนา `width` มม. (นับจากขอบนอกของชิ้นรวมเส้นขอบ) + วงชั้นนอกอีกชั้น `width2` (สองชั้น)
// วาดเป็น silhouette ของชิ้นที่เส้นหนาขึ้น 2×ระยะ ข้อต่อมน → ระยะออกจากรูปเท่ากันทุกจุดเหมือนขอบขาวสติกเกอร์ไดคัท
export interface ShapeOutline {
  width: number
  color: string
  width2?: number // มี (> 0) = สองชั้น: ชั้นนอกสุดหนาเท่านี้ ถัดออกจากชั้นแรก
  color2?: string
}
export const OUTLINE_WIDTH_RANGE = [0.25, 10] as const
export const OUTLINE_WIDTH_STEP = 0.25 // แถบเลื่อนขยับทีละ 0.25 มม. (ต่ำสุด 0.25 — บางกว่านี้พิมพ์ไม่ติด/สีเหลื่อมกลบ; ผู้ใช้ขอ 18 ธ.ค. 2026)

export function parseShapeOutline(raw: unknown): ShapeOutline | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const w = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.min(OUTLINE_WIDTH_RANGE[1], Math.max(OUTLINE_WIDTH_RANGE[0], Math.round(n * 100) / 100)) : 0
  }
  const width = w(o.width)
  if (!width || typeof o.color !== 'string' || !HEX.test(o.color)) return undefined
  const width2 = w(o.width2)
  const out: ShapeOutline = { width, color: o.color }
  if (width2 && typeof o.color2 === 'string' && HEX.test(o.color2)) Object.assign(out, { width2, color2: o.color2 })
  return out
}

export interface OutlineRing { extent: number; color: string }

// วงที่วาดจริง เรียงนอกสุดก่อน (วาดก่อน = อยู่ใต้); ชิ้นงานพิมพ์พิเศษไม่วาด (เหตุผลเดียวกับเงา)
export function outlineRings(e: { outline?: ShapeOutline; finish?: string }): OutlineRing[] {
  const o = e.outline
  if (!o || e.finish) return []
  const rings: OutlineRing[] = []
  if (o.width2 && o.color2) rings.push({ extent: o.width + o.width2, color: o.color2 })
  rings.push({ extent: o.width, color: o.color })
  return rings
}

// ระยะที่ขอบนอกยื่นพ้นตัวชิ้น (มม.) — เงาคิดจากขอบนอกสุด
export const outlineExtent = (e: { outline?: ShapeOutline; finish?: string }): number => outlineRings(e)[0]?.extent ?? 0

// ---- ลายพื้นในรูปทรง (ผู้ใช้ขอ 9 ธ.ค. 2026; ข้อ 5 ของตารางสไตล์รูปทรง) ----
// ลายซ้ำสีเดียววางทับสีพื้น/ไล่สีของชิ้น ใต้เส้นขอบ ตัดตามรูปทรง; ขนาด = ระยะซ้ำ มม. หมุนได้ ยึดมุมซ้ายบนของกรอบชิ้น (เลื่อน/หมุนไปกับชิ้น)
// รูปทรงของแผ่นลาย (tile) มาจาก `patternTile` ชุดเดียว — SVG `<pattern>` และ canvas createPattern วาดจากข้อมูลนี้
export type ShapePatternKind = 'dots' | 'stripes' | 'grid' | 'checker'
export const SHAPE_PATTERN_KINDS: ShapePatternKind[] = ['dots', 'stripes', 'grid', 'checker']
export interface ShapePattern {
  kind: ShapePatternKind
  color: string
  size: number // ระยะซ้ำ มม.
  angle: number // องศา
}
export const PATTERN_SIZE_RANGE = [2, 40] as const
export const PATTERN_ANGLE_RANGE = [-90, 90] as const
export const PATTERN_DEFAULT_SIZE = 6
export const patternDefaultAngle = (kind: ShapePatternKind): number => (kind === 'stripes' ? 45 : 0)

export function parseShapePattern(raw: unknown): ShapePattern | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  if (!SHAPE_PATTERN_KINDS.includes(o.kind as ShapePatternKind) || typeof o.color !== 'string' || !HEX.test(o.color)) return undefined
  const num = (v: unknown, [lo, hi]: readonly [number, number], dflt: number) =>
    Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v) * 10) / 10)) : dflt
  const kind = o.kind as ShapePatternKind
  return { kind, color: o.color, size: num(o.size, PATTERN_SIZE_RANGE, PATTERN_DEFAULT_SIZE), angle: num(o.angle, PATTERN_ANGLE_RANGE, patternDefaultAngle(kind)) }
}

export interface PatternTile {
  w: number
  h: number
  rects: [number, number, number, number][] // x, y, w, h (มม. ในแผ่นลาย)
  circles: [number, number, number][] // cx, cy, r
}

export function patternTile(p: Pick<ShapePattern, 'kind' | 'size'>): PatternTile {
  const s = p.size
  switch (p.kind) {
    case 'dots': return { w: s, h: s, rects: [], circles: [[s / 2, s / 2, s * 0.2]] }
    case 'stripes': return { w: s, h: s, rects: [[0, 0, s, s * 0.4]], circles: [] }
    case 'grid': {
      const t = Math.max(0.2, s * 0.1)
      return { w: s, h: s, rects: [[0, 0, s, t], [0, 0, t, s]], circles: [] }
    }
    case 'checker': return { w: 2 * s, h: 2 * s, rects: [[0, 0, s, s], [s, s, s, s]], circles: [] }
  }
}

// สีลายเริ่มต้น: ตัดกับสีพื้นของชิ้น (พื้นเข้ม = ขาว, พื้นสว่าง/ไม่มีพื้น = ink)
export function patternDefaultColor(fill: string | undefined): string {
  const m = /^#([0-9a-f]{6})$/i.exec(fill ?? '')
  if (!m) return '#154049'
  const n = parseInt(m[1], 16)
  const luma = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
  return luma < 0.55 ? '#ffffff' : '#154049'
}
