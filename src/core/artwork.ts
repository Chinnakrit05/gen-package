import { keepWithPrevious } from './lineBreak'
import { reanchorBox } from './resizeAnchor'
import type { Dieline, Vec2 } from './types'
import { LETTER_SPACING_RANGE, TEXT_STRETCH_RANGE, TEXT_GRAD_PAINT, parseTextFx, textFxPlan, type TextFx, type TextPaint } from './textFx'
export { TEXT_STROKE_MUL } from './textFx'
import { finishDef, isFinishKind, printsCmyk, type FinishKind } from './finish'
import { outlineExtent, outlineRings, parseShapeFx, parseShapeOutline, parseShapePattern, patternTile, type ShapePattern, resolveShapeFx, shapeFxOffset, shapeFxReach, type ResolvedShapeFx, type ShapeFx, type ShapeOutline } from './shapeFx'
import { IMAGE_BORDER_RANGE, imageColorStages, imageToneFilterId, imageToneFilterSVG, parseImageAdjust, parseImageBorder, parseImageTone, type ImageAdjust, type ImageBorder, type ImageTone } from './imageStyle'
import { bakeTonedSrc, loadStyledImage, opaqueOf, silhouettePath, styledImage, tonedImage } from './imageStyleRender'
import { EDGE_DEPTH_RANGE, EDGE_N_RANGE, SHAPE_EDGE_KINDS, edgeDepthMm, edgeRing, ringPerimeter, type ShapeEdge, type ShapeEdgeKind } from './shapeEdge'

export interface ArtworkPanelAnchor {
  panelId: string
  panelW: number // ขนาดแผงตอนตั้งจุดอ้างอิง
  panelH: number
  u: number // จุดกึ่งกลางชิ้นงานเทียบกับแผง (0..1)
  v: number
  scale: number // ตัวคูณขนาดเทียบกับตอนตั้งจุดอ้างอิง
}

// องค์ประกอบที่แปะบนแผ่นคลี่ (เฟส A: พรีวิวบนจอเท่านั้น ยังไม่เข้าไฟล์ผลิต)
//
// พิกัดเก็บเป็น มม. บนแผ่นคลี่ชุดเดียวกับ dieline เพราะแผ่นคลี่ทำหน้าที่เป็น UV map
// อยู่แล้ว — วางตรงไหนบนแผ่น ก็ไปโผล่ตรงนั้นบนโมเดล 3D เองโดยไม่ต้อง unwrap
//
// image กับ text ใช้ transform ร่วมกัน (x, y มุมซ้ายบนก่อนหมุน + rot องศา หมุนรอบจุดกึ่งกลาง)
// เพื่อให้ลาก/หมุน/ปรับขนาดเขียนครั้งเดียวใช้ได้ทั้งสองชนิด
export interface BaseEl {
  id: string
  x: number // มุมซ้ายบน (ก่อนหมุน) บนแผ่นคลี่ (มม.)
  y: number
  rot: number // องศา หมุนตามเข็มรอบจุดกึ่งกลางกล่อง
  hidden?: boolean // ซ่อน = ไม่เรนเดอร์ทุกที่ (blueprint/3D/export) แต่ยังอยู่ในรายการ
  locked?: boolean // ล็อก = ลาก/หมุน/ลบบน canvas ไม่ได้ (กันเผลอ)
  name?: string // ชื่อที่ผู้ใช้ตั้งเอง (โชว์ในแผงเลเยอร์แทนป้ายอัตโนมัติ)
  groupId?: string // ชิ้นที่ groupId เดียวกัน = กลุ่มเดียวกัน (เลือก/ย้ายพร้อมกัน)
  groupName?: string // ชื่อกลุ่มที่ผู้ใช้ตั้งเอง (เก็บที่สมาชิกทุกชิ้น; ใช้คู่กับ groupId) — PROJECT_FILE_VERSION 45
  cell?: { r: number; c: number; h?: number } // h = ความสูงแถวที่ตั้งไว้ (มม.) เมื่อแถวถูกข้อความดันให้สูงกว่านั้น — ข้อความสั้นลงแล้วหดกลับถึงค่านี้; ช่องของตารางแบบปกติ (แถว/คอลัมน์ นับจาก 0; groupId = ตาราง) — tableOps.ts, PROJECT_FILE_VERSION 42
  flipX?: boolean // พลิกแนวนอน (สะท้อนรอบแกนตั้งผ่านจุดกึ่งกลาง)
  flipY?: boolean // พลิกแนวตั้ง
  opacity?: number // ความทึบ 0..1 (ไม่ใส่ = 1 ทึบเต็ม)
  finish?: FinishKind // งานพิมพ์พิเศษ (ฟอยล์/Spot UV/ปั๊มนูน-จม) — ดู finish.ts
  panelAnchor?: ArtworkPanelAnchor
}

export interface ImageEl extends BaseEl {
  type: 'image'
  src: string // data URL (PNG — รักษาพื้นหลังโปร่งใสของโลโก้)
  aspect: number // กว้าง/สูง ของรูปต้นฉบับ
  w: number // ความกว้างกรอบบนแผ่น (มม.)
  h: number // ความสูงกรอบ (มม.) — ตั้งอิสระเพื่อครอป (เริ่มต้น = w/aspect)
  fit?: 'cover' | 'contain' | 'stretch' // วิธีวางรูปในกรอบ (ไม่ใส่ = cover ครอปให้เต็ม)
  radius?: number // มุมโค้งของกรอบ (มม.)
  circle?: boolean // มาสก์เป็นวงรีตามกรอบ
  maskShape?: 'triangle' | 'polygon' | 'star' // มาสก์เป็นรูปทรง (ทับ circle/radius)
  maskSides?: number // จำนวนด้าน/แฉกของมาสก์ (polygon/star)
  frame?: FrameId // กรอบสำเร็จรูปจากคลัง (ทับ circle/radius/maskShape เมื่อ ≠ 'none')
  cropX?: number // เลื่อนรูปในกรอบครอปแนวนอน (−1..1) — ดับเบิลคลิกแล้วลากปรับ (fit=cover เท่านั้น)
  cropY?: number // เลื่อนรูปในกรอบครอปแนวตั้ง (−1..1)
  cropZoom?: number // ซูมรูปในกรอบครอป (≥1) — สกอลล์/พินช์ตอนอยู่โหมดครอป
  preset?: string // ถ้ามาจากไลบรารีลาย = id พรีเซ็ต (เปลี่ยนสีแล้ว regen src ได้)
  presetColor?: string // สีที่ใช้สร้างลายพรีเซ็ตนี้
  // สไตล์รูปภาพ (ผู้ใช้ขอ 23 ธ.ค. 2026; PROJECT_FILE_VERSION 43) — src เป็นต้นฉบับเสมอ แต่งสีตอนวาด
  tone?: ImageTone // ฟิลเตอร์/ดูโอโทน/สีเดียว
  adjust?: ImageAdjust // ความสว่าง/คอนทราสต์/ความอิ่มสี/อุณหภูมิสี
  border?: ImageBorder // เส้นขอบตามกรอบ/มาสก์ของรูป
  outline?: ShapeOutline // ขอบสติกเกอร์รอบ "ตัวรูปจริง" (alpha)
  fx?: ShapeFx // เงา/เรืองแสงตามรูปร่างจริงของรูป
}

export interface TextEl extends BaseEl {
  type: 'text'
  text: string // รองรับหลายบรรทัดด้วย \n
  color: string
  size: number // ความสูงฟอนต์ (มม.)
  w: number // ความกว้างที่วัดได้ = บรรทัดที่กว้างสุด — คำนวณใหม่เมื่อ text/size/font/weight เปลี่ยน
  font?: string // id ฟอนต์ (ดู FONTS) — ไม่ใส่ = 'noto'
  italic?: boolean
  underline?: boolean
  weight?: number // น้ำหนัก 400/700 — ไม่ใส่ = 400
  align?: 'left' | 'center' | 'right' // จัดชิดหลายบรรทัด — ไม่ใส่ = 'left'
  lh?: number // ตัวคูณระยะบรรทัด — ไม่ใส่ = LINE (1.25)
  strokeColor?: string // สีเส้นขอบตัวอักษร (ไม่ใส่ = ไม่มีขอบ)
  strokeW?: number // ความหนาขอบ (มม.) — ต้องมี strokeColor ด้วย
  shadow?: boolean // (งานเก่า) เงาค่าคงที่ — parse แปลงเป็น fx { kind: 'drop' } แล้ว
  ls?: number // ระยะห่างตัวอักษร (% ขนาดฟอนต์, ลบ = ชิด) — ไม่ใส่ = 0
  grad?: GradientDef // ไล่สีตัวอักษร (แทน color) — เอฟเฟกต์ที่ใช้ "สีตัวอักษร" ใช้ไล่สีนี้ด้วย
  fx?: TextFx // เอฟเฟกต์ข้อความ (เงา/พื้นหลัง/กลวง/ซ้อนเหลื่อม/ขอบสองชั้น) — ดู textFx.ts
  curve?: number // ดัดข้อความเป็นส่วนโค้ง: องศารวมของส่วนโค้ง (+ = โก่งขึ้น, − = โก่งลง; 0 = ตรง)
  sx?: number // ยืด/บีบตัวอักษรแนวนอน (1 = ปกติ, ไม่ใส่ = 1) — w รวมการยืดแล้ว (งานไฟล์ v26; UI ไม่ตั้งแล้ว)
  boxW?: number // กล่องข้อความกว้างคงที่ (มม.) แบบ Canva: ข้อความตัดบรรทัดเองให้พอดีกล่อง ขนาดตัวอักษรไม่เปลี่ยน;
  //              ไม่ใส่ = กว้างตามบรรทัดที่ยาวสุด — มือจับกลางขอบซ้าย-ขวาตั้งค่านี้
}

// ฟอนต์ไทยจาก Google Fonts ที่โฮสต์ในแอป (น้ำหนัก 400/700 อยู่ใน main.tsx)
export const FONTS: { id: string; nameTh: string; css: string }[] = [
  { id: 'noto', nameTh: 'Noto Sans Thai', css: "'Noto Sans Thai'" },
  { id: 'sarabun', nameTh: 'Sarabun', css: "'Sarabun'" },
  { id: 'prompt', nameTh: 'Prompt', css: "'Prompt'" },
  { id: 'kanit', nameTh: 'Kanit', css: "'Kanit'" },
  { id: 'bai-jamjuree', nameTh: 'Bai Jamjuree', css: "'Bai Jamjuree'" },
  { id: 'mitr', nameTh: 'Mitr', css: "'Mitr'" },
  { id: 'chakra-petch', nameTh: 'Chakra Petch', css: "'Chakra Petch'" },
  { id: 'mali', nameTh: 'Mali', css: "'Mali'" },
  { id: 'pridi', nameTh: 'Pridi', css: "'Pridi'" },
  { id: 'kodchasan', nameTh: 'Kodchasan', css: "'Kodchasan'" },
]
export const fontCss = (id?: string) => (FONTS.find((f) => f.id === id) ?? FONTS[0]).css
// สตริง font สำหรับ canvas/measure: "<weight> <px>px <family>, sans-serif"
export const textFont = (e: { size: number; font?: string; weight?: number; italic?: boolean }, s = 1) =>
  `${e.italic ? 'italic ' : ''}${e.weight ?? 400} ${e.size * s}px ${fontCss(e.font)}, sans-serif`

// รูปทรงพื้นฐาน — สี่เหลี่ยม/วงรี/เส้น สำหรับทำแถบสี กรอบ เส้นแบ่ง
// rect,ellipse ใช้ fill (พื้น) + stroke/strokeW (เส้นขอบ); line ใช้ stroke/strokeW (h = ความหนาเส้น)
// ไล่สี: from→to, angle องศา (แนวเชิงเส้น), radial=วงกลมจากกลางออก
// stops (PROJECT_FILE_VERSION 31, การ์ดไล่สี V2 ผู้ใช้ขอ 4 ธ.ค. 2026) = จุดสีหลายจุด + ความทึบต่อจุด; ไม่มี = 2 จุด from@0 → to@1 ทึบ
// ปลายสองข้างยึด from/to เสมอ (`gradStops` เขียนทับสีจุดแรก/สุดท้าย) — โค้ดเดิมที่แก้ from/to ตรง ๆ (V1, AI, เอฟเฟกต์ที่ใช้สีแรก) จึงไม่หลุดจาก stops
export interface GradientStop {
  color: string
  at: number // ตำแหน่ง 0..1
  alpha?: number // ความทึบ 0..1 (ไม่ใส่ = 1)
}
// kind (PROJECT_FILE_VERSION 32): 'angular' ไล่รอบจุดกลาง (เริ่มที่ angle องศา ตามเข็มจากด้านบน) / 'diamond' ข้าวหลามตัดจากกลาง
// — มีค่า = ชนะ radial; linear/radial ยังเก็บแบบเดิม (ไม่มี kind) ให้ตัวอ่านรุ่นเก่าเปิดได้
export interface GradientDef {
  from: string
  to: string
  angle: number
  radial?: boolean
  kind?: 'angular' | 'diamond'
  stops?: GradientStop[]
}
export type GradKind = 'linear' | 'radial' | 'angular' | 'diamond'
export const gradKind = (g: GradientDef): GradKind => g.kind ?? (g.radial ? 'radial' : 'linear')
// ไล่สีที่วาดจากกรอบหน่วย (unit box) แทน gradient ของเบราว์เซอร์ — SVG = pattern เวกเตอร์, canvas = pattern ภาพ
export const gradIsBox = (g: GradientDef) => g.kind === 'angular' || g.kind === 'diamond'
export function gradWithKind(g: GradientDef, kind: GradKind): GradientDef {
  const { radial: _r, kind: _k, ...rest } = g
  return kind === 'radial' ? { ...rest, radial: true } : kind === 'linear' ? rest : { ...rest, kind }
}
export const GRADIENT_MAX_STOPS = 8

// จุดสีที่ใช้วาดจริง เรียงตามตำแหน่ง ≥ 2 จุด (ปลายสองข้างสีตาม from/to)
export function gradStops(g: GradientDef): GradientStop[] {
  const raw = g.stops && g.stops.length >= 2 ? [...g.stops].sort((a, b) => a.at - b.at) : [{ color: g.from, at: 0 }, { color: g.to, at: 1 }]
  const out = raw.map((st) => ({ color: st.color, at: Math.min(1, Math.max(0, st.at)), ...(st.alpha !== undefined && st.alpha < 1 ? { alpha: Math.max(0, st.alpha) } : {}) }))
  out[0] = { ...out[0], color: g.from }
  out[out.length - 1] = { ...out[out.length - 1], color: g.to }
  return out
}

// ตั้งจุดสีใหม่ → GradientDef (from/to = สีปลาย); 2 จุดที่ 0/1 ทึบ = เก็บแบบเดิมไม่มี stops (ไฟล์งานเล็ก/เข้ากับตัวอ่านรุ่นเก่า)
export function gradWithStops(g: GradientDef, stops: readonly GradientStop[]): GradientDef {
  const sorted = [...stops].sort((a, b) => a.at - b.at).slice(0, GRADIENT_MAX_STOPS)
  const { stops: _old, ...rest } = g
  const next: GradientDef = { ...rest, from: sorted[0].color, to: sorted[sorted.length - 1].color }
  const simple = sorted.length === 2 && sorted[0].at === 0 && sorted[1].at === 1 && sorted.every((st) => st.alpha === undefined || st.alpha >= 1)
  return simple ? next : { ...next, stops: sorted.map((st) => ({ color: st.color, at: st.at, ...(st.alpha !== undefined && st.alpha < 1 ? { alpha: st.alpha } : {}) })) }
}

const fmtStop = (n: number) => String(Math.round(n * 10000) / 10000)
// <stop> ของ SVG (ใช้ทุกที่ที่เขียน gradient เป็น SVG: รูปทรง/เส้น/ข้อความ — blueprint และไฟล์ส่งออก)
export function gradStopsSVG(g: GradientDef): string {
  return gradStops(g).map((st) => `<stop offset="${fmtStop(st.at)}" stop-color="${st.color}"${st.alpha !== undefined ? ` stop-opacity="${fmtStop(st.alpha)}"` : ''}/>`).join('')
}

const rgbaOf = (hex: string, alpha: number) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
// จุดสีลง CanvasGradient (canvas → 3D/PDF/contour/เพลต)
export function addGradStops(cg: CanvasGradient, g: GradientDef): CanvasGradient {
  for (const st of gradStops(g)) cg.addColorStop(st.at, st.alpha !== undefined ? rgbaOf(st.color, st.alpha) : st.color)
  return cg
}
// CSS gradient (ตัวอย่างบน UI)
// diamond ใช้ได้กับ `background` (shorthand) เท่านั้น — สี่ส่วนไล่แนวทแยงออกจากกลาง
// มุมไล่สีของงาน: 0° = ซ้ายไปขวา (`gradVec`) แต่ linear-gradient ของ CSS 0° = ล่างขึ้นบน → บวก 90 (T3 รายงานถุงมัทฉะ)
export function gradCss(g: GradientDef, angle = g.angle): string {
  const list = (k = 1) => gradStops(g).map((st) => `${st.alpha !== undefined ? rgbaOf(st.color, st.alpha) : st.color} ${Math.round(st.at * 1000 * k) / 10}%`).join(', ')
  switch (gradKind(g)) {
    case 'radial': return `radial-gradient(circle, ${list()})`
    case 'angular': return `conic-gradient(from ${angle}deg, ${list()})`
    case 'diamond': {
      const last = gradStops(g).at(-1)!
      const end = `${last.alpha !== undefined ? rgbaOf(last.color, last.alpha) : last.color} 100%`
      return (['top left', 'top right', 'bottom left', 'bottom right'] as const).map((to) => `linear-gradient(to ${to}, ${list(0.5)}, ${end}) ${to} / 50% 50% no-repeat`).join(', ')
    }
    default: return `linear-gradient(${(angle + 90) % 360}deg, ${list()})`
  }
}

// ---- ไล่สีแบบกรอบหน่วย (angular / diamond) ----
// affine [a b c d e f] แบบ DOMMatrix: x' = a·x + c·y + e, y' = b·x + d·y + f
export type Affine = [number, number, number, number, number, number]
export const affMul = (A: Affine, B: Affine): Affine => [
  A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5],
]

// ค่า t (0..1) ของจุด (u, v) ในกรอบหน่วย [0,1]² — สูตรเดียวที่ทั้งภาพ canvas และ SVG ใช้
// linear/radial ใช้กับสีพื้นแพ็กเกจที่วาดเป็นภาพเท่านั้น (ชิ้นลายใช้ gradient ของ canvas ตรง ๆ)
export function gradBoxT(g: GradientDef, u: number, v: number): number {
  const x = u - 0.5
  const y = v - 0.5
  const kind = gradKind(g)
  if (kind === 'linear') {
    const gv = gradVec(g.angle)
    const dx = gv.x2 - gv.x1
    const dy = gv.y2 - gv.y1
    return Math.min(1, Math.max(0, ((u - gv.x1) * dx + (v - gv.y1) * dy) / (dx * dx + dy * dy || 1)))
  }
  if (kind === 'radial') return Math.min(1, Math.hypot(x, y) * 2)
  if (kind === 'angular') {
    const deg = (Math.atan2(x, -y) * 180) / Math.PI - (g.angle || 0)
    return (((deg % 360) + 360) % 360) / 360
  }
  return Math.min(1, (Math.abs(x) + Math.abs(y)) * 2) // diamond: แตะกึ่งกลางขอบกรอบที่ t = 1
}

const ANGULAR_WEDGES = 144
// เนื้อหา SVG ของไล่สีในกรอบหน่วย (ใส่ใน <pattern> ที่แปลงกรอบหน่วยไปกรอบชิ้น) — เวกเตอร์ล้วน ไฟล์ผลิตคมทุกขนาด:
// diamond = สี่ส่วน linearGradient (เส้นสีเดียวกันขนานแนวทแยง → ตรงเป๊ะ), angular = ลิ่มสีทึบละเอียด 2.5°;
// crispEdges กันรอยต่อขอบลิ่ม/ส่วนโปร่งเป็นเส้นบาง ๆ (antialias สองชิ้นชนกัน) — ขอบนอกตัดด้วยรูปชิ้นซึ่งยัง antialias ตามปกติ
export function gradBoxContentSVG(g: GradientDef, idPrefix: string): string {
  if (g.kind === 'diamond') {
    const stops = gradStopsSVG(g)
    const q = [[0, 0, 0.25, 0.25], [0.5, 0, 0.75, 0.25], [0, 0.5, 0.25, 0.75], [0.5, 0.5, 0.75, 0.75]] as const
    return (
      `<defs>${q.map(([, , x2, y2], i) => `<linearGradient id="${idPrefix}-q${i}" gradientUnits="userSpaceOnUse" x1="0.5" y1="0.5" x2="${x2}" y2="${y2}">${stops}</linearGradient>`).join('')}</defs>` +
      q.map(([x, y], i) => `<rect x="${x}" y="${y}" width="0.5" height="0.5" fill="url(#${idPrefix}-q${i})" shape-rendering="crispEdges"/>`).join('')
    )
  }
  const R = 0.75 // ครอบมุมกรอบ (0.707)
  const pt = (deg: number) => {
    const r = (deg * Math.PI) / 180
    return `${fmt(0.5 + R * Math.sin(r))} ${fmt(0.5 - R * Math.cos(r))}`
  }
  const step = 360 / ANGULAR_WEDGES
  const start = g.angle || 0
  let out = ''
  for (let i = 0; i < ANGULAR_WEDGES; i++) {
    const a0 = start + i * step
    const { color, alpha } = gradColorAt(g, (i + 0.5) / ANGULAR_WEDGES)
    out += `<path d="M0.5 0.5L${pt(a0)}L${pt(a0 + step)}Z" fill="${color}"${alpha < 1 ? ` fill-opacity="${fmt(alpha)}"` : ''} shape-rendering="crispEdges"/>`
  }
  return out
}
// <pattern> ที่วางกรอบหน่วยลงกรอบ m (พิกัดผู้ใช้) — ข้อความ/อักษรโค้ง
export function gradBoxPatternSVG(g: GradientDef, id: string, m: Affine): string {
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="0" y="0" width="1" height="1" patternTransform="matrix(${m.map(fmt).join(' ')})">${gradBoxContentSVG(g, id)}</pattern>`
}

// canvas: ภาพไล่สีในกรอบหน่วย (แคช) → CanvasPattern ที่ setTransform ลงกรอบชิ้น — 3D/PDF/contour ใช้เส้นทางนี้
const BOX_RASTER_N = 512
const BOX_RASTER_PAD = 2
const boxRasterCache = new Map<string, HTMLCanvasElement>()
function gradBoxRaster(g: GradientDef): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = JSON.stringify([gradKind(g), g.angle, gradStops(g)])
  const hit = boxRasterCache.get(key)
  if (hit) return hit
  const N = BOX_RASTER_N
  const S = N + 2 * BOX_RASTER_PAD
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const LUT = 1024
  const lut = new Uint8ClampedArray((LUT + 1) * 4)
  for (let i = 0; i <= LUT; i++) {
    const { color, alpha } = gradColorAt(g, i / LUT)
    const n = parseInt(color.replace('#', '').slice(0, 6), 16)
    lut.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, Math.round(alpha * 255)], i * 4)
  }
  const img = ctx.createImageData(S, S)
  for (let py = 0; py < S; py++) {
    const v = (py + 0.5 - BOX_RASTER_PAD) / N
    for (let px = 0; px < S; px++) {
      const t = gradBoxT(g, (px + 0.5 - BOX_RASTER_PAD) / N, v)
      const k = Math.round(t * LUT) * 4
      const o = (py * S + px) * 4
      img.data[o] = lut[k]
      img.data[o + 1] = lut[k + 1]
      img.data[o + 2] = lut[k + 2]
      img.data[o + 3] = lut[k + 3]
    }
  }
  ctx.putImageData(img, 0, 0)
  if (boxRasterCache.size > 24) boxRasterCache.delete(boxRasterCache.keys().next().value!)
  boxRasterCache.set(key, canvas)
  return canvas
}
// ---- ไล่สีพื้นแพ็กเกจ (Project.fillGrad) — คลุมกรอบ box (มม.) แบบ objectBoundingBox ทุกชนิด ----
type MmBox = { x0: number; y0: number; x1: number; y1: number }
const boxAffine = (b: MmBox): Affine => [b.x1 - b.x0, 0, 0, b.y1 - b.y0, b.x0, b.y0]
// SVG: paint server ใน user space ของแผ่น (กรอบหน่วย → box ด้วย gradientTransform/patternTransform)
export function fillGradSVGDef(g: GradientDef, id: string, box: MmBox): string {
  const m = boxAffine(box)
  const tr = `matrix(${m.map(fmt).join(' ')})`
  const stops = gradStopsSVG(g)
  switch (gradKind(g)) {
    case 'linear': {
      const v = gradVec(g.angle)
      return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmt(v.x1)}" y1="${fmt(v.y1)}" x2="${fmt(v.x2)}" y2="${fmt(v.y2)}" gradientTransform="${tr}">${stops}</linearGradient>`
    }
    case 'radial':
      return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0.5" cy="0.5" r="0.5" gradientTransform="${tr}">${stops}</radialGradient>`
    default:
      return gradBoxPatternSVG(g, id, m)
  }
}
// canvas (พิกัดแผ่น × s): ภาพไล่สีแคชเดียวกับ angular/diamond — ทุกชนิดใช้สูตร gradBoxT จึงตรงกับ SVG
export function fillGradPaint(ctx: CanvasRenderingContext2D, g: GradientDef, box: MmBox, s: number): CanvasPattern | null {
  return gradBoxPattern(ctx, g, affMul([s, 0, 0, s, 0, 0], boxAffine(box)))
}

// m = กรอบหน่วย → พิกัดผู้ใช้ของ ctx ตอนเติมสี
export function gradBoxPattern(ctx: CanvasRenderingContext2D, g: GradientDef, m: Affine): CanvasPattern | null {
  const img = gradBoxRaster(g)
  const pat = img && ctx.createPattern(img, 'no-repeat')
  if (!pat) return null
  const k = 1 / BOX_RASTER_N
  const o = -BOX_RASTER_PAD / BOX_RASTER_N
  const t = affMul(m, [k, 0, 0, k, o, o])
  pat.setTransform?.(new DOMMatrix(t))
  return pat
}
// สีที่ตำแหน่ง t (ใช้ตอนเพิ่มจุดสีใหม่ระหว่างจุดเดิม) — ผสมแบบ sRGB เหมือน gradient ของเบราว์เซอร์
export function gradColorAt(g: GradientDef, t: number): { color: string; alpha: number } {
  const st = gradStops(g)
  const hex = (h: string) => { const n = parseInt(h.replace('#', '').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  if (t <= st[0].at) return { color: st[0].color, alpha: st[0].alpha ?? 1 }
  for (let i = 1; i < st.length; i++) {
    const a = st[i - 1], b = st[i]
    if (t > b.at) continue
    const k = b.at > a.at ? (t - a.at) / (b.at - a.at) : 0
    const ca = hex(a.color), cb = hex(b.color)
    const c = ca.map((v, j) => Math.round(v + (cb[j] - v) * k))
    return { color: `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`, alpha: (a.alpha ?? 1) + ((b.alpha ?? 1) - (a.alpha ?? 1)) * k }
  }
  const last = st[st.length - 1]
  return { color: last.color, alpha: last.alpha ?? 1 }
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'triangle' | 'polygon' | 'star'
export interface ShapeEl extends BaseEl {
  type: 'shape'
  shape: ShapeKind
  w: number // ความกว้าง/ความยาว (มม.)
  h: number // ความสูง (มม.) — สำหรับ line = ความหนาเส้น
  fill: string // สีพื้น หรือ 'none'
  stroke: string // สีเส้นขอบ หรือ 'none'
  strokeW: number // ความหนาเส้น (มม.)
  grad?: GradientDef // ถ้ามี = ใช้ไล่สีแทนสีพื้นทึบ (เฉพาะรูปทรงมีพื้น)
  sides?: number // จำนวนด้าน/แฉก (polygon/star) — ไม่ใส่ = 6 (polygon) / 5 (star)
  flat?: boolean // polygon หมุนจุดยอดครึ่งช่วง = ด้านแบนอยู่บน (หกเหลี่ยมแนวนอน/แปดเหลี่ยม/สิบเหลี่ยม) — PROJECT_FILE_VERSION 41
  dash?: StrokeDash // เส้นขอบแบบประ: true = ประยาว (เดิม), 'short' ประสั้น, 'dot' จุด — PROJECT_FILE_VERSION 37
  radius?: number // มุมมน (มม.) ของรูปทรงที่มีมุม rect/triangle/polygon/star — วาดจริงไม่เกินครึ่งด้านที่สั้นกว่า
  edge?: ShapeEdge // ขอบตรา ลอน/ฟันเลื่อย/คลื่น (ไม่ใช่ line) — shapeEdge.ts, PROJECT_FILE_VERSION 35
  cutout?: boolean // เจาะทะลุเป็นหน้าต่าง/รู (ไม่ใช่ line) — ไม่พิมพ์หมึก, cutouts.ts, PROJECT_FILE_VERSION 36
  fx?: ShapeFx // เงา/เรืองแสง (shapeFx.ts) — PROJECT_FILE_VERSION 38
  outline?: ShapeOutline // ขอบนอกแบบสติกเกอร์ หนึ่ง/สองชั้น (shapeFx.ts) — PROJECT_FILE_VERSION 39
  pattern?: ShapePattern // ลายพื้นซ้ำทับสีพื้น ใต้เส้นขอบ (shapeFx.ts; ไม่ใช่ line) — PROJECT_FILE_VERSION 40
}

// จุดยอดรูปทรงหลายเหลี่ยม/สามเหลี่ยม/ดาว ในกรอบ w×h กึ่งกลางที่ (0,0) — ใช้ร่วมทุก path
// (canvas ใช้พิกัดกึ่งกลางตรง ๆ; SVG/จอ บวกจุดกึ่งกลางของชิ้นเข้าไป)
export function shapeVertices(shape: ShapeKind, w: number, h: number, sides?: number, flat?: boolean): Vec2[] {
  const rx = w / 2
  const ry = h / 2
  if (shape === 'triangle') return [{ x: 0, y: -ry }, { x: rx, y: ry }, { x: -rx, y: ry }]
  const top = -Math.PI / 2
  if (shape === 'star') {
    const n = Math.max(3, sides ?? 5)
    const inner = 0.42
    const pts: Vec2[] = []
    for (let i = 0; i < n * 2; i++) {
      const a = top + (i * Math.PI) / n
      const r = i % 2 === 0 ? 1 : inner
      pts.push({ x: Math.cos(a) * rx * r, y: Math.sin(a) * ry * r })
    }
    return pts
  }
  // polygon (n เหลี่ยม)
  const n = Math.max(3, sides ?? 6)
  const pts: Vec2[] = []
  // flat = เริ่มครึ่งช่วงถัดไป → ด้านบนเป็นด้านแบน (คลังองค์ประกอบ: หกเหลี่ยมแนวนอน/แปดเหลี่ยม/สิบเหลี่ยม)
  const start = top + (flat ? Math.PI / n : 0)
  for (let i = 0; i < n; i++) {
    const a = start + (i * 2 * Math.PI) / n
    pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry })
  }
  return pts
}

// รูปทรงที่เป็น "รูปปิดมีพื้น" (ไม่ใช่ line) — ใช้ตัดสินใจ fill/gradient/มุมมน
export const isPolyShape = (s: ShapeKind) => s === 'triangle' || s === 'polygon' || s === 'star'

// --- มุมมนของรูปทรงที่มีมุม (ShapeEl.radius) — เส้นรอบรูปชุดเดียวใช้ทั้ง blueprint/ไฟล์ SVG (สตริง path) และ canvas ---
export const hasCorners = (s: ShapeKind) => s === 'rect' || isPolyShape(s)
export const SHAPE_RADIUS_MAX = 500
// รัศมีสูงสุดที่แถบปรับให้เลือก (มม.) = ครึ่งด้านที่สั้นกว่า (สี่เหลี่ยมกลายเป็นแคปซูล/วงกลม)
export const shapeRadiusMax = (w: number, h: number) => Math.floor((Math.min(w, h) / 2) * 10) / 10
interface PathSink {
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void
  closePath(): void
}
// ไล่เส้นรอบรูปมุมมนรอบจุดกึ่งกลาง (0,0) สเกล s เลื่อน (ox, oy): แต่ละมุมตัดเข้าไปตามขอบ c = min(r, ครึ่งขอบสองข้าง)
// แล้วต่อด้วยเบซิเยร์กำลังสามที่ประมาณส่วนโค้งวงกลมสัมผัสขอบทั้งสอง (ความยาวแขนตามมุมหักเลี้ยว)
export function traceRoundedShape(sink: PathSink, e: Pick<ShapeEl, 'shape' | 'w' | 'h' | 'sides' | 'flat' | 'radius'>, s = 1, ox = 0, oy = 0) {
  const hw = e.w / 2
  const hh = e.h / 2
  const v = e.shape === 'rect'
    ? [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }]
    : shapeVertices(e.shape, e.w, e.h, e.sides, e.flat)
  const r = Math.max(0, e.radius ?? 0)
  const n = v.length
  const X = (x: number) => ox + x * s
  const Y = (y: number) => oy + y * s
  for (let i = 0; i < n; i++) {
    const P = v[(i + n - 1) % n]
    const V = v[i]
    const N = v[(i + 1) % n]
    const lp = Math.hypot(P.x - V.x, P.y - V.y) || 1
    const ln = Math.hypot(N.x - V.x, N.y - V.y) || 1
    const up = { x: (P.x - V.x) / lp, y: (P.y - V.y) / lp }
    const un = { x: (N.x - V.x) / ln, y: (N.y - V.y) / ln }
    const c = Math.min(r, lp / 2, ln / 2)
    const S = { x: V.x + up.x * c, y: V.y + up.y * c }
    const E = { x: V.x + un.x * c, y: V.y + un.y * c }
    if (i === 0) sink.moveTo(X(S.x), Y(S.y))
    else sink.lineTo(X(S.x), Y(S.y))
    if (c <= 0) continue
    // มุมภายใน θ → มุมหักเลี้ยว φ = π − θ; รัศมีวง ρ = c·tan(θ/2); แขนควบคุม = 4/3·tan(φ/4)·ρ
    const theta = Math.acos(Math.max(-1, Math.min(1, up.x * un.x + up.y * un.y)))
    const phi = Math.PI - theta
    const arm = (4 / 3) * Math.tan(phi / 4) * c * Math.tan(theta / 2)
    sink.bezierCurveTo(X(S.x - up.x * arm), Y(S.y - up.y * arm), X(E.x - un.x * arm), Y(E.y - un.y * arm), X(E.x), Y(E.y))
  }
  sink.closePath()
}
// สตริง path 'd' ของรูปทรงมุมมน กึ่งกลางที่ (cx, cy)
export function roundedShapeD(e: Pick<ShapeEl, 'shape' | 'w' | 'h' | 'sides' | 'flat' | 'radius'>, cx: number, cy: number): string {
  const f = (n: number) => String(Math.round(n * 1000) / 1000)
  const out: string[] = []
  traceRoundedShape({
    moveTo: (x, y) => out.push(`M${f(x)} ${f(y)}`),
    lineTo: (x, y) => out.push(`L${f(x)} ${f(y)}`),
    bezierCurveTo: (a, b, c, d, x, y) => out.push(`C${f(a)} ${f(b)} ${f(c)} ${f(d)} ${f(x)} ${f(y)}`),
    closePath: () => out.push('Z'),
  }, e, 1, cx, cy)
  return out.join(' ')
}
export const isRounded = (e: ShapeEl) => hasCorners(e.shape) && (e.radius ?? 0) > 0

// --- ขอบตรา (ShapeEl.edge) — เส้นรอบรูปเป็นจุดชุดเดียว ใช้ทั้ง blueprint/ไฟล์ SVG (path) canvas และรวมรูปร่าง ---
type ShapeGeom = Pick<ShapeEl, 'shape' | 'w' | 'h' | 'sides' | 'flat' | 'radius'>
const BASE_ELLIPSE_STEPS = 96
const BASE_CURVE_STEPS = 8
/** เส้นรอบรูปฐาน (ไม่มีขอบตรา) เป็นจุด รอบกึ่งกลาง (0,0) — โค้ง/วงรีแบ่งเป็นช่วงตรง */
export function shapeBaseRing(e: ShapeGeom): Vec2[] {
  const hw = e.w / 2
  const hh = e.h / 2
  if (e.shape === 'ellipse') {
    return Array.from({ length: BASE_ELLIPSE_STEPS }, (_, i) => {
      const a = (i / BASE_ELLIPSE_STEPS) * Math.PI * 2
      return { x: hw * Math.cos(a), y: hh * Math.sin(a) }
    })
  }
  if (hasCorners(e.shape) && (e.radius ?? 0) > 0) {
    const out: Vec2[] = []
    traceRoundedShape({
      moveTo: (x, y) => out.push({ x, y }),
      lineTo: (x, y) => out.push({ x, y }),
      bezierCurveTo: (ax, ay, bx, by, x, y) => {
        const s = out[out.length - 1] ?? { x, y }
        for (let i = 1; i <= BASE_CURVE_STEPS; i++) {
          const t = i / BASE_CURVE_STEPS, u = 1 - t
          out.push({
            x: u * u * u * s.x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x,
            y: u * u * u * s.y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y,
          })
        }
      },
      closePath: () => {},
    }, e)
    return out
  }
  if (isPolyShape(e.shape)) return shapeVertices(e.shape, e.w, e.h, e.sides, e.flat)
  return [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }]
}
export const hasEdge = (e: ShapeEl): e is ShapeEl & { edge: ShapeEdge } => e.shape !== 'line' && !!e.edge
/** เส้นรอบรูปพร้อมขอบตรา รอบกึ่งกลาง (0,0): หดฐานเข้า d แล้วดันลอนออก d — ยอดลอนแตะกรอบ w×h เดิม (กรอบเลือก/snap ไม่เปลี่ยน) */
export function edgedShapeRing(e: ShapeGeom & { edge: ShapeEdge }): Vec2[] {
  const d = edgeDepthMm(e.edge, ringPerimeter(shapeBaseRing(e)), e.w, e.h)
  const inner = shapeBaseRing({
    ...e,
    w: Math.max(0.1, e.w - 2 * d),
    h: Math.max(0.1, e.h - 2 * d),
    ...(e.radius ? { radius: Math.max(0, e.radius - d) } : {}),
  })
  return edgeRing(inner, e.edge, d)
}
/** สตริง path 'd' ของรูปทรงขอบตรา กึ่งกลางที่ (cx, cy) */
export function edgedShapeD(e: ShapeGeom & { edge: ShapeEdge }, cx: number, cy: number): string {
  const f = (n: number) => String(Math.round(n * 1000) / 1000)
  return edgedShapeRing(e).map((p, i) => `${i ? 'L' : 'M'}${f(cx + p.x)} ${f(cy + p.y)}`).join(' ') + ' Z'
}

// แถวสารอาหารในตารางโภชนาการ
export interface NutriRow {
  label: string
  value: string // เช่น "3 ก." / "150 มก."
  rdi?: string // ร้อยละ Thai RDI (ตัวเลขล้วน) — ไม่ใส่ = ไม่โชว์คอลัมน์ %
  indent?: boolean // ย่อหน้า (สารอาหารย่อย)
  bold?: boolean
}

// ตารางข้อมูลโภชนาการ (อย. แบบเต็ม) — เป็น Deco ชนิดหนึ่ง เลเยอร์เดียว แก้ไขได้
// ความสูงคำนวณอัตโนมัติจากจำนวนแถว (elH ใช้ nutritionLayout) — w = ความกว้างตาราง (มม.)
export interface NutritionEl extends BaseEl {
  type: 'nutrition'
  w: number
  serving: string // หนึ่งหน่วยบริโภค
  servings: string // จำนวนหน่วยบริโภคต่อภาชนะ
  energy: string // พลังงานทั้งหมด (กิโลแคลอรี)
  energyFat?: string // พลังงานจากไขมัน
  rows: NutriRow[]
  vitamins: NutriRow[] // วิตามิน/แร่ธาตุ (label + rdi)
  footnote: string
  ink?: string // สีตัวอักษร/เส้น (ไม่ใส่ = ดำ)
  paper?: boolean // วาดพื้นขาว (ไม่ใส่ = true)
  scale?: number // ตัวคูณขนาดตัวอักษร (ไม่ใส่ = 1)
}

// เส้น/รูปเวกเตอร์วาดเอง (Pen tool) — anchor + แขน bezier เก็บแบบ normalized (0..1) ในกรอบ w×h
// จึงย่อ-ขยาย/ย้าย/หมุน ผ่าน x,y,w,h,rot ได้เหมือน shape โดยไม่ต้องแตะพิกัดจุด
export interface PathAnchor {
  nx: number // จุด anchor (สัดส่วนในกรอบ)
  ny: number
  ox?: number // แขนออก (คุมโค้งไปจุดถัดไป) — ไม่มี = มุมตรง
  oy?: number
  ix?: number // แขนเข้า (คุมโค้งจากจุดก่อนหน้า)
  iy?: number
}
export interface PathEl extends BaseEl {
  type: 'path'
  anchors: PathAnchor[]
  /** เส้นรอบรูปเพิ่ม (ปิดเสมอ, พิกัด normalized กรอบเดียวกับ anchors) — มีแล้วเติมแบบ evenodd ได้ทั้งรูและหลายเกาะ;
   *  มาจากรวม/หักลบ/ซ้อนทับรูปร่าง (shapeBoolean.ts) เท่านั้น — เส้นวาดเองมีวงเดียว; PROJECT_FILE_VERSION 34 */
  subpaths?: PathAnchor[][]
  closed: boolean // ปิดรูป (มีพื้นได้) หรือเส้นเปิด
  w: number
  h: number
  fill: string // สีพื้น หรือ 'none' (เส้นเปิดมักเป็น none)
  stroke: string
  strokeW: number
  grad?: GradientDef
  dash?: StrokeDash
  cutout?: boolean // เจาะทะลุ (เฉพาะ path ปิด) — ดู ShapeEl.cutout
  fx?: ShapeFx // เงา/เรืองแสง — ดู ShapeEl.fx
  outline?: ShapeOutline // ขอบนอกแบบสติกเกอร์ — ดู ShapeEl.outline
  pattern?: ShapePattern // ลายพื้น (เฉพาะ path ปิด) — ดู ShapeEl.pattern
}

/** ชิ้นที่ตั้งเป็นรูเจาะ/หน้าต่าง (รูปทรงที่ไม่ใช่เส้น หรือ path ปิด) — เป็นเส้นตัด ไม่พิมพ์หมึก (cutouts.ts) */
export const isCutout = (d: Deco): boolean =>
  ((d.type === 'shape' && d.shape !== 'line') || (d.type === 'path' && d.closed)) && !!d.cutout
/** ชิ้นที่ลงหมึก/วาดในงานพิมพ์ (texture 3D/PDF/SVG/เพลต/ใบสเปก/ชุดสี) — ไม่ซ่อนและไม่ใช่รูเจาะ */
export const isInked = (d: Deco): boolean => !d.hidden && !isCutout(d)

export type Deco = ImageEl | TextEl | ShapeEl | NutritionEl | PathEl

// รูปที่ใช้เป็น "พื้นแพ็กเกจ" (แทน/ทับสีพื้น) — คลุมทั้งแผ่นแล้วครอปตามรูปทรงแผงจริง
// ต่างจาก ImageEl (โลโก้แปะจุดเดียว) ตรงที่รูปนี้ยืดคลุม bounding box ของทุกแผงเป็นผืนเดียว
// fit=cover ครอปให้เต็ม (ค่าเริ่มต้น "พอดี blueprint"); zoom>1 ซูมเข้า; ox/oy เลื่อนกรอบ (-1..1)
export interface FillImage {
  src: string // data URL (JPEG ย่อแล้วฝั่ง client)
  aspect: number // กว้าง/สูง ของรูปต้นฉบับ
  fit?: 'cover' | 'contain' | 'stretch'
  zoom?: number // 1 = พอดีกรอบ; >1 ซูมเข้า (ครอปแคบลง)
  ox?: number // เลื่อนแนวนอน สัดส่วนครึ่งกรอบ (-1..1), ไม่ใส่ = 0 (กึ่งกลาง)
  oy?: number // เลื่อนแนวตั้ง
  rot?: number // องศา หมุนรอบจุดกึ่งกลางกรอบ (ไม่ใส่ = 0)
  opacity?: number // ความทึบ 0..1 (ไม่ใส่ = 1 ทึบเต็ม)
}

/** ขนาดเล็กสุดของชิ้น (มม. ต่อด้าน) — ค่าเดียวทุกชนิด ทั้งพิมพ์ค่าและลาก (T18 รายงาน ai-pilot รอบ 3 เดิม 1/2/3/5 ต่างกัน) */
export const MIN_ITEM_MM = 1
/** ขนาดตัวอักษรที่ตั้งได้ (มม.) */
export const TEXT_SIZE_RANGE: [number, number] = [1, 400]

const LINE = 1.25 // อัตราส่วนความสูงบรรทัดต่อขนาดฟอนต์ (ค่าเริ่มต้น)
export const elW = (e: Deco) => e.w
export const elH = (e: Deco) =>
  e.type === 'image'
    ? e.h
    : e.type === 'text'
      ? textLinesOf(e).length * textLineH(e)
      : e.type === 'nutrition'
        ? nutritionLayout(e).h
        : e.h
export const elCenter = (e: Deco): Vec2 => ({ x: e.x + elW(e) / 2, y: e.y + elH(e) / 2 })

// --- ข้อความหลายบรรทัด: ตัวช่วยที่ทุกเส้นทางเรนเดอร์ (blueprint/3D/SVG/PDF) ใช้ร่วมกัน ---
// ป้องกันไว้: ระหว่าง hot-reload อาจมีชิ้นที่ไม่ใช่ text หลุดเข้ามาชั่วขณะ — กันจอขาว
export const textLinesOf = (e: TextEl): string[] =>
  e.boxW && e.boxW > 0 ? wrappedLines(e) : (e.text ?? '').split('\n')

// --- กล่องข้อความกว้างคงที่: ตัดบรรทัดที่ขอบคำ (Intl.Segmenter แบบคำ — ไทยไม่มีช่องว่างระหว่างคำ) ---
// คำที่ยาวเกินกล่องตัดทีละกลุ่มอักษร; ช่องว่างท้ายบรรทัดทิ้ง; แคชผลเพราะ elH/textRuns ถูกเรียกบ่อย
type WordSegmenter = { segment(s: string): Iterable<{ segment: string }> }
const WordSegmenterCtor = (Intl as unknown as { Segmenter?: new (loc: string, o: { granularity: 'word' }) => WordSegmenter }).Segmenter
const wordSegmenter: WordSegmenter | null = WordSegmenterCtor ? new WordSegmenterCtor('th', { granularity: 'word' }) : null
const words = (s: string): string[] => keepWithPrevious(wordSegmenter ? Array.from(wordSegmenter.segment(s), (x) => x.segment) : s.split(/(\s+)/).filter(Boolean))
const wrapCache = new Map<string, string[]>()

function wrappedLines(e: TextEl): string[] {
  const box = e.boxW as number
  const key = [e.text, e.size, e.font, e.weight, e.italic ? 1 : 0, e.ls ?? 0, box].join('\u0001')
  const hit = wrapCache.get(key)
  if (hit) return hit
  const fits = (s: string) => textLineWidth(e, s.trimEnd()) <= box + 1e-6
  const out: string[] = []
  for (const para of (e.text ?? '').split('\n')) {
    let line = ''
    for (const word of words(para)) {
      if (fits(line + word)) {
        line += word
        continue
      }
      if (line.trim()) out.push(line.trimEnd())
      line = word.trimStart()
      // คำเดียวยาวเกินกล่อง → ตัดทีละกลุ่มอักษร
      while (line && !fits(line)) {
        const gs = graphemes(line)
        let k = 1
        while (k < gs.length && fits(gs.slice(0, k + 1).join(''))) k++
        out.push(gs.slice(0, k).join(''))
        line = gs.slice(k).join('')
      }
    }
    out.push(line.trimEnd())
  }
  if (wrapCache.size > 400) wrapCache.clear()
  wrapCache.set(key, out)
  return out
}
export const textLineH = (e: TextEl): number => e.size * (e.lh ?? LINE)
// จุดยึด SVG ตามการจัดชิด (start/middle/end) + พิกัด x ของจุดยึด (มม. สัมบูรณ์)
export const textAnchor = (e: TextEl): 'start' | 'middle' | 'end' =>
  (e.align ?? 'left') === 'left' ? 'start' : (e.align ?? 'left') === 'right' ? 'end' : 'middle'
export const textAnchorX = (e: TextEl): number =>
  (e.align ?? 'left') === 'left' ? e.x : (e.align ?? 'left') === 'right' ? e.x + e.w : e.x + e.w / 2
// y กึ่งกลางของบรรทัดที่ i (ใช้กับ dominant-baseline central)
export const textLineY = (e: TextEl, i: number): number => e.y + textLineH(e) * (i + 0.5)

// --- ระยะห่างตัวอักษร + การตัดเป็นกลุ่มอักษร (grapheme) ---
// แยกตาม grapheme ไม่ใช่ code point: สระบน/ล่างและวรรณยุกต์ไทย (เช่น "ข้", "ที่") อยู่ก้อนเดียวกับพยัญชนะ
// ไม่งั้นข้อความโค้ง/เว้นระยะจะวางวรรณยุกต์แยกเป็นตัวลอย ๆ
type SegmenterLike = { segment(s: string): Iterable<{ segment: string }> }
const SegmenterCtor = (Intl as unknown as { Segmenter?: new (loc: string, o: { granularity: 'grapheme' }) => SegmenterLike }).Segmenter
const segmenter: SegmenterLike | null = SegmenterCtor ? new SegmenterCtor('th', { granularity: 'grapheme' }) : null
export const graphemes = (s: string): string[] => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s))

// ระยะห่างตัวอักษร (มม.) จาก ls (% ขนาดฟอนต์)
export const textSpacing = (e: { size: number; ls?: number }): number => ((e.ls ?? 0) * e.size) / 100

// ความกว้างบรรทัดหนึ่ง (มม.): ไม่เว้นระยะ = วัดทั้งบรรทัด (มี kerning); เว้นระยะ = ผลรวมกลุ่มอักษร + ระยะระหว่างกลุ่ม
export function textLineWidth(e: { size: number; font?: string; weight?: number; italic?: boolean; ls?: number }, line: string): number {
  const sp = textSpacing(e)
  if (!sp) return measureText(line, e.size, e.font, e.weight, e.italic)
  const gs = graphemes(line)
  const sum = gs.reduce((a, g) => a + measureRaw(g, e.size, e.font, e.weight, e.italic), 0)
  return Math.max(1, sum + sp * Math.max(0, gs.length - 1))
}

// --- ข้อความโค้ง (arc) : เรนเดอร์ทีละกลุ่มอักษรเหมือนกันทั้ง canvas และ SVG ให้ตรงกันเป๊ะ ---
export const isCurvedText = (e: TextEl) => !!e.curve && Math.abs(e.curve) >= 1
const curvedString = (e: TextEl) => textLinesOf(e).join(' ') // โค้งใช้บรรทัดเดียว

// เรขาคณิตส่วนโค้ง (พิกัดท้องถิ่นกึ่งกลางชิ้น): วางอักษรบนวงกลมรัศมี |Rs|, จัดกึ่งกลางแนวตั้งด้วย yOff
// คืนตำแหน่ง+มุมหมุน+ความกว้างของแต่ละกลุ่มอักษร (มม./องศา) — ระยะห่างตัวอักษรนับรวมในความยาวโค้ง
export function curvedGlyphs(e: TextEl): { ch: string; x: number; y: number; rot: number; w: number }[] {
  const chars = graphemes(curvedString(e))
  const widths = chars.map((c) => measureRaw(c, e.size, e.font, e.weight, e.italic))
  const sp = textSpacing(e)
  const total = widths.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1) || 1
  const theta = (Math.max(-300, Math.min(300, e.curve!)) * Math.PI) / 180
  const Rs = total / theta // รัศมีมีเครื่องหมาย (+ โก่งลง/rainbow, − โก่งขึ้น)
  const yOff = (Rs * (1 - Math.cos(theta / 2))) / 2
  const out: { ch: string; x: number; y: number; rot: number; w: number }[] = []
  let d = 0
  for (let i = 0; i < chars.length; i++) {
    const phi = ((d + widths[i] / 2) / total - 0.5) * theta
    out.push({
      ch: chars[i],
      x: Rs * Math.sin(phi),
      y: Rs * (1 - Math.cos(phi)) - yOff,
      rot: (phi * 180) / Math.PI,
      w: widths[i],
    })
    d += widths[i] + sp
  }
  return out
}

// ชิ้นข้อความที่ต้องวาด (พิกัดท้องถิ่น มม., กึ่งกลางชิ้น = 0,0) — ตัววาดทุกทางวางตามรายการนี้
// ข้อความตรงไม่เว้นระยะ = ทีละบรรทัด (จุดยึดตามการจัดชิด); เว้นระยะ = ทีละกลุ่มอักษร (จุดยึดซ้าย);
// โค้ง = ทีละกลุ่มอักษรพร้อมมุมหมุน; ช่องว่างล้วนไม่ต้องวาด
export interface TextRun {
  str: string
  x: number
  y: number
  rot: number
  anchor: 'start' | 'middle' | 'end'
}
export function textRuns(e: TextEl): TextRun[] {
  if (isCurvedText(e)) {
    return curvedGlyphs(e)
      .filter((g) => g.ch.trim())
      .map((g) => ({ str: g.ch, x: g.x, y: g.y, rot: g.rot, anchor: 'middle' as const }))
  }
  const lines = textLinesOf(e)
  const lineH = textLineH(e)
  const totalH = lines.length * lineH
  const align = e.align ?? 'left'
  const sp = textSpacing(e)
  const out: TextRun[] = []
  lines.forEach((ln, i) => {
    const y = -totalH / 2 + lineH * (i + 0.5)
    if (!ln.trim()) return
    if (!sp) {
      const x = align === 'left' ? -e.w / 2 : align === 'right' ? e.w / 2 : 0
      out.push({ str: ln, x, y, rot: 0, anchor: textAnchor(e) })
      return
    }
    const gs = graphemes(ln)
    const ws = gs.map((g) => measureRaw(g, e.size, e.font, e.weight, e.italic))
    const lw = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, gs.length - 1)
    let x = align === 'left' ? -e.w / 2 : align === 'right' ? e.w / 2 - lw : -lw / 2
    gs.forEach((g, k) => {
      if (g.trim()) out.push({ str: g, x, y, rot: 0, anchor: 'start' })
      x += ws[k] + sp
    })
  })
  return out
}

// เส้นใต้ของข้อความตรงที่มีระยะห่างตัวอักษร: ตัวอักษรถูกวางทีละ grapheme (textRuns) ถ้าขีดใต้ทีละตัวเส้นจะขาดเป็นช่วง ๆ
// ตามระยะห่าง (ผู้ใช้แจ้ง 8 ธ.ค. 2026) → คืนแถบเดียวต่อบรรทัด กว้างเท่าบรรทัดจริง (รวมช่องว่าง/ระยะห่าง) พิกัดท้องถิ่นกึ่งกลางชิ้น;
// null = ไม่ต้องวาดแยก (ไม่ขีดเส้นใต้ / ไม่มีระยะห่าง → ขีดพร้อมข้อความ / อักษรโค้ง → ขีดทีละตัว)
// ตำแหน่ง/ความหนาเดียวกับเส้นใต้ของ canvas เดิม (บนสุด = กึ่งกลางบรรทัด + 0.4 ขนาดฟอนต์)
export const underlineThickness = (size: number) => Math.max(0.2, size * 0.055)
export function spacedUnderlines(e: TextEl): { x: number; y: number; w: number; h: number }[] | null {
  if (!e.underline || isCurvedText(e)) return null
  const sp = textSpacing(e)
  if (!sp) return null
  const lines = textLinesOf(e)
  const lineH = textLineH(e)
  const totalH = lines.length * lineH
  const align = e.align ?? 'left'
  const h = underlineThickness(e.size)
  const out: { x: number; y: number; w: number; h: number }[] = []
  lines.forEach((ln, i) => {
    if (!ln.trim()) return
    const gs = graphemes(ln)
    const lw = gs.reduce((a, g) => a + measureRaw(g, e.size, e.font, e.weight, e.italic), 0) + sp * Math.max(0, gs.length - 1)
    if (lw <= 0) return
    const x = align === 'left' ? -e.w / 2 : align === 'right' ? e.w / 2 - lw : -lw / 2
    out.push({ x, y: -totalH / 2 + lineH * (i + 0.5) + e.size * 0.4, w: lw, h })
  })
  return out
}

// กรอบของตัวอักษร (พิกัดท้องถิ่น กึ่งกลางชิ้น = 0,0) — ข้อความตรง = กล่อง w × ความสูงบรรทัดรวม;
// ข้อความโค้ง = รวมกล่องของทุกอักษร (กว้างตามอักษร × สูงหนึ่งบรรทัด) หลังหมุน → ใช้วางกล่องพื้นหลัง/ไล่สี/ขอบเขต filter
export function textLocalBounds(e: TextEl): { x: number; y: number; w: number; h: number } {
  if (!isCurvedText(e)) {
    const h = elH(e)
    return { x: -e.w / 2, y: -h / 2, w: e.w, h }
  }
  const hh = textLineH(e) / 2
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const g of curvedGlyphs(e)) {
    const r = (g.rot * Math.PI) / 180
    const c = Math.cos(r)
    const s = Math.sin(r)
    for (const [u, v] of [[-g.w / 2, -hh], [g.w / 2, -hh], [g.w / 2, hh], [-g.w / 2, hh]]) {
      const x = g.x + u * c - v * s
      const y = g.y + u * s + v * c
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }
  if (!Number.isFinite(x0)) return { x: -e.w / 2, y: -hh, w: e.w, h: 2 * hh }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

// กล่องพื้นหลัง (effect background) ในพิกัดท้องถิ่น: กรอบตัวอักษร + pad, รัศมีมุมตามสัดส่วนครึ่งด้านสั้น
export function textBoxRect(e: TextEl, box: { pad: number; round: number }) {
  const b = textLocalBounds(e)
  const w = b.w + 2 * box.pad
  const h = b.h + 2 * box.pad
  return { x: b.x - box.pad, y: b.y - box.pad, w, h, r: (Math.min(w, h) / 2) * box.round }
}

// ไล่สีตัวอักษร (TextEl.grad) ในพิกัดท้องถิ่น — เส้นไล่คร่อมกรอบตัวอักษรตามมุม (สูตรเดียวกับรูปทรง gradVec),
// วงกลม = จากกลางกรอบถึงครึ่งด้านยาว; SVG ใช้ userSpaceOnUse ด้วยตัวเลขชุดนี้ จึงตรงกับ canvas
export function textGradGeom(e: TextEl):
  | { radial: false; x1: number; y1: number; x2: number; y2: number }
  | { radial: true; cx: number; cy: number; r: number } {
  const b = textLocalBounds(e)
  if (e.grad?.radial) return { radial: true, cx: b.x + b.w / 2, cy: b.y + b.h / 2, r: Math.max(b.w, b.h) / 2 }
  const v = gradVec(e.grad?.angle ?? 90)
  return { radial: false, x1: b.x + v.x1 * b.w, y1: b.y + v.y1 * b.h, x2: b.x + v.x2 * b.w, y2: b.y + v.y2 * b.h }
}
export const textGradId = (id: string) => `tgr-${id}`

type TextGradGeom = ReturnType<typeof textGradGeom>
// ไล่สีในพิกัดของชิ้นที่หมุน (อักษรโค้ง): ทั้ง SVG (gradient อ้างพิกัดของ element ที่มี transform) และ canvas
// (gradient ตีความตาม transform ตอนวาด) จึงต้องแปลงจุดไล่สีเข้าพิกัดอักษรนั้น — การเลื่อน+หมุนไม่บิดไล่สี จึงแปลงแค่จุด
export function runGradGeom(g: TextGradGeom, r: { x: number; y: number; rot: number }): TextGradGeom {
  if (!r.rot) return g
  const a = (-r.rot * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const map = (x: number, y: number) => {
    const u = x - r.x
    const v = y - r.y
    return { x: u * c - v * s, y: u * s + v * c }
  }
  if (g.radial) {
    const p = map(g.cx, g.cy)
    return { radial: true, cx: p.x, cy: p.y, r: g.r }
  }
  const p1 = map(g.x1, g.y1)
  const p2 = map(g.x2, g.y2)
  return { radial: false, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }
}

// angular/diamond ของข้อความ: กรอบหน่วย → กรอบตัวอักษร (พิกัดท้องถิ่นรอบกึ่งกลางชิ้น) — กรอบเดียวกับ textGradGeom
export function textGradBox(e: TextEl): Affine {
  const b = textLocalBounds(e)
  return [b.w, 0, 0, b.h, b.x, b.y]
}
// แปลงกรอบเข้าพิกัดอักษรโค้งที่หมุน (สูตรเดียวกับ runGradGeom: p' = R(−rot)(p − r))
export function runAffine(m: Affine, r: { x: number; y: number; rot: number }): Affine {
  if (!r.rot) return m
  const a = (-r.rot * Math.PI) / 180
  const c = Math.cos(a)
  const sn = Math.sin(a)
  return affMul([c, sn, -sn, c, 0, 0], affMul([1, 0, 0, 1, -r.x, -r.y], m))
}

const fmt = (v: number) => String(Math.round(v * 1000) / 1000)

// SVG ยุบช่องว่างที่ติดกัน/หัวท้ายบรรทัด แต่ canvas (3D/PDF) ไม่ยุบ → สั่งให้คงไว้เฉพาะข้อความที่มีช่องว่างแบบนั้น
// (T2 รายงานกระปุกโลหะ 25 ธ.ค. 2026)
const keepSpaces = (strs: string[]) => (strs.some((x) => /^\s|\s$|\s\s/.test(x)) ? ' xml:space="preserve"' : '')

// ข้อความหนึ่งชั้น (ลงสีชุดเดียว) เป็นสตริง SVG — พิกัดสัมบูรณ์ของแผ่น ไม่รวมการหมุน/พลิก/ความทึบของชิ้น
// stroke วาดก่อน fill เสมอ (ข้อความตรง: paint-order; โค้ง: ชุดอักษรเส้นขอบก่อน แล้วชุดพื้น) ให้ตรงกับ canvas
function textPaintSVG(e: TextEl, runs: TextRun[], p: TextPaint, extra: string, paintOf: (c: string, k?: number) => string): string {
  const c = elCenter(e)
  const uls = spacedUnderlines(e) // มีระยะห่าง → วาดเส้นใต้เองทีละบรรทัด แทน text-decoration ที่ขาดตามตัวอักษร
  const font =
    `font-size="${e.size}" font-weight="${e.weight ?? 400}" font-family="${fontCss(e.font)}, sans-serif"` +
    ` dominant-baseline="central"${e.italic ? ' font-style="italic"' : ''}${e.underline && !uls ? ' text-decoration="underline"' : ''}${keepSpaces(runs.map((r) => r.str))}`
  const strokeA = (k?: number) =>
    p.stroke ? ` stroke="${paintOf(p.stroke, k)}" stroke-width="${fmt(p.strokeW ?? 0)}" stroke-linejoin="round"` : ''
  if (runs.some((r) => r.rot)) {
    const set = (attrs: (k: number) => string) =>
      runs
        .map((r, k) => `<text ${font} text-anchor="${r.anchor}"${attrs(k)} transform="translate(${fmt(c.x + r.x)} ${fmt(c.y + r.y)}) rotate(${fmt(r.rot)})">${xmlEsc(r.str)}</text>`)
        .join('')
    const strokes = p.stroke ? set((k) => ` fill="none"${strokeA(k)}`) : ''
    const fills = p.fill ? set((k) => ` fill="${paintOf(p.fill as string, k)}"`) : ''
    return `<g${extra}>${strokes}${fills}</g>`
  }
  const tspans = runs.map((r) => `<tspan x="${fmt(c.x + r.x)}" y="${fmt(c.y + r.y)}">${xmlEsc(r.str)}</tspan>`).join('')
  const paint = ` fill="${p.fill ? paintOf(p.fill) : 'none'}"${strokeA()}${p.stroke && p.fill ? ' paint-order="stroke"' : ''}`
  const text = `<text ${font} text-anchor="${runs[0]?.anchor ?? textAnchor(e)}"${paint}${uls ? '' : extra}>${tspans}</text>`
  if (!uls) return text
  const rect = (attrs: string) =>
    uls.map((u) => `<rect x="${fmt(c.x + u.x)}" y="${fmt(c.y + u.y)}" width="${fmt(u.w)}" height="${fmt(u.h)}"${attrs}/>`).join('')
  const ulStroke = p.stroke ? rect(` fill="none"${strokeA()}`) : ''
  const ulFill = p.fill ? rect(` fill="${paintOf(p.fill)}"`) : ''
  return `<g${extra}>${ulStroke}${text}${ulFill}</g>`
}

// id ฟิลเตอร์เบลอของชั้นที่ i (เงา) — ต่อชิ้น
export const textFxFilterId = (id: string, i: number) => `tfx-${id}-${i}`

// ข้อความพร้อมเอฟเฟกต์เป็นสตริง SVG (พิกัดสัมบูรณ์, ยังไม่หมุน/พลิก/ความทึบของชิ้น)
// blueprint (DielineSVG) กับไฟล์ SVG ส่งออกใช้ฟังก์ชันนี้ตัวเดียว → หน้าจอกับไฟล์ตรงกัน
export function textInnerSVG(e: TextEl): string {
  const sx = textStretch(e)
  if (sx === 1) return textInnerSVGNatural(e)
  const c = elCenter(e)
  return `<g transform="translate(${fmt(c.x)} 0) scale(${fmt(sx)} 1) translate(${fmt(-c.x)} 0)">${textInnerSVGNatural(unstretchedText(e))}</g>`
}

function textInnerSVGNatural(e: TextEl): string {
  const plan = textFxPlan(e)
  const c = elCenter(e)
  const runs = textRuns(e)
  const out: string[] = []
  // อักษรโค้งมี transform ต่ออักษร → ไล่สีแยกต่ออักษร (แปลงจุดไล่สีเข้าพิกัดอักษร) ไม่งั้นทุกตัวได้สีช่วงเดียวกัน
  const rotated = runs.some((r) => r.rot)
  const gradIdOf = (k?: number) => (rotated && k !== undefined ? `${textGradId(e.id)}-${k}` : textGradId(e.id))
  const paintOf = (col: string, k?: number) =>
    col === TEXT_GRAD_PAINT ? (e.grad ? `url(#${gradIdOf(k)})` : e.color) : col
  const solidOf = (col: string) => (col === TEXT_GRAD_PAINT ? (e.grad?.from ?? e.color) : col)
  if (e.grad) {
    const base = textGradGeom(e)
    const stops = gradStopsSVG(e.grad)
    // พิกัดสัมบูรณ์สำหรับข้อความตรง (tspan อยู่ในพิกัดแผ่น); พิกัดอักษรสำหรับข้อความโค้ง
    const box = gradIsBox(e.grad) ? textGradBox(e) : null
    const grad = e.grad
    const def = (id: string, g: TextGradGeom, ox: number, oy: number, run?: TextRun) =>
      box
        ? gradBoxPatternSVG(grad, id, run ? runAffine(box, run) : affMul([1, 0, 0, 1, ox, oy], box))
        : g.radial
        ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fmt(ox + g.cx)}" cy="${fmt(oy + g.cy)}" r="${fmt(g.r)}">${stops}</radialGradient>`
        : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmt(ox + g.x1)}" y1="${fmt(oy + g.y1)}" x2="${fmt(ox + g.x2)}" y2="${fmt(oy + g.y2)}">${stops}</linearGradient>`
    out.push(
      rotated
        ? `<defs>${runs.map((r, k) => def(gradIdOf(k), runGradGeom(base, r), 0, 0, r)).join('')}</defs>`
        : `<defs>${def(gradIdOf(), base, c.x, c.y)}</defs>`,
    )
  }
  if (plan.box) {
    const r = textBoxRect(e, plan.box)
    out.push(
      `<rect x="${fmt(c.x + r.x)}" y="${fmt(c.y + r.y)}" width="${fmt(r.w)}" height="${fmt(r.h)}" rx="${fmt(r.r)}"` +
        ` fill="${plan.box.color}"${plan.box.alpha < 1 ? ` fill-opacity="${fmt(plan.box.alpha)}"` : ''}/>`,
    )
  }
  const b = textLocalBounds(e)
  plan.under.forEach((l, i) => {
    let extra = l.dx || l.dy ? ` transform="translate(${fmt(l.dx)} ${fmt(l.dy)})"` : ''
    if (l.alpha !== undefined && l.alpha < 1) extra += ` opacity="${fmt(l.alpha)}"`
    const blurred = !!l.blur && l.blur > 0
    if (blurred) {
      // พื้นที่ filter เป็นพิกัดของชั้นเอง (ก่อนเยื้อง) — เผื่อเส้นขอบ + 3σ ไม่งั้นเงาฟุ้งถูกตัดเป็นขอบเหลี่ยม
      const m = (l.strokeW ?? 0) / 2 + 3 * (l.blur as number) + 1
      const id = textFxFilterId(e.id, i)
      out.push(
        `<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="${fmt(c.x + b.x - m)}" y="${fmt(c.y + b.y - m)}"` +
          ` width="${fmt(b.w + 2 * m)}" height="${fmt(b.h + 2 * m)}"><feGaussianBlur stdDeviation="${fmt(l.blur as number)}"/></filter></defs>`,
      )
      extra += ` filter="url(#${id})"`
    }
    // ชั้นเบลอใช้สีทึบเสมอ (canvas เบลอผ่านเงาซึ่งเป็นสีเดียว) — ให้สองทางตรงกัน
    out.push(textPaintSVG(e, runs, l, extra, blurred ? solidOf : paintOf))
  })
  out.push(textPaintSVG(e, runs, plan.main, '', paintOf))
  return out.join('')
}

// สร้าง path สี่เหลี่ยมมุมมน (ไม่พึ่ง ctx.roundRect ที่เบราว์เซอร์เก่าไม่มี)
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

const CANVAS_ALIGN = { start: 'left', middle: 'center', end: 'right' } as const

// วาดข้อความ (อาจหลายบรรทัด/โค้ง/เว้นระยะ) + เอฟเฟกต์ลง canvas — ctx ถูก translate ไปกึ่งกลาง+หมุน+พลิกไว้แล้ว
// พิกัดท้องถิ่น: กึ่งกลางชิ้น = (0,0); ใช้ทั้ง Viewer3D และ export (drawDeco2D) — ลำดับชั้นเดียวกับ textInnerSVG
export function drawText2D(ctx: CanvasRenderingContext2D, e: TextEl, s: number) {
  const sx = textStretch(e)
  if (sx === 1) return drawText2DNatural(ctx, e, s)
  ctx.save()
  ctx.scale(sx, 1) // ctx อยู่ที่กึ่งกลางชิ้นแล้ว → ยืดรอบกึ่งกลาง เหมือน SVG
  drawText2DNatural(ctx, unstretchedText(e), s)
  ctx.restore()
}

function drawText2DNatural(ctx: CanvasRenderingContext2D, e: TextEl, s: number) {
  const plan = textFxPlan(e)
  const runs = textRuns(e)
  const uls = spacedUnderlines(e) // มีระยะห่าง → เส้นใต้แถบเดียวต่อบรรทัด (ไม่ขีดทีละตัว)
  ctx.font = textFont(e, s)
  ctx.textBaseline = 'middle'
  // ไล่สีต่อชิ้น (ข้อความโค้ง = ต่ออักษร ในพิกัดอักษรที่หมุนแล้ว) — ตัวเลขชุดเดียวกับ textInnerSVG
  const baseGrad = e.grad ? textGradGeom(e) : null
  const gradCache = new Map<number, CanvasGradient | CanvasPattern>()
  const gradBox = e.grad && gradIsBox(e.grad) ? textGradBox(e) : null
  const gradFor = (k: number): CanvasGradient | CanvasPattern | null => {
    if (!baseGrad || !e.grad) return null
    let cg = gradCache.get(k)
    if (!cg && gradBox) {
      const pat = gradBoxPattern(ctx, e.grad, affMul([s, 0, 0, s, 0, 0], runs[k].rot ? runAffine(gradBox, runs[k]) : gradBox))
      if (pat) gradCache.set(k, (cg = pat))
    }
    if (!cg) {
      const g = runGradGeom(baseGrad, runs[k])
      cg = g.radial
        ? ctx.createRadialGradient(g.cx * s, g.cy * s, 0, g.cx * s, g.cy * s, g.r * s)
        : ctx.createLinearGradient(g.x1 * s, g.y1 * s, g.x2 * s, g.y2 * s)
      addGradStops(cg, e.grad)
      gradCache.set(k, cg)
    }
    return cg
  }
  const paintOf = (col: string, k: number): string | CanvasGradient | CanvasPattern => (col === TEXT_GRAD_PAINT ? (gradFor(k) ?? e.color) : col)
  const each = (draw: (str: string, px: number, py: number, k: number) => void) => {
    runs.forEach((r, k) => {
      ctx.textAlign = CANVAS_ALIGN[r.anchor]
      if (!r.rot) {
        // ข้อความตรง: ไล่สีอยู่ในพิกัดกึ่งกลางชิ้น (ตำแหน่งชิ้นอยู่ในพิกัดวาด ไม่ได้ translate)
        draw(r.str, r.x * s, r.y * s, k)
        return
      }
      ctx.save()
      ctx.translate(r.x * s, r.y * s)
      ctx.rotate((r.rot * Math.PI) / 180)
      draw(r.str, 0, 0, k)
      ctx.restore()
    })
  }
  // ชั้นที่เยื้องใช้ translate ทั้งชั้น (ไม่ใช่เลื่อนแต่ละชิ้น) ไล่สีจึงเลื่อนตามชั้น เหมือน transform ใน SVG
  const paint = (p: TextPaint, dx: number, dy: number) => {
    ctx.save()
    if (dx || dy) ctx.translate(dx * s, dy * s)
    if (p.stroke) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = (p.strokeW ?? 0) * s
      const col = p.stroke
      each((str, px, py, k) => {
        ctx.strokeStyle = paintOf(col, k)
        ctx.strokeText(str, px, py)
        if (e.underline && !uls) {
          const width = ctx.measureText(str).width
          const start = ctx.textAlign === 'center' ? px - width / 2 : ctx.textAlign === 'right' ? px - width : px
          ctx.strokeRect(start, py + e.size * s * .4, width, Math.max(.2, e.size * .055) * s)
        }
      })
    }
    if (p.fill) {
      const col = p.fill
      each((str, px, py, k) => {
        ctx.fillStyle = paintOf(col, k)
        ctx.fillText(str, px, py)
        if (e.underline && !uls) {
          const width = ctx.measureText(str).width
          const start = ctx.textAlign === 'center' ? px - width / 2 : ctx.textAlign === 'right' ? px - width : px
          ctx.fillRect(start, py + e.size * s * .4, width, Math.max(.2, e.size * .055) * s)
        }
      })
    }
    if (uls) {
      // ไล่สี: ใช้สีของตัวแรก (ข้อความตรงทุกตัวใช้ไล่สีชุดเดียวกันในพิกัดชิ้น)
      if (p.stroke) {
        ctx.strokeStyle = paintOf(p.stroke, 0)
        for (const u of uls) ctx.strokeRect(u.x * s, u.y * s, u.w * s, u.h * s)
      }
      if (p.fill) {
        ctx.fillStyle = paintOf(p.fill, 0)
        for (const u of uls) ctx.fillRect(u.x * s, u.y * s, u.w * s, u.h * s)
      }
    }
    ctx.restore()
  }
  if (plan.box) {
    const r = textBoxRect(e, plan.box)
    ctx.save()
    ctx.globalAlpha *= plan.box.alpha
    ctx.fillStyle = plan.box.color
    roundRectPath(ctx, r.x * s, r.y * s, r.w * s, r.h * s, r.r * s)
    ctx.fill()
    ctx.restore()
  }
  for (const l of plan.under) {
    ctx.save()
    if (l.alpha !== undefined) ctx.globalAlpha *= l.alpha
    if (l.blur && l.blur > 0) {
      // เบลอด้วยเงาของ canvas (ใช้ได้ทุกเบราว์เซอร์ ต่างจาก ctx.filter): วาดตัวต้นแบบไกลออกนอกภาพ แล้วเลื่อน
      // เงากลับมาที่ (dx, dy) — ค่า shadowOffset/Blur เป็นพิกเซลจอ ไม่ตาม transform จึงแปลงเองผ่านเมทริกซ์ปัจจุบัน
      const m = ctx.getTransform()
      const det = m.a * m.d - m.b * m.c || 1
      const scale = Math.sqrt(Math.abs(det))
      const far = (ctx.canvas.width + ctx.canvas.height) * 2 + 10_000
      const vx = (m.d * far) / det // เวกเตอร์ท้องถิ่นที่ไปเป็น (far, 0) บนจอ
      const vy = (-m.b * far) / det
      const solid = (col?: string) => (col === TEXT_GRAD_PAINT ? (e.grad?.from ?? e.color) : col)
      ctx.shadowColor = solid(l.fill ?? l.stroke) ?? '#000000'
      ctx.shadowBlur = 2 * l.blur * s * scale // canvas: σ = shadowBlur / 2
      ctx.shadowOffsetX = m.a * l.dx * s + m.c * l.dy * s - far
      ctx.shadowOffsetY = m.b * l.dx * s + m.d * l.dy * s
      paint({ fill: solid(l.fill), stroke: solid(l.stroke), strokeW: l.strokeW }, vx / s, vy / s)
    } else {
      paint(l, l.dx, l.dy)
    }
    ctx.restore()
  }
  paint(plan.main, 0, 0)
}

// วัดความกว้างข้อความด้วย canvas (ในหน่วย px = มม. เพราะวัดที่สเกล 1:1)
// ใช้ฟอนต์/น้ำหนักเดียวกับที่ render จริง ไม่งั้น bbox/จุดกึ่งกลาง/snap ของข้อความจะเพี้ยน
let measureCtx: CanvasRenderingContext2D | null = null
export function measureText(text: string, size: number, font?: string, weight?: number, italic?: boolean): number {
  if (!measureCtx && typeof document !== 'undefined') measureCtx = document.createElement('canvas').getContext('2d') // ไม่มี DOM (Node/เทสต์) = ประมาณความกว้าง
  if (!measureCtx) return Math.max(1, (text.length || 1) * size * 0.6)
  measureCtx.font = textFont({ size, font, weight, italic })
  return Math.max(1, measureCtx.measureText(text || ' ').width)
}
// ความกว้างจริงไม่ปัดขั้นต่ำ — ใช้วัดทีละกลุ่มอักษร (อักษรแคบ/ช่องว่างกว้างไม่ถึง 1 มม. ได้)
function measureRaw(text: string, size: number, font?: string, weight?: number, italic?: boolean): number {
  if (!text) return 0
  if (!measureCtx && typeof document !== 'undefined') measureCtx = document.createElement('canvas').getContext('2d') // ไม่มี DOM (Node/เทสต์) = ประมาณความกว้าง
  if (!measureCtx) return text.length * size * 0.6
  measureCtx.font = textFont({ size, font, weight, italic })
  return measureCtx.measureText(text).width
}

const FONT_LOAD_SAMPLE = 'กขคง้๊AaZz09'

export async function loadTextFont(font?: string, weight = 400, text = ''): Promise<void> {
  const fonts = document.fonts
  if (!fonts?.load) return
  try {
    await fonts.load(`${weight} 16px ${fontCss(font)}`, FONT_LOAD_SAMPLE + text)
  } catch {
    // ฟอนต์โหลดไม่ได้: ให้ browser ใช้ fallback แทนการค้างแก้ไข/ส่งออก
  }
}

// ฟอนต์ (ตระกูล:น้ำหนัก) ที่งานต้องใช้ตอน rasterize: Noto 400/600/700 เสมอ (ใบสเปก/ตารางโภชนาการ) + ทุกข้อความที่มองเห็น
function requiredFonts(decos: readonly Deco[]): { key: string; font?: string; weight: number; text: string }[] {
  const required = new Map<string, { key: string; font?: string; weight: number; text: string }>()
  const add = (font: string | undefined, weight: number, text: string) => {
    const key = `${font ?? 'noto'}:${weight}`
    const existing = required.get(key)
    if (existing) existing.text += text
    else required.set(key, { key, font, weight, text })
  }
  add(undefined, 400, '')
  add(undefined, 600, '')
  add(undefined, 700, '')
  for (const d of decos) {
    if (d.type === 'text' && !d.hidden) add(d.font, d.weight ?? 400, d.text)
  }
  return [...required.values()]
}

// โหลดเฉพาะฟอนต์ที่งานใช้ก่อน rasterize; ใบสเปกและตารางโภชนาการใช้ Noto เพิ่มเอง
export async function ensureThaiFont(decos: readonly Deco[] = []): Promise<void> {
  await Promise.all(requiredFonts(decos).map(({ font, weight, text }) => loadTextFont(font, weight, text)))
}

// ชุดฟอนต์ที่งานใช้ (ไม่รวมเนื้อความ) — เปลี่ยนเมื่อมีฟอนต์/น้ำหนักใหม่เท่านั้น ใช้เป็น key สั่งวาด texture 3D ใหม่หลังฟอนต์โหลด
export const textFontsKey = (decos: readonly Deco[]): string =>
  requiredFonts(decos).map((f) => f.key).sort().join('|')

// ทุกฟอนต์ที่งานใช้โหลดเสร็จแล้วหรือยัง (document.fonts.check กับตัวอย่างเดียวกับตอนโหลด) — นอก browser ถือว่าพร้อม
export function fontsReady(decos: readonly Deco[]): boolean {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts
  if (!fonts?.check) return true
  return requiredFonts(decos).every(({ font, weight, text }) => {
    try {
      return fonts.check(`${weight} 16px ${fontCss(font)}`, FONT_LOAD_SAMPLE + text)
    } catch {
      return true
    }
  })
}

// อัปเดตความกว้างที่เก็บของ text element หลังแก้ข้อความ/ขนาด/ฟอนต์/น้ำหนัก
// = บรรทัดที่กว้างสุด (รองรับหลายบรรทัด)
export const withTextW = (e: TextEl): TextEl => ({
  ...e,
  // กล่องกว้างคงที่ = กว้างเท่ากล่องเสมอ (บรรทัดตัดเองข้างใน); ไม่งั้นกว้างตามบรรทัดที่ยาวสุด
  w: e.boxW && e.boxW > 0 ? e.boxW : Math.max(...(e.text ?? '').split('\n').map((ln) => textLineWidth(e, ln))) * textStretch(e),
})

// ตัวคูณยืดแนวนอนที่ใช้จริง (ค่าเพี้ยน/ไม่ใส่ = 1)
export const textStretch = (e: TextEl): number =>
  !e.boxW && Number.isFinite(e.sx) && (e.sx as number) > 0 ? (e.sx as number) : 1

// ข้อความเดียวกันแบบไม่ยืด กึ่งกลางเดิม — ตัววาดวางตัวอักษรตามนี้แล้ว scale แนวนอนรอบกึ่งกลาง
function unstretchedText(e: TextEl): TextEl {
  const sx = textStretch(e)
  const w = e.w / sx
  return { ...e, sx: undefined, w, x: e.x + (e.w - w) / 2 }
}

// --- โหลดไฟล์รูป ---
// เก็บลง localStorage รวมกับข้อมูลงาน จึงต้องคุมขนาดไม่ให้ชน quota (~5MB ทั้ง origin)
// แล้วทำให้ save ของทั้งแอปล้มเงียบ ๆ ไปด้วย — ไล่ย่อลงจนกว่าจะเข้าเกณฑ์
// เริ่มที่ 2400 px (≈ ภาพกว้าง 200 มม. ที่ 300 dpi) แล้วไล่ลงจนกว่าจะเข้างบไบต์
// รูปทึบ (ไม่มีส่วนโปร่งใส เช่นรูปถ่าย) เก็บเป็น JPEG คุณภาพสูง — เล็กกว่า PNG หลายเท่า จึงได้ความละเอียด
// สูงในงบเดียวกัน (เดิม PNG ล้วน รูปถ่ายมักถูกย่อเหลือ 640/480 px จนเบลอ)
// รูปที่มีพื้นโปร่งใส (โลโก้) ยังเป็น PNG — JPEG จะฆ่า alpha ทำให้โลโก้ติดกรอบขาว
const MAX_BYTES = 700_000
const SIZES = [2400, 1800, 1200, 900, 640, 480]

function isOpaque(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const d = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return false
  return true
}

export async function loadImageFile(file: File): Promise<{ src: string; aspect: number }> {
  // SVG = เวกเตอร์: เก็บเป็น data URL ตรง ๆ (คมทุกสเกล + ฝังลง .svg/.pdf ได้แบบเวกเตอร์)
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) return loadSVGFile(file)
  const bmp = await createImageBitmap(file)
  const aspect = bmp.width / bmp.height
  let src = ''
  let opaque: boolean | null = null
  for (const max of SIZES) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('เปิด canvas ไม่ได้')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, w, h)
    if (opaque === null) opaque = isOpaque(ctx, w, h) // ตรวจครั้งเดียวที่ขนาดใหญ่สุด
    src = opaque ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png')
    if (src.length <= MAX_BYTES) break
  }
  bmp.close()
  return { src, aspect }
}

// นำเข้าโลโก้แบบเวกเตอร์ (SVG): อ่าน viewBox หาสัดส่วน, ตั้ง width/height เป็นพิกเซล
// (สเกลด้านยาว ~1024) ให้ rasterize ลง canvas (3D/PDF) คมชัดแน่นอนทุก browser,
// แล้วเก็บเป็น data URL ใช้ร่วมกับระบบรูปเดิม (fit/ครอป/มาสก์/ล็อกสัดส่วน) ได้ทั้งหมด
async function loadSVGFile(file: File): Promise<{ src: string; aspect: number }> {
  const text = await file.text()
  // ตัด <script> ออกกันสคริปต์ฝัง (โหลดเป็น <image> ไม่รันอยู่แล้ว แต่กันไว้ชั้นหนึ่ง)
  const clean = text.replace(/<script[\s\S]*?<\/script>/gi, '')
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml')
  const root = doc.documentElement
  if (root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error('ไฟล์ SVG ไม่ถูกต้อง')
  }
  // หาขนาดต้นฉบับจาก viewBox ก่อน ไม่งั้นใช้ width/height (px)
  const vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number).filter((n) => !isNaN(n))
  const wAttr = parseFloat(root.getAttribute('width') || '')
  const hAttr = parseFloat(root.getAttribute('height') || '')
  let vw = vb.length === 4 && vb[2] > 0 ? vb[2] : wAttr
  let vh = vb.length === 4 && vb[3] > 0 ? vb[3] : hAttr
  if (!(vw > 0) || !(vh > 0)) {
    vw = 100
    vh = 100
  }
  const aspect = vw / vh
  // ตั้งขนาดพิกเซลให้ด้านยาว ~1024 เพื่อ raster คม (เก็บ viewBox ไว้ให้พิกัดตรง)
  const scale = 1024 / Math.max(vw, vh)
  root.setAttribute('width', String(Math.round(vw * scale)))
  root.setAttribute('height', String(Math.round(vh * scale)))
  if (vb.length !== 4) root.setAttribute('viewBox', `0 0 ${vw} ${vh}`)
  const out = new XMLSerializer().serializeToString(root)
  const src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(out)))
  if (src.length > MAX_BYTES * 3) throw new Error('ไฟล์ SVG ใหญ่เกินไป')
  return { src, aspect }
}

const bbox = (pts: Vec2[]) => {
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

// แผงที่เป็นหน้าโชว์ของแต่ละแบบกล่อง เรียงตามลำดับความสำคัญ
// mailer ต้องเป็น lid ไม่ใช่ front เพราะ front ของ mailer คือผนังเตี้ย ๆ
// ส่วนแผงบน (lid) คือหน้าที่คนเห็นตอนกล่องปิด
const FACE_PRIORITY = ['lid', 'front', 'side-a']

function showFace(dieline: Dieline) {
  for (const id of FACE_PRIORITY) {
    const p = dieline.panels.find((q) => q.id === id)
    if (p) return p
  }
  return dieline.panels.reduce((best, p) => {
    const a = bbox(p.outline)
    const b = bbox(best.outline)
    return (a.x1 - a.x0) * (a.y1 - a.y0) > (b.x1 - b.x0) * (b.y1 - b.y0) ? p : best
  })
}

export type FaceRect = { x0: number; x1: number; y0: number; y1: number }

// แผ่นผืนเดียวที่มีหลายด้าน (ฟิล์มถุงข้างจีบ/ก้นแบน/หลังกลาง, ฉลากพันรอบ, หลอดรอยต่อข้าง) → กรอบของแต่ละด้าน; กล่อง = [] (แผงละด้าน)
export function filmFaces(dieline: Dieline): (FaceRect & { front: boolean; name: string })[] {
  const holder = (x: number) => {
    const hit = dieline.panels.find((p) => { const b = bbox(p.outline); return x >= b.x0 && x <= b.x1 })
    return bbox((hit ?? dieline.panels[0]).outline)
  }
  if (dieline.faces) {
    return dieline.faces.map((f) => {
      const b = holder(f.x)
      const y = f.h !== undefined ? { y0: f.y - f.h / 2, y1: f.y + f.h / 2 } : { y0: b.y0, y1: b.y1 }
      return { x0: f.x - f.w / 2, x1: f.x + f.w / 2, ...y, front: f.en === 'Front', name: f.en }
    })
  }
  if (dieline.frontX === undefined) return []
  // หลอดรอยต่อข้าง: หน้า = ครึ่งแรก (กึ่งกลาง frontX) หลัง = ที่เหลือ
  const b = holder(dieline.frontX)
  const fold = Math.min(b.x1, 2 * dieline.frontX - b.x0)
  return [{ ...b, x1: fold, front: true, name: 'Front' }, { ...b, x0: fold, front: false, name: 'Back' }]
}

// กรอบของหน้าโชว์: ด้านหน้าของแผ่นหลายด้าน ไม่งั้นกรอบแผงโชว์
function showRegion(dieline: Dieline): FaceRect {
  return filmFaces(dieline).find((f) => f.front) ?? bbox(showFace(dieline).outline)
}

// วางกึ่งกลางหน้าโชว์ ให้กล่องขนาด w×h อยู่กลางแผง
function centerOnFace(dieline: Dieline, w: number, h: number, b: FaceRect = showRegion(dieline)): Vec2 {
  const cx = (b.x0 + b.x1) / 2
  // ชิ้นสูงกว่าแผง (เช่น ตารางโภชนาการบนกล่องเตี้ย) → ชิดขอบบนแผงแทนกึ่งกลาง ไม่ให้หัวตารางล้นออกนอกแผ่น
  const y = h > b.y1 - b.y0 ? b.y0 : (b.y0 + b.y1) / 2 - h / 2
  return { x: cx - w / 2, y }
}

let seq = 0
export const newId = () => `el-${Date.now().toString(36)}-${(seq++).toString(36)}`

export function makeImageEl(dieline: Dieline, src: string, aspect: number): ImageEl {
  const b = faceBounds(dieline)
  const w = Math.max(5, Math.min((b.x1 - b.x0) * 0.5, (b.y1 - b.y0) * 0.5 * aspect))
  const h = w / aspect
  const { x, y } = centerOnFace(dieline, w, h)
  return { id: newId(), type: 'image', src, aspect, w, h, x, y, rot: 0 }
}

// กรอบวาด <image> เมื่อ fit='cover' (ค่าเริ่มต้น): รูปคลุมกรอบ แล้วเลื่อนตาม cropX/cropY (−1..1)
// คืน {x,y,w,h} ที่ aspect ถูกต้อง (วาดด้วย preserveAspectRatio="none" ได้โดยไม่เพี้ยน)
// overflowW/overflowH = ระยะที่รูปล้นกรอบ (ใช้แปลง cropX/cropY ↔ พิกัด)
export function imageCoverRect(e: ImageEl): { x: number; y: number; w: number; h: number; ovw: number; ovh: number } {
  const frameAspect = e.w / e.h
  const wide = e.aspect > frameAspect // รูปกว้างกว่ากรอบ → ล้นแนวนอน
  const zoom = Math.max(1, e.cropZoom ?? 1) // ซูม ≥1 (ต้องคลุมกรอบเสมอ)
  const dw = (wide ? e.h * e.aspect : e.w) * zoom
  const dh = (wide ? e.h : e.w / e.aspect) * zoom
  const ovw = dw - e.w
  const ovh = dh - e.h
  const x = e.x + (e.w - dw) / 2 + ((e.cropX ?? 0) * ovw) / 2
  const y = e.y + (e.h - dh) / 2 + ((e.cropY ?? 0) * ovh) / 2
  return { x, y, w: dw, h: dh, ovw, ovh }
}

// แอตทริบิวต์ <image> (x/y/w/h/preserveAspectRatio) รวม crop offset — ใช้ร่วมทั้ง blueprint และ export
export function imageDrawAttrs(e: ImageEl): { x: number; y: number; w: number; h: number; par: string } {
  if ((e.fit ?? 'cover') === 'cover') {
    const r = imageCoverRect(e)
    return { x: r.x, y: r.y, w: r.w, h: r.h, par: 'none' }
  }
  return { x: e.x, y: e.y, w: e.w, h: e.h, par: imgPAR(e.fit) }
}

// preserveAspectRatio (SVG) ตามโหมด fit
export const imgPAR = (fit?: string) =>
  fit === 'contain' ? 'xMidYMid meet' : fit === 'stretch' ? 'none' : 'xMidYMid slice'
export const maskId = (id: string) => `mask-${id}`

// --- คลังกรอบสำเร็จรูป (frame library) — ลากรูปเข้ากรอบทรงต่าง ๆ แบบ Canva ---
export type FrameId =
  | 'none' | 'circle' | 'rounded' | 'squircle' | 'triangle' | 'diamond'
  | 'pentagon' | 'hexagon' | 'star' | 'heart' | 'arch'
export const FRAMES: { id: FrameId; nameTh: string; nameEn: string }[] = [
  { id: 'none', nameTh: 'ไม่มีกรอบ', nameEn: 'No frame' },
  { id: 'circle', nameTh: 'วงกลม', nameEn: 'Circle' },
  { id: 'rounded', nameTh: 'มุมมน', nameEn: 'Rounded' },
  { id: 'squircle', nameTh: 'มุมมนมาก', nameEn: 'Squircle' },
  { id: 'triangle', nameTh: 'สามเหลี่ยม', nameEn: 'Triangle' },
  { id: 'diamond', nameTh: 'ข้าวหลามตัด', nameEn: 'Diamond' },
  { id: 'pentagon', nameTh: 'ห้าเหลี่ยม', nameEn: 'Pentagon' },
  { id: 'hexagon', nameTh: 'หกเหลี่ยม', nameEn: 'Hexagon' },
  { id: 'star', nameTh: 'ดาว', nameEn: 'Star' },
  { id: 'heart', nameTh: 'หัวใจ', nameEn: 'Heart' },
  { id: 'arch', nameTh: 'ซุ้มโค้ง', nameEn: 'Arch' },
]
const FRAME_IDS = FRAMES.map((f) => f.id)
export const isFrameId = (v: unknown): v is FrameId =>
  typeof v === 'string' && (FRAME_IDS as string[]).includes(v)

// เส้นรอบรูปกรอบในกล่องท้องถิ่น [0,0]-[w,h] (สตริง path 'd') — ใช้ทั้ง clipPath (SVG) และ Path2D (canvas)
export function framePath(id: FrameId, w: number, h: number): string {
  const fmt2 = (n: number) => Math.round(n * 100) / 100
  const poly = (shape: ShapeKind, sides?: number) =>
    shapeVertices(shape, w, h, sides)
      .map((p, i) => `${i ? 'L' : 'M'} ${fmt2(w / 2 + p.x)} ${fmt2(h / 2 + p.y)}`)
      .join(' ') + ' Z'
  const round = (rr: number) => {
    const r = Math.max(0, Math.min(rr, w / 2, h / 2))
    return (
      `M ${fmt2(r)} 0 L ${fmt2(w - r)} 0 A ${fmt2(r)} ${fmt2(r)} 0 0 1 ${fmt2(w)} ${fmt2(r)} ` +
      `L ${fmt2(w)} ${fmt2(h - r)} A ${fmt2(r)} ${fmt2(r)} 0 0 1 ${fmt2(w - r)} ${fmt2(h)} ` +
      `L ${fmt2(r)} ${fmt2(h)} A ${fmt2(r)} ${fmt2(r)} 0 0 1 0 ${fmt2(h - r)} ` +
      `L 0 ${fmt2(r)} A ${fmt2(r)} ${fmt2(r)} 0 0 1 ${fmt2(r)} 0 Z`
    )
  }
  switch (id) {
    case 'circle':
      return `M 0 ${fmt2(h / 2)} A ${fmt2(w / 2)} ${fmt2(h / 2)} 0 1 0 ${fmt2(w)} ${fmt2(h / 2)} A ${fmt2(w / 2)} ${fmt2(h / 2)} 0 1 0 0 ${fmt2(h / 2)} Z`
    case 'rounded':
      return round(Math.min(w, h) * 0.16)
    case 'squircle':
      return round(Math.min(w, h) * 0.42)
    case 'triangle':
      return poly('triangle')
    case 'diamond':
      return poly('polygon', 4)
    case 'pentagon':
      return poly('polygon', 5)
    case 'hexagon':
      return poly('polygon', 6)
    case 'star':
      return poly('star', 5)
    case 'heart':
      return (
        `M ${fmt2(w * 0.5)} ${fmt2(h * 0.3)} C ${fmt2(w * 0.42)} ${fmt2(h * 0.1)} ${fmt2(w * 0.1)} ${fmt2(h * 0.13)} ${fmt2(w * 0.07)} ${fmt2(h * 0.37)} ` +
        `C ${fmt2(w * 0.04)} ${fmt2(h * 0.58)} ${fmt2(w * 0.27)} ${fmt2(h * 0.73)} ${fmt2(w * 0.5)} ${fmt2(h * 0.93)} ` +
        `C ${fmt2(w * 0.73)} ${fmt2(h * 0.73)} ${fmt2(w * 0.96)} ${fmt2(h * 0.58)} ${fmt2(w * 0.93)} ${fmt2(h * 0.37)} ` +
        `C ${fmt2(w * 0.9)} ${fmt2(h * 0.13)} ${fmt2(w * 0.58)} ${fmt2(h * 0.1)} ${fmt2(w * 0.5)} ${fmt2(h * 0.3)} Z`
      )
    case 'arch':
      return `M 0 ${fmt2(h)} L 0 ${fmt2(h * 0.45)} A ${fmt2(w / 2)} ${fmt2(h * 0.45)} 0 0 1 ${fmt2(w)} ${fmt2(h * 0.45)} L ${fmt2(w)} ${fmt2(h)} Z`
    default:
      return ''
  }
}

// กรอบทรง "เรขาคณิต" (วงกลม/ดาว/หลายเหลี่ยม/หัวใจ) ต้องคงสัดส่วน — วาดในสี่เหลี่ยมจัตุรัสกลางกรอบ
// (ไม่งั้นวงกลมจะกลายเป็นวงรีเมื่อกรอบไม่เป็นจัตุรัส); กรอบสี่เหลี่ยม (rounded/squircle/arch) เต็มกรอบตามเดิม
const SQUARE_FRAMES = new Set<FrameId>(['circle', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'heart'])
// path ของกรอบในพิกัดท้องถิ่น + ระยะเยื้อง (ox,oy) ให้อยู่กึ่งกลางกรอบ
export function frameLocal(id: FrameId, w: number, h: number): { d: string; ox: number; oy: number } {
  if (SQUARE_FRAMES.has(id)) {
    const s = Math.min(w, h)
    return { d: framePath(id, s, s), ox: (w - s) / 2, oy: (h - s) / 2 }
  }
  return { d: framePath(id, w, h), ox: 0, oy: 0 }
}

// รูปมีมาสก์ (ไม่ใช่กรอบสี่เหลี่ยมเต็ม)
export const hasImageMask = (e: ImageEl) =>
  (isFrameId(e.frame) && e.frame !== 'none') || !!e.maskShape || !!e.circle || (e.radius ?? 0) > 0

// เส้นรอบกรอบ/มาสก์ของรูปเป็น element SVG (พิกัดแผ่น) — ใช้ทั้ง clipPath และเส้นขอบกรอบรูป
function imageFrameTag(e: ImageEl, attrs = ''): string {
  if (isFrameId(e.frame) && e.frame !== 'none') {
    const { d, ox, oy } = frameLocal(e.frame, e.w, e.h)
    return `<path d="${d}" transform="translate(${e.x + ox} ${e.y + oy})"${attrs}/>`
  }
  if (e.maskShape) {
    const cx = e.x + e.w / 2
    const cy = e.y + e.h / 2
    const pts = shapeVertices(e.maskShape, e.w, e.h, e.maskSides)
      .map((p) => `${cx + p.x},${cy + p.y}`)
      .join(' ')
    return `<polygon points="${pts}"${attrs}/>`
  }
  if (e.circle) return `<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="${e.h / 2}"${attrs}/>`
  const round = e.radius && e.radius > 0 ? ` rx="${e.radius}" ry="${e.radius}"` : ''
  return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}"${round}${attrs}/>`
}

// clipPath (มุมโค้ง/วงรี/กรอบ) เป็นสตริงใส่ใน <defs> — พิกัดจริงบนแผ่น (userSpaceOnUse)
export function imageMaskSVG(e: ImageEl): string {
  return hasImageMask(e) ? `<clipPath id="${maskId(e.id)}">${imageFrameTag(e)}</clipPath>` : ''
}

// ---- สไตล์รูปภาพ (imageStyle.ts / imageStyleRender.ts; ผู้ใช้ขอ 23 ธ.ค. 2026) ----
// ลำดับชั้น: เงา/เรืองแสง → ขอบสติกเกอร์ → รูป (แต่งสี + ตัดตามมาสก์) → เส้นขอบกรอบรูป
/** ค่าเงา/เรืองแสงที่วาดจริงของรูป (สีอัตโนมัติ = สีเดียวที่ตั้งไว้ ไม่งั้นขาว) */
export const resolveImageFx = (e: ImageEl): ResolvedShapeFx | null =>
  resolveShapeFx({ fill: e.tone?.kind === 'solid' && e.tone.color ? e.tone.color : '#ffffff', stroke: 'none', strokeW: 0, fx: e.fx, finish: e.finish })
/** ต้องรู้เส้นรอบตัวรูปจริงไหม (ต้องถอดรหัสรูปก่อนวาดแบบ SVG) */
export const needsSilhouette = (e: Deco): e is ImageEl => e.type === 'image' && (((!!e.outline || !!e.fx) && !e.finish) || (!!e.border && !hasImageMask(e)))

// เส้นขอบรูปที่ไม่ได้ใส่กรอบ/มาสก์ แต่พื้นหลังโปร่งใส (โลโก้วงกลม/ลบพื้นหลังแล้ว) เดินตามรอบนอกของตัวรูป ไม่ใช่กรอบสี่เหลี่ยม
// (ผู้ใช้แจ้ง 23 ธ.ค. 2026) — '' = ใช้กรอบ/มาสก์ตามเดิม
function imageContour(e: ImageEl, img: CanvasImageSource | undefined = styledImage(e.src)): string {
  if (!e.border || hasImageMask(e) || !img || opaqueOf(e.src, img)) return ''
  return imageSilhouette({ ...e, border: undefined }, 0, img, true)
}

// path เส้นรอบตัวรูป (alpha ∩ มาสก์ ∪ เส้นขอบกรอบ) ขยายออก extent มม. — พิกัดกึ่งกลางชิ้น ใช้ร่วม SVG/canvas
function imageSilhouette(e: ImageEl, extent: number, img: CanvasImageSource | undefined = styledImage(e.src), outer = false): string {
  if (!img) return ''
  // เส้นขอบที่เดินตามตัวรูป = ตัวรูปขยายออกครึ่งความหนาเส้น
  if (e.border && imageContour(e, img)) return imageSilhouette({ ...e, border: undefined }, extent + e.border.w / 2, img, outer)
  // ขนาดมาตรฐานด้านยาว 100 ปัด 0.1 (= 0.1% ของชิ้น) — ความกว้าง/สูงที่ปัดตอนลากย่อขยายจึงยังตรงแคชเดิม
  const unit = Math.max(e.w, e.h) / 100
  const n1 = (v: number) => Math.round((v / unit) * 10) / 10
  const plain: ImageEl = {
    ...e, w: n1(e.w), h: n1(e.h), tone: undefined, adjust: undefined, outline: undefined, fx: undefined,
    ...(e.radius ? { radius: n1(e.radius) } : {}),
    ...(e.border ? { border: { color: '#000000', w: n1(e.border.w) } } : {}),
  }
  const b = (plain.border?.w ?? 0) / 2
  const geo = [plain.w, plain.h, e.aspect, e.fit, e.cropX, e.cropY, e.cropZoom, plain.radius, e.circle, e.maskShape, e.maskSides, e.frame, b].join(',')
  return silhouettePath(e.src, geo, { x: plain.w / 2 + b, y: plain.h / 2 + b }, extent / unit, unit, (ctx, s) => drawImageBody(ctx, img, plain, s), outer)
}

/** ชั้นใต้รูป (เงา/เรืองแสง + ขอบสติกเกอร์) — blueprint กับไฟล์ SVG ใช้สตริงเดียวกัน; '' ถ้ายังไม่ได้โหลดรูป (loadImageStyles) */
export function imageUnderSVG(e: ImageEl): string {
  const fx = resolveImageFx(e)
  const rings = outlineRings(e)
  if (!fx && !rings.length) return ''
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  const layer = (d: string, color: string) => d && `<path d="${d}" fill="${color}" fill-rule="evenodd" transform="translate(${fmt(cx)} ${fmt(cy)})"/>`
  const pad = (e.border?.w ?? 0) / 2
  return (fx ? fxLayerSVG(e, fx, pad, layer(imageSilhouette(e, outlineExtent(e)), fx.color)) : '') +
    rings.map((r) => layer(imageSilhouette(e, r.extent), r.color)).join('')
}

/** <defs> ของรูป: มาสก์ + filter โทนสี ('' = ไม่มี) */
export function imageDefsSVG(e: ImageEl): string {
  const inner = imageMaskSVG(e) + imageToneFilterSVG(e.id, imageColorStages(e))
  return inner && `<defs>${inner}</defs>`
}
export const imageFilterUrl = (e: ImageEl): string | undefined =>
  imageColorStages(e).length ? `url(#${imageToneFilterId(e.id)})` : undefined

/** เส้นขอบรูป (วาดทับรูป คร่อมเส้นมาสก์ หรือรอบนอกตัวรูปเมื่อพื้นหลังโปร่งใส) */
export function imageBorderSVG(e: ImageEl): string {
  const b = e.border
  if (!b) return ''
  const line = ` fill="none" stroke="${b.color}" stroke-width="${b.w}"${dashAttr({ dash: b.dash, strokeW: b.w })}`
  const d = imageContour(e)
  if (d) return `<path d="${d}" transform="translate(${fmt(e.x + e.w / 2)} ${fmt(e.y + e.h / 2)})"${line} stroke-linejoin="round"/>`
  return imageFrameTag(e, `${line} stroke-linejoin="${sharpFrame(e) ? 'round' : 'miter'}"`)
}
const sharpFrame = (e: ImageEl) => !!e.maskShape || (isFrameId(e.frame) && e.frame !== 'none')

/** โหลดรูปที่ต้องใช้เส้นรอบตัวรูปให้พร้อมก่อนสร้าง SVG */
export async function loadImageStyles(decos: readonly Deco[]): Promise<void> {
  await Promise.all(decos.filter(needsSilhouette).map((d) => loadStyledImage(d.src)))
}
/** สำเนาสำหรับไฟล์ SVG: รูป raster ที่แต่งสี → ฝังพิกเซลที่แต่งแล้ว (ไม่พึ่ง filter ของโปรแกรมโรงพิมพ์); เวกเตอร์คง filter */
export async function bakeImageTones(decos: readonly Deco[]): Promise<Deco[]> {
  return Promise.all(decos.map(async (d) => {
    if (d.type !== 'image' || d.hidden) return d
    const src = await bakeTonedSrc(d.src, imageColorStages(d), d.aspect)
    if (!src) return d
    const { tone: _t, adjust: _a, ...rest } = d
    return { ...rest, src }
  }))
}

// วาดรูปลง canvas ตามกรอบ+โหมด fit+มาสก์+สไตล์ — ctx ถูก translate ไปกึ่งกลาง+หมุน+พลิกไว้แล้ว
export function drawImageFit(ctx: CanvasRenderingContext2D, img: CanvasImageSource, e: ImageEl, s: number) {
  const fx = resolveImageFx(e)
  const rings = outlineRings(e)
  if (ctx.globalAlpha < 1 && (fx || rings.length || e.border)) return drawImageGroup(ctx, img, e, s)
  const fill = (d: string, color: string) => {
    if (!d) return
    ctx.save()
    ctx.scale(s, s)
    ctx.fillStyle = color
    ctx.fill(new Path2D(d), 'evenodd')
    ctx.restore()
  }
  if (fx) withFxLayer2D(ctx, fx, s, () => fill(imageSilhouette(e, outlineExtent(e), img), fx.color))
  for (const r of rings) fill(imageSilhouette(e, r.extent, img), r.color)
  drawImageBody(ctx, img, e, s)
}

// ความทึบ < 1 กับรูปหลายชั้น: วาดทั้งชุดทึบลงแผ่นพักก่อนแล้วค่อยลดความทึบ (เหมือน <g opacity> ของ SVG — ขอบไม่โผล่ทะลุรูป)
let groupPad: HTMLCanvasElement | null = null
function drawImageGroup(ctx: CanvasRenderingContext2D, img: CanvasImageSource, e: ImageEl, s: number) {
  // เฉพาะช่วงที่ชิ้นนี้กินบนแผ่น — ไฟล์ผลิตความละเอียดสูงแผ่นใหญ่ได้ถึง 100M px ไม่สำรองซ้ำทั้งแผ่น
  const m = ctx.getTransform()
  const fx = resolveImageFx(e)
  const reach = Math.hypot(e.w, e.h) / 2 + (e.border?.w ?? 0) + outlineExtent(e) + (fx ? shapeFxReach(fx) : 0) + 1
  const r = reach * s * Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d))
  const x0 = Math.max(0, Math.floor(m.e - r))
  const y0 = Math.max(0, Math.floor(m.f - r))
  const w = Math.min(ctx.canvas.width, Math.ceil(m.e + r)) - x0
  const h = Math.min(ctx.canvas.height, Math.ceil(m.f + r)) - y0
  if (w <= 0 || h <= 0) return
  groupPad ??= document.createElement('canvas')
  groupPad.width = w // ตั้งขนาด = ล้างแผ่น
  groupPad.height = h
  const g = groupPad.getContext('2d')
  if (!g) return
  g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0)
  drawImageFit(g, img, e, s)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(groupPad, x0, y0)
  ctx.restore()
}

// ตัวรูป (แต่งสี + มาสก์) + เส้นขอบกรอบรูป
function drawImageBody(ctx: CanvasRenderingContext2D, img: CanvasImageSource, e: ImageEl, s: number) {
  const b = e.border
  drawImagePixels(ctx, img, e, s)
  if (!b) return
  const d = imageContour(e, img)
  ctx.save()
  ctx.strokeStyle = b.color
  if (d) {
    ctx.scale(s, s)
    ctx.lineWidth = b.w
    ctx.lineJoin = 'round'
    setCanvasDash(ctx, { dash: b.dash, strokeW: b.w }, 1)
    ctx.stroke(new Path2D(d))
    ctx.restore()
    return
  }
  ctx.lineWidth = b.w * s
  ctx.lineJoin = sharpFrame(e) ? 'round' : 'miter'
  setCanvasDash(ctx, { dash: b.dash, strokeW: b.w }, s)
  if (isFrameId(e.frame) && e.frame !== 'none') ctx.stroke(framePath2D(e, e.frame, s))
  else {
    traceImageMask(ctx, e, s)
    ctx.stroke()
  }
  ctx.restore()
}
// กรอบสำเร็จรูป: path ท้องถิ่น (เยื้อง ox,oy ให้อยู่กึ่งกลาง) → พิกัดกึ่งกลาง×สเกล ด้วย DOMMatrix
function framePath2D(e: ImageEl, frame: FrameId, s: number): Path2D {
  const { d, ox, oy } = frameLocal(frame, e.w, e.h)
  const p = new Path2D()
  p.addPath(new Path2D(d), new DOMMatrix([s, 0, 0, s, (ox - e.w / 2) * s, (oy - e.h / 2) * s]))
  return p
}
// เส้นรอบมาสก์แบบพื้นฐาน (รูปทรง/วงรี/มุมโค้ง; ไม่มีมาสก์ = กรอบสี่เหลี่ยม) เป็น path ปัจจุบันของ ctx
function traceImageMask(ctx: CanvasRenderingContext2D, e: ImageEl, s: number) {
  const hw = (e.w / 2) * s
  const hh = (e.h / 2) * s
  ctx.beginPath()
  if (e.maskShape) {
    shapeVertices(e.maskShape, e.w, e.h, e.maskSides).forEach((p, i) =>
      i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s),
    )
    ctx.closePath()
  } else if (e.circle) ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2)
  else if (e.radius && e.radius > 0 && ctx.roundRect) ctx.roundRect(-hw, -hh, hw * 2, hh * 2, Math.min(e.radius * s, hw, hh))
  else ctx.rect(-hw, -hh, hw * 2, hh * 2)
}

function drawImagePixels(ctx: CanvasRenderingContext2D, raw: CanvasImageSource, e: ImageEl, s: number) {
  const hw = (e.w / 2) * s
  const hh = (e.h / 2) * s
  const stages = imageColorStages(e)
  const img = stages.length
    ? tonedImage(raw, e.src, stages, Math.max(hw, hh * e.aspect) * 2 * Math.max(1, e.cropZoom ?? 1), e.aspect)
    : raw
  ctx.save()
  // มาสก์
  if (isFrameId(e.frame) && e.frame !== 'none' && typeof Path2D !== 'undefined') {
    ctx.clip(framePath2D(e, e.frame, s))
  } else if (e.maskShape || e.circle || (e.radius && e.radius > 0)) {
    traceImageMask(ctx, e, s)
    ctx.clip()
  }
  const fit = e.fit ?? 'cover'
  if (fit === 'stretch') {
    ctx.drawImage(img, -hw, -hh, hw * 2, hh * 2)
  } else {
    const frameAspect = e.w / e.h
    const wide = fit === 'cover' ? e.aspect > frameAspect : e.aspect < frameAspect
    const zoom = fit === 'cover' ? Math.max(1, e.cropZoom ?? 1) : 1
    const dw = (wide ? hh * 2 * e.aspect : hw * 2) * zoom
    const dh = (wide ? hh * 2 : (hw * 2) / e.aspect) * zoom
    // เลื่อนรูปในกรอบครอป (เฉพาะ cover ที่มีส่วนล้น) ตาม cropX/cropY
    const cdx = fit === 'cover' ? ((e.cropX ?? 0) * (dw - hw * 2)) / 2 : 0
    const cdy = fit === 'cover' ? ((e.cropY ?? 0) * (dh - hh * 2)) / 2 : 0
    ctx.drawImage(img, -dw / 2 + cdx, -dh / 2 + cdy, dw, dh)
  }
  ctx.restore()
}

export function makeTextEl(dieline: Dieline, text: string): TextEl {
  const b = faceBounds(dieline)
  // ขนาดตามด้านที่แคบกว่าของแผง และข้อความเริ่มต้นไม่เกิน 90% ของความกว้าง (U4 รายงาน ai-pilot รอบ 3 — เดิมคิดจากความสูงอย่างเดียว กล่องกว้าง 54 มม. ได้ตัวอักษร 19 มม.)
  const fw = b.x1 - b.x0
  const wide = measureText(text, 10) / 10
  const size = Math.max(3, Math.floor(Math.min(fw * 0.16, (b.y1 - b.y0) * 0.12, wide > 0 ? (fw * 0.9) / wide : Infinity) * 2) / 2)
  const w = measureText(text, size)
  const { x, y } = centerOnFace(dieline, w, size * LINE)
  return { id: newId(), type: 'text', text, color: '#222222', size, w, x, y, rot: 0 }
}

// ชื่อที่โชว์ในแผงเลเยอร์ — ใช้ชื่อที่ตั้งเองก่อน ไม่งั้น fallback ตามชนิด
export function decoLabel(e: Deco, lang: 'th' | 'en' = 'th'): string {
  const en = lang === 'en'
  if (e.name && e.name.trim()) return e.name
  if (e.type === 'image') return en ? 'Image' : 'รูป'
  if (e.type === 'text') return e.text || (en ? 'Text' : 'ข้อความ')
  if (e.type === 'nutrition') return en ? 'Nutrition table' : 'ตารางโภชนาการ'
  if (e.type === 'path') return e.closed ? (en ? 'Drawn shape' : 'รูปวาด') : (en ? 'Drawn line' : 'เส้นวาด')
  const names: Record<ShapeKind, [string, string]> = {
    rect: ['สี่เหลี่ยม', 'Rectangle'],
    ellipse: ['วงกลม', 'Ellipse'],
    line: ['เส้น', 'Line'],
    triangle: ['สามเหลี่ยม', 'Triangle'],
    polygon: ['หลายเหลี่ยม', 'Polygon'],
    star: ['ดาว', 'Star'],
  }
  const n = names[e.shape]
  return n ? n[en ? 1 : 0] : en ? 'Shape' : 'รูปทรง'
}

/**
 * ป้ายของทุกชิ้นในแผงเลเยอร์ — ชิ้นที่ยังไม่ได้ตั้งชื่อและป้ายซ้ำกัน (รูปวาด/สี่เหลี่ยม หลายสิบชิ้น) ต่อเลขตามลำดับวาด
 * ข้อความใช้เนื้อความของมันเอง ไม่ต่อเลข
 */
export function layerLabels(decos: readonly Deco[], lang: 'th' | 'en' = 'th'): Map<string, string> {
  const auto = (d: Deco) => d.type !== 'text' && !d.name?.trim()
  const total = new Map<string, number>()
  for (const d of decos) if (auto(d)) total.set(decoLabel(d, lang), (total.get(decoLabel(d, lang)) ?? 0) + 1)
  const used = new Map<string, number>()
  return new Map(decos.map((d) => {
    const label = decoLabel(d, lang)
    if (!auto(d) || (total.get(label) ?? 0) < 2) return [d.id, label]
    const n = (used.get(label) ?? 0) + 1
    used.set(label, n)
    return [d.id, `${label} ${n}`]
  }))
}

export function makeShapeEl(dieline: Dieline, shape: ShapeKind): ShapeEl {
  const b = faceBounds(dieline)
  const fw = b.x1 - b.x0
  const fh = b.y1 - b.y0
  if (shape === 'line') {
    const w = Math.max(10, fw * 0.5)
    const strokeW = Math.max(1, Math.round(fh * 0.02))
    const { x, y } = centerOnFace(dieline, w, strokeW)
    return { id: newId(), type: 'shape', shape, w, h: strokeW, fill: 'none', stroke: '#222222', strokeW, x, y, rot: 0 }
  }
  // ทุกรูปทรงเริ่มในกรอบจัตุรัส 1:1 (สี่เหลี่ยมจัตุรัส/วงกลมกลมจริง/หลายเหลี่ยม/ดาวสมมาตร) — ผู้ใช้ยืดเองได้ภายหลัง
  // (เดิมสี่เหลี่ยม = 40% กว้าง × 30% สูงของหน้าโชว์ → ผืนผ้าตามสัดส่วนหน้า ผู้ใช้แจ้ง 1 ธ.ค. 2026);
  // ขนาดอิงด้านที่สั้นกว่าของหน้าโชว์ ไม่ล้นหน้าแบน/เตี้ย
  const w = Math.max(10, Math.min(fw * 0.4, fh * 0.6))
  const h = w
  const { x, y } = centerOnFace(dieline, w, h)
  const base = { id: newId(), type: 'shape' as const, shape, w, h, fill: '#2f8a99', stroke: 'none', strokeW: 0, x, y, rot: 0 }
  return shape === 'star' ? { ...base, sides: 5 } : shape === 'polygon' ? { ...base, sides: 6 } : base
}

// จัดองค์ประกอบให้อยู่กลางด้านที่มันอยู่ (คงขนาด/มุมเดิม) — หลุดนอกแผ่น = กลับมากลางหน้าโชว์
export function recenter(dieline: Dieline, e: Deco): Deco {
  const f = frameRect(e)
  const p = centerOnFace(dieline, f.w, f.h, sideOf(dieline, e))
  return { ...e, x: e.x + p.x - f.x, y: e.y + p.y - f.y }
}

// ฉลากพันรอบขวด: ด้านหน้า = ครึ่งเส้นรอบวง แต่มองตรง ๆ อ่านได้แค่ ±60° (1/3 รอบ เท่ากับช่วงที่ AI ใช้ใน labelFrontZone)
const WRAP_VISIBLE = 2 / 3
// กรอบอ้างอิงขนาดของชิ้นใหม่ = ด้านหน้าที่มองเห็น ไม่ล้นแผง (U2 รายงาน ai-pilot รอบ 3 — เดิมคิดจากทั้งผืนที่พันรอบ วงกลมใหม่จึงกว้างกว่าขวด)
export function faceBounds(dieline: Dieline): FaceRect {
  const r = showRegion(dieline)
  const b = bbox(showFace(dieline).outline)
  const cx = (r.x0 + r.x1) / 2
  const wrap = dieline.panels.some((p) => p.id === 'label') && dieline.panels.some((p) => p.id === 'glue')
  const half = Math.min(cx - b.x0, b.x1 - cx, ((r.x1 - r.x0) / 2) * (wrap ? WRAP_VISIBLE : 1))
  return half > 0 ? { x0: cx - half, x1: cx + half, y0: r.y0, y1: r.y1 } : r
}

// ด้านที่ชิ้นอยู่ (T4 รายงาน ai-pilot รอบ 3 — เดิมจัดแนวเทียบแผงโชว์เสมอ ชิ้นบนด้านหลังจึงข้ามไปหน้า):
// กึ่งกลางชิ้นตกบนด้าน/แผงไหนใช้อันนั้น → ไม่ตกบนแผงใด = แผงที่กรอบชิ้นทับมากสุด → อยู่นอกแผ่น = หน้าโชว์
export function sideOf(dieline: Dieline, e: Deco): FaceRect {
  const f = frameRect(e)
  const cx = f.x + f.w / 2
  const cy = f.y + f.h / 2
  const boxes = dieline.panels.map((p) => bbox(p.outline))
  if (boxes.some((b) => cy >= b.y0 && cy <= b.y1)) {
    const face = filmFaces(dieline).find((r) => cx >= r.x0 && cx <= r.x1)
    if (face) return face
  }
  const at = dieline.panels.findIndex((p) => pointInRing({ x: cx, y: cy }, p.outline))
  if (at >= 0) return boxes[at]
  let best: FaceRect | null = null
  let area = 0
  for (const b of boxes) {
    const a = Math.max(0, Math.min(b.x1, f.x + f.w) - Math.max(b.x0, f.x)) * Math.max(0, Math.min(b.y1, f.y + f.h) - Math.max(b.y0, f.y))
    if (a > area) { area = a; best = b }
  }
  return best ?? showRegion(dieline)
}

function pointInRing(p: Vec2, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

// จัดแนวชิ้นเทียบขอบของด้านที่ชิ้นอยู่ (`sideOf`; แบบ Illustrator "Align to Artboard") — คงขนาด/มุมเดิม
// อ้าง bbox ที่ยังไม่หมุน (x,y,w,h) เหมือน snap/recenter เพื่อให้ผลตรงกันทั้งระบบ
export function alignToFace(dieline: Dieline, e: Deco, mode: AlignMode): Deco {
  const b = sideOf(dieline, e)
  const { w, h, ...from } = frameRect(e)
  let { x, y } = from
  if (mode === 'left') x = b.x0
  else if (mode === 'hcenter') x = (b.x0 + b.x1) / 2 - w / 2
  else if (mode === 'right') x = b.x1 - w
  else if (mode === 'top') y = b.y0
  else if (mode === 'vcenter') y = (b.y0 + b.y1) / 2 - h / 2
  else if (mode === 'bottom') y = b.y1 - h
  return { ...e, x: e.x + x - from.x, y: e.y + y - from.y }
}

// ชิ้นที่ปุ่มสีหลักลงที่ "เส้น" ไม่ใช่สีพื้น: เส้นตรง และเส้นปากกาเปิดที่พื้นไม่มีทางเห็น (สองจุดไม่มีแขน);
// เลือกหลายชิ้น (ไม่มีปุ่มสีเส้นแยก) นับเส้นเปิดที่ยังไม่มีสีพื้นด้วย — T3 รายงาน Chips ai-pilot (25 ธ.ค. 2026)
export function paintsStroke(d: Deco, multi = false): boolean {
  if (d.type === 'shape') return d.shape === 'line'
  if (d.type !== 'path' || d.closed || d.subpaths?.length) return false
  if (d.anchors.length <= 2 && d.anchors.every((a) => a.ox === undefined && a.ix === undefined)) return true
  return multi && !d.grad && (!d.fill || d.fill === 'none')
}

// ขนาดข้อความเปลี่ยน (ขนาดตัวอักษร/ฟอนต์/น้ำหนัก/ระยะห่าง/พิมพ์แก้) → วางใหม่ให้จุดยึดไม่เลื่อน (T7 รายงาน ai-pilot รอบ 3)
// จัดกลาง = คงกึ่งกลาง, ชิดขวา = คงขอบขวา, ชิดซ้าย = คงขอบซ้าย; ชิ้นที่อยู่กึ่งกลางด้านของมันพอดี (เช่นเพิ่งเพิ่ม) = คงกึ่งกลางทุกแบบ
// แนวตั้งคงขอบบน (บรรทัดใหม่งอกลงล่าง) ยกเว้นอยู่กึ่งกลางด้าน/ช่องตาราง/อักษรโค้ง — ส่ง dieline = null ตอนพิมพ์แก้ ไม่ดูกึ่งกลางด้าน
const CENTERED_TOL = 0.5
export function reflowText(dieline: Dieline | null, prev: TextEl, next: TextEl): TextEl {
  if (next.x !== prev.x || next.y !== prev.y || next.rot !== prev.rot || next.boxW !== prev.boxW) return next
  const from = { x: prev.x, y: prev.y, w: prev.w, h: elH(prev) }
  const to = { w: next.w, h: elH(next) }
  if (Math.abs(from.w - to.w) < 1e-9 && Math.abs(from.h - to.h) < 1e-9) return next
  const side = dieline ? sideOf(dieline, prev) : null
  const near = (a: number, b: number) => Math.abs(a - b) < CENTERED_TOL
  const curved = isCurvedText(next)
  const midX = curved || next.align === 'center' || (!!side && near(from.x + from.w / 2, (side.x0 + side.x1) / 2))
  const midY = curved || (!!side && (!!prev.cell || near(from.y + from.h / 2, (side.y0 + side.y1) / 2)))
  const pos = reanchorBox(from, to, prev.rot, { sx: midX ? 0 : next.align === 'right' ? 1 : -1, sy: midY ? 0 : -1 })
  return { ...next, x: pos.x, y: pos.y }
}

// --- เลือกหลายชิ้น + จัดกลุ่ม ---

export const newGroupId = (): string => `g-${newId()}`

// ขยายชุด id ที่เลือกให้ครอบ "ทั้งกลุ่ม" ของแต่ละชิ้น (คงลำดับตาม decos)
export function expandGroups(decos: Deco[], ids: Iterable<string>): string[] {
  const picked = new Set(ids)
  const groups = new Set<string>()
  for (const d of decos) if (picked.has(d.id) && d.groupId) groups.add(d.groupId)
  return decos
    .filter((d) => picked.has(d.id) || (d.groupId !== undefined && groups.has(d.groupId)))
    .map((d) => d.id)
}

// กรอบรวม (bbox) ของชิ้นที่เลือก — null ถ้าไม่มี
export function selectionBounds(
  decos: Deco[],
  ids: Iterable<string>,
): { x0: number; x1: number; y0: number; y1: number } | null {
  const sel = new Set(ids)
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  let n = 0
  for (const e of decos) {
    if (!sel.has(e.id)) continue
    n++
    const f = frameRect(e)
    x0 = Math.min(x0, f.x)
    x1 = Math.max(x1, f.x + f.w)
    y0 = Math.min(y0, f.y)
    y1 = Math.max(y1, f.y + f.h)
  }
  return n ? { x0, x1, y0, y1 } : null
}

// กรอบของเส้นวาดตามเส้นโค้งจริง (สัดส่วนของ w,h — จุดสุดขอบของเบซิเยร์ ไม่ใช่แค่ตำแหน่งจุด)
export function pathCurveBounds(e: Pick<PathEl, 'anchors' | 'closed' | 'subpaths'>): FaceRect {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
  const add = (x: number, y: number) => {
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x)
    b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y)
  }
  const at = (p: number, q: number, r: number, s: number, t: number) => {
    const u = 1 - t
    return u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s
  }
  // t ใน (0,1) ที่อนุพันธ์ของเบซิเยร์กำลังสามเป็นศูนย์
  const extremes = (p: number, q: number, r: number, s: number): number[] => {
    const A = -p + 3 * q - 3 * r + s
    const B = 2 * (p - 2 * q + r)
    const C = q - p
    const roots = Math.abs(A) < 1e-12 ? (Math.abs(B) < 1e-12 ? [] : [-C / B]) : (() => {
      const D = B * B - 4 * A * C
      return D < 0 ? [] : [(-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)]
    })()
    return roots.filter((t) => t > 0 && t < 1)
  }
  const ring = (a: PathAnchor[], closed: boolean) => {
    for (const p of a) add(p.nx, p.ny)
    for (let i = closed ? 0 : 1; i < a.length; i++) {
      const p = a[(i - 1 + a.length) % a.length]
      const q = a[i]
      const out = p.ox != null && p.oy != null
      const into = q.ix != null && q.iy != null
      if (!out && !into) continue
      const X = [p.nx, out ? p.ox! : p.nx, into ? q.ix! : q.nx, q.nx] as const
      const Y = [p.ny, out ? p.oy! : p.ny, into ? q.iy! : q.ny, q.ny] as const
      for (const t of [...extremes(...X), ...extremes(...Y)]) add(at(...X, t), at(...Y, t))
    }
  }
  ring(e.anchors, e.closed)
  if (e.closed) for (const r of e.subpaths ?? []) ring(r, true)
  return b
}

// กรอบที่ตาเห็นของชิ้น (กรอบเลือก/มือจับ/ดูดเข้าแนว/จัดแนว/ขนาดในแผง): ส่วนใหญ่ = x,y,w,h ของชิ้น
// เส้นวาด = ครอบส่วนโค้งที่พองออกนอกจุด, อักษรโค้ง = ครอบตัวอักษรจริง (T16/T17 รายงาน ai-pilot รอบ 3) — คำนวณตอนใช้ ไม่แก้ข้อมูลงาน
// localFrame = เทียบกึ่งกลางชิ้น ก่อนหมุน (รวมพลิก); frameRect = พิกัดแผ่นแบบกรอบที่หมุนรอบ "กึ่งกลางของกรอบเอง" ด้วย e.rot
export function localFrame(e: Deco): { x: number; y: number; w: number; h: number } {
  let b: { x: number; y: number; w: number; h: number }
  if (e.type === 'text' && isCurvedText(e)) b = textLocalBounds(e)
  else if (e.type === 'path') {
    const u = pathCurveBounds(e)
    // เส้นตรงแนวนอน/ตั้งไม่มีความหนากรอบ → อย่างน้อย 1 มม. ให้จับได้
    b = { x: (u.x0 - 0.5) * e.w, y: (u.y0 - 0.5) * e.h, w: Math.max(1, (u.x1 - u.x0) * e.w), h: Math.max(1, (u.y1 - u.y0) * e.h) }
  } else {
    const w = elW(e)
    const h = elH(e)
    return { x: -w / 2, y: -h / 2, w, h }
  }
  return { ...b, x: e.flipX ? -b.x - b.w : b.x, y: e.flipY ? -b.y - b.h : b.y }
}
export function frameRect(e: Deco): { x: number; y: number; w: number; h: number } {
  if (e.type !== 'path' && !(e.type === 'text' && isCurvedText(e))) return { x: e.x, y: e.y, w: elW(e), h: elH(e) }
  const b = localFrame(e)
  const c = elCenter(e)
  const r = (e.rot * Math.PI) / 180
  const dx = b.x + b.w / 2
  const dy = b.y + b.h / 2
  return { x: c.x + dx * Math.cos(r) - dy * Math.sin(r) - b.w / 2, y: c.y + dx * Math.sin(r) + dy * Math.cos(r) - b.h / 2, w: b.w, h: b.h }
}

// ชุดที่เลือกหลุดออกนอกแผ่นทั้งชุด (มองไม่เห็นบนแบบ เช่นพิมพ์ X = 1750) → ระยะที่ต้องเลื่อนให้กลับเข้าแผ่น; ยังเห็นอยู่ = null
export function offSheet(sheet: { width: number; height: number }, decos: Deco[], ids: Iterable<string>): { dx: number; dy: number } | null {
  const b = rotatedSelectionBounds(decos, ids)
  if (!b || (b.x1 > 0 && b.y1 > 0 && b.x0 < sheet.width && b.y0 < sheet.height)) return null
  const back = (a: number, z: number, size: number) => (z - a >= size ? (size - z - a) / 2 : a < 0 ? -a : z > size ? size - z : 0)
  return { dx: back(b.x0, b.x1, sheet.width), dy: back(b.y0, b.y1, sheet.height) }
}

// มุมทั้งสี่ของชิ้นหลังหมุน (พิกัดแผ่นคลี่) — ใช้หากรอบรวมที่ครอบชิ้นเอียงได้จริง
export function decoCorners(e: Deco): Vec2[] {
  const f = frameRect(e)
  const { w, h } = f
  const c = { x: f.x + w / 2, y: f.y + h / 2 }
  const r = (e.rot * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([dx, dy]) => ({ x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }))
}

// กรอบรวมแนวแกนของชิ้นที่เลือก "รวมการหมุน" (กรอบปรับทั้งกลุ่ม/ลากคลุมเลือก) — null ถ้าไม่มี
export function rotatedSelectionBounds(
  decos: Deco[],
  ids: Iterable<string>,
): { x0: number; x1: number; y0: number; y1: number } | null {
  const sel = new Set(ids)
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const e of decos) {
    if (!sel.has(e.id)) continue
    for (const p of decoCorners(e)) {
      x0 = Math.min(x0, p.x)
      x1 = Math.max(x1, p.x)
      y0 = Math.min(y0, p.y)
      y1 = Math.max(y1, p.y)
    }
  }
  return Number.isFinite(x0) ? { x0, x1, y0, y1 } : null
}

// ชิ้นที่กรอบลากคลุม (สี่เหลี่ยมแนวแกนบนแผ่นคลี่) "แตะ" — วัดจากกรอบรวมของชิ้นหลังหมุน; ข้ามชิ้นที่ซ่อน
export function decosInRect(decos: Deco[], r: { x0: number; x1: number; y0: number; y1: number }): string[] {
  return decos
    .filter((e) => {
      if (e.hidden) return false
      const b = rotatedSelectionBounds([e], [e.id])
      return !!b && b.x0 <= r.x1 && b.x1 >= r.x0 && b.y0 <= r.y1 && b.y1 >= r.y0
    })
    .map((e) => e.id)
}

// ย่อ/ขยายหรือหมุน "ทั้งชุดที่เลือก" เป็นก้อนเดียว
// scale: ทุกชิ้นย่อขยายด้วยตัวคูณ k รอบจุดตรึง (ax, ay) — ขนาด/ตัวอักษร/เส้นขอบ/มุมโค้ง/กล่องข้อความคูณ k, มุมหมุนเดิม
// rotate: จุดกึ่งกลางของแต่ละชิ้นหมุนรอบ (cx, cy) และมุมของชิ้นบวกเพิ่มเท่ากัน
export type SelectionTransform =
  | { kind: 'scale'; k: number; ax: number; ay: number }
  | { kind: 'rotate'; deg: number; cx: number; cy: number }

// ขนาดกรอบ มุมโค้ง และเส้นขอบกรอบของรูป ย่อขยายพร้อมกัน (เส้นขอบแบบเดียวกับ strokeW ของรูปทรง)
const scaleImage = (e: ImageEl, k: number): Partial<ImageEl> => ({
  w: e.w * k, h: e.h * k,
  ...(e.radius !== undefined ? { radius: e.radius * k } : {}),
  ...(e.border ? { border: { ...e.border, w: clampNum(Math.round(e.border.w * k * 100) / 100, IMAGE_BORDER_RANGE[0], IMAGE_BORDER_RANGE[1]) } } : {}),
})
const scaleCell = (e: Deco, k: number) => (e.cell?.h !== undefined ? { cell: { ...e.cell, h: e.cell.h * k } } : {})
function scaleOne(e: Deco, k: number): Deco {
  switch (e.type) {
    case 'image':
      return { ...e, ...scaleImage(e, k) }
    case 'text':
      return {
        ...e,
        size: e.size * k,
        w: e.w * k,
        ...(e.strokeW !== undefined ? { strokeW: e.strokeW * k } : {}),
        ...(e.boxW !== undefined ? { boxW: e.boxW * k } : {}),
      }
    case 'shape':
    case 'path':
      return { ...e, ...scaleCell(e, k), w: e.w * k, h: e.h * k, strokeW: e.strokeW * k }
    case 'nutrition':
      return { ...e, w: e.w * k }
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100

export function transformSelection(decos: Deco[], ids: Iterable<string>, op: SelectionTransform): Deco[] {
  const sel = new Set(ids)
  return decos.map((e) => {
    if (!sel.has(e.id)) return e
    const c = elCenter(e)
    if (op.kind === 'scale') {
      const next = scaleOne(e, op.k)
      const nc = { x: op.ax + (c.x - op.ax) * op.k, y: op.ay + (c.y - op.ay) * op.k }
      return { ...next, x: r2(nc.x - elW(next) / 2), y: r2(nc.y - elH(next) / 2) }
    }
    const r = (op.deg * Math.PI) / 180
    const dx = c.x - op.cx
    const dy = c.y - op.cy
    const nc = { x: op.cx + dx * Math.cos(r) - dy * Math.sin(r), y: op.cy + dx * Math.sin(r) + dy * Math.cos(r) }
    const rot = Math.round((((e.rot + op.deg) % 360) + 540) % 360 - 180)
    return { ...e, rot, x: r2(nc.x - elW(e) / 2), y: r2(nc.y - elH(e) / 2) }
  })
}

// แถวในแผงเลเยอร์ (บนสุด = หน้าสุด): กลุ่มที่มี ≥ 2 ชิ้นได้แถวหัวกลุ่ม ณ ตำแหน่งชิ้นบนสุดของกลุ่ม แล้วตามด้วยสมาชิกทั้งหมด
// (ย่อหน้า) เรียงตามลำดับวาด — สมาชิกที่ไม่ได้อยู่ติดกันใน array ก็ถูกรวบมาไว้ใต้หัวกลุ่มเดียว
export type LayerRow = { kind: 'head'; groupId: string; name?: string; members: Deco[] } | { kind: 'item'; d: Deco; inGroup: boolean }
export function layerRows(decos: Deco[]): LayerRow[] {
  const rev = [...decos].reverse()
  const seen = new Set<string>()
  const rows: LayerRow[] = []
  for (const d of rev) {
    const gid = d.groupId
    if (!gid) {
      rows.push({ kind: 'item', d, inGroup: false })
      continue
    }
    if (seen.has(gid)) continue
    seen.add(gid)
    const members = rev.filter((x) => x.groupId === gid)
    if (members.length < 2) {
      rows.push({ kind: 'item', d, inGroup: false })
      continue
    }
    const name = members.find((x) => x.groupName)?.groupName
    rows.push({ kind: 'head', groupId: gid, ...(name ? { name } : {}), members })
    for (const m of members) rows.push({ kind: 'item', d: m, inGroup: true })
  }
  return rows
}

// ชุดที่เลือกเป็น "กลุ่มเดียวครบทั้งกลุ่ม" อยู่แล้วหรือไม่ — จัดกลุ่มซ้ำ/ยืนยันโหมดเลือกหลายรายการข้ามได้
export function isWholeGroup(decos: Deco[], ids: string[]): boolean {
  if (ids.length < 2) return false
  const sel = decos.filter((d) => ids.includes(d.id))
  const gid = sel[0]?.groupId
  if (!gid || sel.length !== ids.length || sel.some((d) => d.groupId !== gid)) return false
  return decos.filter((d) => d.groupId === gid).length === ids.length
}

// จัดแนวชิ้นที่เลือกเทียบ "กรอบรวมของสิ่งที่เลือก" (Illustrator align-to-selection)
export function alignInSelection(decos: Deco[], ids: Iterable<string>, mode: AlignMode): Deco[] {
  const b = selectionBounds(decos, ids)
  if (!b) return decos
  const sel = new Set(ids)
  return decos.map((e) => {
    if (!sel.has(e.id)) return e
    const { w, h, ...from } = frameRect(e)
    let { x, y } = from
    if (mode === 'left') x = b.x0
    else if (mode === 'hcenter') x = (b.x0 + b.x1) / 2 - w / 2
    else if (mode === 'right') x = b.x1 - w
    else if (mode === 'top') y = b.y0
    else if (mode === 'vcenter') y = (b.y0 + b.y1) / 2 - h / 2
    else if (mode === 'bottom') y = b.y1 - h
    return { ...e, x: e.x + x - from.x, y: e.y + y - from.y }
  })
}

// ทำซ้ำเป็นแพตเทิร์นกริด (step & repeat) — คืนเฉพาะ "สำเนา" (ไม่รวมเซลล์ต้นฉบับ 0,0)
// สำเนาทั้งหมด (และควรรวมต้นฉบับ) ใช้ groupId เดียวกัน = เป็นกลุ่มเดียว ย้าย/ลบทั้งชุดได้
export interface StepRepeatOpt {
  cols: number
  rows: number
  dx: number // ระยะห่างแนวนอน (มม.)
  dy: number // ระยะห่างแนวตั้ง (มม.)
  brick?: boolean // สลับฟันปลา: แถวคี่เยื้อง dx/2
  groupId?: string // บังคับ groupId (ไม่ใส่ = สร้างใหม่)
}
export function stepRepeat(decos: Deco[], ids: Iterable<string>, opt: StepRepeatOpt): Deco[] {
  const sel = new Set(ids)
  const src = decos.filter((d) => sel.has(d.id))
  if (!src.length) return []
  const cols = Math.min(40, Math.max(1, Math.floor(opt.cols)))
  const rows = Math.min(40, Math.max(1, Math.floor(opt.rows)))
  const gid = opt.groupId ?? newGroupId()
  const copies: Deco[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue // เซลล์ต้นฉบับ ไม่ทำซ้ำ
      const ox = c * opt.dx + (opt.brick && r % 2 === 1 ? opt.dx / 2 : 0)
      const oy = r * opt.dy
      for (const e of src) copies.push({ ...cloneDeco(e, ox, oy), groupId: gid })
      if (copies.length > 600) return copies // กันสร้างเยอะเกิน
    }
  }
  return copies
}

// กระจายให้กึ่งกลางห่างเท่ากันตามแกน (ต้องเลือก ≥ 3 ชิ้น) — ชิ้นหัว-ท้ายอยู่กับที่
export function distribute(decos: Deco[], ids: Iterable<string>, axis: 'h' | 'v'): Deco[] {
  const sel = new Set(ids)
  const chosen = decos.filter((d) => sel.has(d.id))
  if (chosen.length < 3) return decos
  const centerOf = (e: Deco) => (axis === 'h' ? e.x + elW(e) / 2 : e.y + elH(e) / 2)
  const sorted = [...chosen].sort((a, b) => centerOf(a) - centerOf(b))
  const first = centerOf(sorted[0])
  const step = (centerOf(sorted[sorted.length - 1]) - first) / (sorted.length - 1)
  const target = new Map<string, number>()
  sorted.forEach((e, i) => target.set(e.id, first + step * i))
  return decos.map((e) => {
    const c = target.get(e.id)
    if (c === undefined) return e
    return axis === 'h' ? { ...e, x: c - elW(e) / 2 } : { ...e, y: c - elH(e) / 2 }
  })
}

// สำเนาองค์ประกอบ (id ใหม่ เยื้องเล็กน้อยให้เห็นว่าเป็นชิ้นใหม่) — สำเนาแสดง+แก้ได้เสมอ
export function cloneDeco(e: Deco, dx = 5, dy = 5): Deco {
  return {
    ...e,
    id: newId(),
    x: e.x + dx,
    y: e.y + dy,
    hidden: false,
    locked: false,
    // path: คัดลอก anchors เป็นชุดใหม่ กันแก้ไขไปกระทบต้นฉบับ
    ...(e.type === 'path' ? { anchors: e.anchors.map((a) => ({ ...a })), ...(e.subpaths ? { subpaths: e.subpaths.map((r) => r.map((a) => ({ ...a }))) } : {}) } : {}),
  }
}

// แปลงจุดยอด shape เป็น UV บนผ้าใบขนาดเท่าแผ่นคลี่
// X = x ของแผ่น, Y = -y ของแผ่น (Viewer3D สร้าง shape ด้วย (pt.x, -pt.y))
// CanvasTexture flipY=true → v=1 คือแถวบนสุดของผ้าใบ ต้องตรงกับ y=0 ของแผ่น จึงได้ v = 1 + Y/สูง
// พลาดตรงนี้เมื่อไหร่รูปจะกลับหัวหรือเลื่อนไปคนละแผง
export function sheetUV(X: number, Y: number, width: number, height: number): [number, number] {
  return [X / width, 1 + Y / height]
}

const xmlEsc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// สีพื้นทั้งแผ่น (flood color) = เติมสีลงพื้นที่ของทุกแผงจริง (ไม่ใช่ทั้งสี่เหลี่ยม)
// เพราะช่องว่างระหว่างแฟลปไม่ใช่กระดาษ ไม่ควรมีสี — แผงต่อกันสนิทจึงคลุมทั้งชิ้นพอดี
export function fillSVGLayer(dieline: Dieline, color: string | null, grad?: GradientDef | null): string {
  if (!color && !grad) return ''
  const paint = grad ? 'url(#fill-grad)' : color
  const defs = grad ? `    <defs>${fillGradSVGDef(grad, 'fill-grad', panelsBBox(dieline))}</defs>\n` : ''
  const polys = dieline.panels
    .map(
      (p) =>
        `    <polygon points="${p.outline.map((q) => `${q.x},${q.y}`).join(' ')}" fill="${paint}"/>`,
    )
    .join('\n')
  return `  <g id="fill" inkscape:groupmode="layer" inkscape:label="fill">\n${defs}${polys}\n  </g>\n`
}

// วาดพื้นสีลง canvas (พิกัดแผ่นคลี่ × s) — ใช้ทั้ง texture 3D และ export PDF
export function drawFill(
  ctx: CanvasRenderingContext2D,
  dieline: Dieline,
  color: string,
  s: number,
  grad?: GradientDef | null,
) {
  ctx.fillStyle = (grad && fillGradPaint(ctx, grad, panelsBBox(dieline), s)) || color
  for (const p of dieline.panels) {
    ctx.beginPath()
    p.outline.forEach((q, i) => (i ? ctx.lineTo(q.x * s, q.y * s) : ctx.moveTo(q.x * s, q.y * s)))
    ctx.closePath()
    ctx.fill()
  }
}

// กรอบครอบทุกแผงจริง (พิกัดแผ่นคลี่ มม.) — พื้นที่ที่รูปพื้นต้องคลุม
export function panelsBBox(dieline: Dieline): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const p of dieline.panels)
    for (const q of p.outline) {
      if (q.x < x0) x0 = q.x
      if (q.y < y0) y0 = q.y
      if (q.x > x1) x1 = q.x
      if (q.y > y1) y1 = q.y
    }
  if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: dieline.width, y1: dieline.height }
  return { x0, y0, x1, y1 }
}

// สี่เหลี่ยมที่จะวางรูปพื้นลงไป (พิกัดแผ่นคลี่ มม.) ตามโหมด fit + zoom + pan
// อัตราส่วน w/h = aspect เสมอ (ยกเว้น stretch) → วาดด้วย preserveAspectRatio="none"/drawImage
// ลงกรอบนี้ได้โดยรูปไม่บิด และผลตรงกันทั้ง canvas (3D/PDF) และ SVG export
export function fillImageRect(
  box: { x0: number; y0: number; x1: number; y1: number },
  fi: FillImage,
): { x: number; y: number; w: number; h: number } {
  const TW = box.x1 - box.x0
  const TH = box.y1 - box.y0
  const boxAspect = TW / TH
  const fit = fi.fit ?? 'cover'
  const zoom = fi.zoom ?? 1
  let w: number
  let h: number
  if (fit === 'stretch') {
    w = TW
    h = TH
  } else {
    // cover = ให้ด้านที่ล้นออก, contain = ให้ด้านที่พอดี
    const wide = fit === 'cover' ? fi.aspect > boxAspect : fi.aspect < boxAspect
    w = wide ? TH * fi.aspect : TW
    h = wide ? TH : TW / fi.aspect
  }
  w *= zoom
  h *= zoom
  const cx = box.x0 + TW / 2 + (fi.ox ?? 0) * (TW / 2)
  const cy = box.y0 + TH / 2 + (fi.oy ?? 0) * (TH / 2)
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

// เลเยอร์รูปพื้นสำหรับ SVG export — clipPath = ทุกแผงจริง, <image> วางตาม fillImageRect
export function fillImageSVGLayer(dieline: Dieline, fi: FillImage): string {
  const box = panelsBBox(dieline)
  const r = fillImageRect(box, fi)
  const clip = dieline.panels
    .map((p) => `<polygon points="${p.outline.map((q) => `${q.x},${q.y}`).join(' ')}"/>`)
    .join('')
  const href = xmlEsc(fi.src)
  // หมุนรอบจุดกึ่งกลางกรอบ (clip อยู่บน <g> ชั้นนอกจึงไม่หมุนตาม), ความทึบบนเลเยอร์
  const cx = (box.x0 + box.x1) / 2
  const cy = (box.y0 + box.y1) / 2
  const rot = fi.rot ? ` transform="rotate(${fi.rot} ${cx} ${cy})"` : ''
  const op = fi.opacity !== undefined && fi.opacity < 1 ? ` opacity="${fi.opacity}"` : ''
  return (
    `  <g id="fill" inkscape:groupmode="layer" inkscape:label="fill"${op}>\n` +
    `    <clipPath id="fillclip" clipPathUnits="userSpaceOnUse">${clip}</clipPath>\n` +
    `    <g clip-path="url(#fillclip)">\n` +
    `      <image${rot} x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"` +
    ` preserveAspectRatio="none" xlink:href="${href}" href="${href}"/>\n` +
    `    </g>\n` +
    `  </g>\n`
  )
}

// วาดรูปพื้นลง canvas (พิกัดแผ่นคลี่ × s) — clip ตามทุกแผงจริงแล้ววางตาม fillImageRect
// ใช้ทั้ง texture 3D และ raster ของ PDF; img ต้องโหลดเสร็จแล้ว
export function drawFillImage(
  ctx: CanvasRenderingContext2D,
  dieline: Dieline,
  img: CanvasImageSource,
  fi: FillImage,
  s: number,
) {
  const box = panelsBBox(dieline)
  const r = fillImageRect(box, fi)
  ctx.save()
  ctx.beginPath()
  for (const p of dieline.panels) {
    p.outline.forEach((q, i) => (i ? ctx.lineTo(q.x * s, q.y * s) : ctx.moveTo(q.x * s, q.y * s)))
    ctx.closePath()
  }
  ctx.clip() // clip อยู่ในพิกัดตอนนี้ ไม่หมุนตาม transform ที่ตามมา
  if (fi.opacity !== undefined && fi.opacity < 1) ctx.globalAlpha = fi.opacity
  if (fi.rot) {
    const cx = ((box.x0 + box.x1) / 2) * s
    const cy = ((box.y0 + box.y1) / 2) * s
    ctx.translate(cx, cy)
    ctx.rotate((fi.rot * Math.PI) / 180)
    ctx.translate(-cx, -cy)
  }
  ctx.drawImage(img, r.x * s, r.y * s, r.w * s, r.h * s)
  ctx.restore()
}

// id ของ gradient สำหรับ SVG defs
export const gradientId = (id: string) => `grad-${id}`

// เวกเตอร์เส้นไล่สีเชิงเส้นบน unit box (objectBoundingBox 0..1) จากมุมองศา
export function gradVec(angle: number): { x1: number; y1: number; x2: number; y2: number } {
  const r = (angle * Math.PI) / 180
  const cx = Math.cos(r) / 2
  const cy = Math.sin(r) / 2
  return { x1: 0.5 - cx, y1: 0.5 - cy, x2: 0.5 + cx, y2: 0.5 + cy }
}

// สตริง <linearGradient>/<radialGradient> สำหรับใส่ใน <defs> ของ SVG
export function gradientSVGString(e: { id: string; grad?: GradientDef }): string {
  if (!e.grad) return ''
  const id = gradientId(e.id)
  // angular/diamond: pattern กรอบหน่วย = กรอบชิ้น (objectBoundingBox) — ยืดตามสัดส่วนชิ้นแบบเดียวกับ canvas
  if (gradIsBox(e.grad)) return `<pattern id="${id}" patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1">${gradBoxContentSVG(e.grad, id)}</pattern>`
  const stops = gradStopsSVG(e.grad)
  if (e.grad.radial) return `<radialGradient id="${id}">${stops}</radialGradient>`
  const v = gradVec(e.grad.angle)
  return `<linearGradient id="${id}" x1="${v.x1}" y1="${v.y1}" x2="${v.x2}" y2="${v.y2}">${stops}</linearGradient>`
}

// สร้าง CanvasGradient ในพิกัดท้องถิ่นของชิ้น (กึ่งกลาง = origin, ครึ่งกว้าง=hw ครึ่งสูง=hh)
export function shapeGradient(
  ctx: CanvasRenderingContext2D,
  e: { grad?: GradientDef },
  hw: number,
  hh: number,
): CanvasGradient | CanvasPattern | null {
  if (!e.grad) return null
  if (gradIsBox(e.grad)) return gradBoxPattern(ctx, e.grad, [2 * hw, 0, 0, 2 * hh, -hw, -hh])
  let g: CanvasGradient
  if (e.grad.radial) {
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(hw, hh))
  } else {
    const v = gradVec(e.grad.angle)
    const lx = (u: number) => (u - 0.5) * 2 * hw
    const ly = (u: number) => (u - 0.5) * 2 * hh
    g = ctx.createLinearGradient(lx(v.x1), ly(v.y1), lx(v.x2), ly(v.y2))
  }
  return addGradStops(g, e.grad)
}

// รูปทรงเป็น SVG element (พิกัดแผ่นคลี่ มม.) — ใช้ทั้ง blueprint (DielineSVG อ้าง shapeSVG ไม่ได้
// เพราะเป็น JSX แยก) และ export; rot = attribute transform ที่คำนวณไว้แล้ว
// ระยะเส้นประตามความหนาเส้น (มม.) — ให้จังหวะประสม่ำเสมอทุกขนาด
// สไตล์เส้นขอบ (ผู้ใช้ขอ 8 ธ.ค. 2026): true = ประยาว (ค่าเดิมของงานเก่า), 'short' = ประสั้น, 'dot' = จุดกลม
// (ขีดยาว 0 + ปลายมน — ต้องวาดด้วย linecap round ทั้ง SVG และ canvas)
export type StrokeDash = true | 'short' | 'dot'
export const parseStrokeDash = (v: unknown): StrokeDash | undefined =>
  v === true ? true : v === 'short' || v === 'dot' ? v : undefined
const r3 = (n: number) => Math.round(n * 1000) / 1000
export function dashNums(dash: StrokeDash | undefined, strokeW: number): number[] | null {
  if (!dash || !(strokeW > 0)) return null
  // จุด: ระยะศูนย์กลาง 1.5 เท่าของเส้นผ่านศูนย์กลางจุด (เดิม 2 เท่า — ถี่ขึ้นตามที่ผู้ใช้ขอ 8 ธ.ค. 2026)
  if (dash === 'dot') return [0, r3(Math.max(0.6, strokeW * 1.5))]
  // สัดส่วนตามภาพอ้างอิงของผู้ใช้ (11 ธ.ค. 2026; วัดจากภาพ เส้นหนา 4 px): ประยาว ขีด 6w ช่อง 4.25w (24:17) ·
  // ประสั้น ขีด 2.75w ช่อง 1.25w (11:5) — w = ความหนาเส้น (เส้นบางมากมีขั้นต่ำกันประเล็กจนมองเป็นเส้นทึบ)
  if (dash === 'short') return [r3(Math.max(0.55, strokeW * 2.75)), r3(Math.max(0.25, strokeW * 1.25))]
  return [r3(Math.max(1.2, strokeW * 6)), r3(Math.max(0.85, strokeW * 4.25))]
}
export const dashArray = (dash: StrokeDash | undefined, strokeW: number) => dashNums(dash, strokeW)?.join(' ')
// attribute SVG ของเส้นประ (+ ปลายมนเมื่อเป็นจุด) — ว่างเมื่อเส้นทึบ
const dashAttr = (e: { dash?: StrokeDash; strokeW: number }) => {
  const a = dashArray(e.dash, e.strokeW)
  return a ? ` stroke-dasharray="${a}"${e.dash === 'dot' ? ' stroke-linecap="round"' : ''}` : ''
}
// ตั้งเส้นประบน canvas (s = px/มม.) — คืน true ถ้าตั้ง (ผู้เรียกต้อง setLineDash([]) หลัง stroke)
function setCanvasDash(ctx: CanvasRenderingContext2D, e: { dash?: StrokeDash; strokeW: number }, s: number) {
  const n = dashNums(e.dash, e.strokeW)
  if (!n) return
  ctx.setLineDash(n.map((v) => v * s))
  if (e.dash === 'dot') ctx.lineCap = 'round'
}

// ---- เงา/เรืองแสง + ขอบนอกแบบสติกเกอร์ของรูปทรง/เส้นวาดเอง (shapeFx.ts) ----
// เงาทึบสีเดียวของชิ้น: พื้น (ถ้ามี) และเส้น (ถ้ามี) เป็นสีเดียว ไม่มีไล่สี/เอฟเฟกต์ซ้อน; extent > 0 = ขยายออกทุกทิศเท่านั้น มม.
// (เส้นหนาขึ้น 2×extent ข้อต่อมน — ผู้เรียกตั้ง linejoin round ให้สี่เหลี่ยมที่ไม่ได้ตั้งเอง) ใช้ทั้งชั้นเงาและวงขอบนอก
function silhouette<T extends ShapeEl | PathEl>(e: T, color: string, extent = 0): T {
  const filled = e.type === 'shape' ? e.shape !== 'line' && (!!e.grad || e.fill !== 'none') : e.closed && (!!e.grad || e.fill !== 'none')
  const stroked = e.stroke !== 'none' && e.strokeW > 0
  const base = stroked ? e.strokeW : 0
  return {
    // ลายพื้นบนชิ้นที่ไม่มีสีพื้น = ช่องว่างระหว่างลายโปร่ง → เงา/ขอบนอกคิดจากเส้นขอบเหมือนชิ้นไม่มีพื้น (ไม่โผล่ผ่านช่องลาย)
    ...e, fill: filled ? color : 'none', grad: undefined, fx: undefined, outline: undefined, pattern: undefined,
    stroke: stroked || extent > 0 ? color : 'none', strokeW: base + 2 * extent, ...(extent > 0 ? { dash: undefined } : {}),
  }
}
// เงาครอบขอบนอกด้วย (สติกเกอร์ทั้งดวงลอย ไม่ใช่แค่ตัวรูป)
const fxSilhouette = <T extends ShapeEl | PathEl>(e: T, color: string): T => silhouette(e, color, outlineExtent(e))
// วงขอบนอก (นอกสุดก่อน) — ใช้ร่วม blueprint และไฟล์ SVG
export function shapeOutlineSVG(e: ShapeEl | PathEl): string {
  const rings = outlineRings(e)
  if (!rings.length) return ''
  return `<g stroke-linejoin="round">${rings.map((r) => {
    const sil = silhouette(e, r.color, r.extent)
    return sil.type === 'shape' ? shapeSVG(sil, '') : pathSVG(sil, '')
  }).join('')}</g>`
}
/** ชั้นใต้ตัวชิ้น: เงา/เรืองแสง แล้วขอบนอก — blueprint วางสตริงนี้ใต้ตัวชิ้นที่วาดเอง */
export const shapeUnderSVG = (e: ShapeEl | PathEl): string => shapeFxSVG(e) + shapeOutlineSVG(e)
// ---- ลายพื้นในรูปทรง (shapeFx.ts) ----
/** ชิ้นที่วาดลายพื้น: รูปทรงที่ไม่ใช่เส้น / path ปิด และไม่ใช่รูเจาะ */
export const hasPattern = (e: ShapeEl | PathEl): e is (ShapeEl | PathEl) & { pattern: ShapePattern } =>
  !!e.pattern && (e.type === 'shape' ? e.shape !== 'line' : e.closed) && !e.cutout
export const shapePatternId = (id: string) => `spat-${id}`
/** `<pattern>` ของลายพื้น ยึดมุมซ้ายบนกรอบชิ้น (พิกัดแผ่น) — ใช้ร่วมไฟล์ SVG / blueprint / ไอคอน */
export function shapePatternDefSVG(id: string, p: ShapePattern, x: number, y: number): string {
  const tile = patternTile(p)
  const tr = `translate(${fmt(x)} ${fmt(y)})${p.angle ? ` rotate(${fmt(p.angle)})` : ''}`
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${fmt(tile.w)}" height="${fmt(tile.h)}" patternTransform="${tr}">` +
    tile.rects.map(([rx, ry, rw, rh]) => `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(rw)}" height="${fmt(rh)}" fill="${p.color}"/>`).join('') +
    tile.circles.map(([cx, cy, r]) => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="${p.color}"/>`).join('') +
    '</pattern>'
}
// ชั้น สีพื้น → ลาย → เส้นขอบ (ลายไม่ทับครึ่งในของเส้นขอบ)
function patternedSVG<T extends ShapeEl | PathEl>(e: T & { pattern: ShapePattern }, rot: string, draw: (el: T) => string): string {
  const base = { ...e, pattern: undefined } as T
  const id = shapePatternId(e.id)
  const stroked = e.stroke !== 'none' && e.strokeW > 0
  return `<g${rot}><defs>${shapePatternDefSVG(id, e.pattern, e.x, e.y)}</defs>` +
    draw({ ...base, stroke: 'none' }) +
    draw({ ...base, fill: `url(#${id})`, grad: undefined, stroke: 'none' }) +
    (stroked ? draw({ ...base, fill: 'none', grad: undefined }) : '') + '</g>'
}
// ลายลง canvas: แผ่นลายความละเอียดตามสเกลจริงของ ctx (≤ 48 px/มม.) → CanvasPattern ที่แปลงกลับเป็นหน่วยของ ctx
// ยึดมุมซ้ายบนของกรอบชิ้น (ox, oy ในพิกัดท้องถิ่นที่ ctx ถูกย้ายไปกึ่งกลาง+หมุนแล้ว)
function canvasShapePattern(ctx: CanvasRenderingContext2D, p: ShapePattern, s: number, ox: number, oy: number): CanvasPattern | null {
  if (typeof document === 'undefined') return null
  const tile = patternTile(p)
  const m = ctx.getTransform()
  const dev = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
  const r = Math.min(48, Math.max(2, s * dev))
  const tw = Math.max(2, Math.round(tile.w * r))
  const th = Math.max(2, Math.round(tile.h * r))
  const c = document.createElement('canvas')
  c.width = tw
  c.height = th
  const g = c.getContext('2d')
  if (!g) return null
  g.scale(tw / tile.w, th / tile.h)
  g.fillStyle = p.color
  for (const [rx, ry, rw, rh] of tile.rects) g.fillRect(rx, ry, rw, rh)
  for (const [cx, cy, rr] of tile.circles) { g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill() }
  const pat = ctx.createPattern(c, 'repeat')
  if (!pat) return null
  pat.setTransform(new DOMMatrix().translate(ox, oy).rotate(p.angle).scale((tile.w * s) / tw, (tile.h * s) / th))
  return pat
}
function drawPatterned2D<T extends ShapeEl | PathEl>(ctx: CanvasRenderingContext2D, e: T & { pattern: ShapePattern }, s: number, body: (el: T, paint?: CanvasPattern) => void) {
  const base = { ...e, pattern: undefined } as T
  body({ ...base, stroke: 'none' })
  const pat = canvasShapePattern(ctx, e.pattern, s, (-e.w / 2) * s, (-e.h / 2) * s)
  if (pat) body({ ...base, stroke: 'none', grad: undefined, fill: '#000000' }, pat)
  if (e.stroke !== 'none' && e.strokeW > 0) body({ ...base, fill: 'none', grad: undefined })
}

const hasUnder = (e: ShapeEl | PathEl) => !!resolveShapeFx(e) || outlineRings(e).length > 0
export const shapeFxFilterId = (id: string) => `sfx-${id}`
// ชั้นเงาใต้ชิ้น (พิกัดแผ่น ไม่รวมการหมุน — ผู้เรียกครอบ rotate ไว้) — ใช้ร่วม blueprint และไฟล์ SVG
export function shapeFxSVG(e: ShapeEl | PathEl, fx: ResolvedShapeFx | null = resolveShapeFx(e)): string {
  if (!fx) return ''
  const sil = fxSilhouette(e, fx.color)
  return fxLayerSVG(e, fx, e.strokeW / 2, sil.type === 'shape' ? shapeSVG(sil, '') : pathSVG(sil, ''))
}
// ครอบเงาทึบ `body` ของชิ้นด้วยการเยื้อง/เบลอ/ความทึบ — pad = ส่วนของเส้นขอบที่เลยกรอบชิ้น (มม.)
function fxLayerSVG(e: ShapeEl | PathEl | ImageEl, fx: ResolvedShapeFx, pad: number, body: string): string {
  if (!body) return ''
  const { dx, dy } = shapeFxOffset(fx)
  let attrs = dx || dy ? ` transform="translate(${fmt(dx)} ${fmt(dy)})"` : ''
  if (fx.alpha < 100) attrs += ` opacity="${fmt(fx.alpha / 100)}"`
  let defs = ''
  if (fx.blur > 0) {
    // พื้นที่ filter เป็นพิกัดของชั้นเอง (ก่อนเยื้อง) — เผื่อเส้นขอบ + 3σ ไม่งั้นเงาฟุ้งถูกตัดเป็นขอบเหลี่ยม
    const m = pad + outlineExtent(e) + shapeFxReach(fx)
    const id = shapeFxFilterId(e.id)
    defs = `<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="${fmt(e.x - m)}" y="${fmt(e.y - m)}" width="${fmt(e.w + 2 * m)}" height="${fmt(e.h + 2 * m)}">` +
      `<feGaussianBlur stdDeviation="${fmt(fx.blur)}"/></filter></defs>`
    attrs += ` filter="url(#${shapeFxFilterId(e.id)})"`
  }
  return `${defs}<g${attrs}>${body}</g>`
}

export function shapeSVG(e: ShapeEl, rot: string): string {
  if (hasUnder(e)) return `<g${rot}>${shapeUnderSVG(e)}${shapeSVG({ ...e, fx: undefined, outline: undefined }, '')}</g>`
  if (hasPattern(e)) return patternedSVG(e, rot, (el: ShapeEl) => shapeSVG(el, ''))
  const dash = dashAttr(e)
  const stroke =
    e.stroke !== 'none' && e.strokeW > 0 ? ` stroke="${e.stroke}" stroke-width="${e.strokeW}"${dash}` : ''
  if (e.shape === 'line') {
    const cy = e.y + e.h / 2
    return `<line x1="${e.x}" y1="${cy}" x2="${e.x + e.w}" y2="${cy}" stroke="${e.stroke}" stroke-width="${e.strokeW}" stroke-linecap="round"${dash.replace(' stroke-linecap="round"', '')}${rot}/>`
  }
  const defs = e.grad ? `<defs>${gradientSVGString(e)}</defs>` : ''
  const fill = e.grad ? `url(#${gradientId(e.id)})` : e.fill !== 'none' ? e.fill : 'none'
  let body: string
  if (hasEdge(e)) {
    body = `<path d="${edgedShapeD(e, e.x + e.w / 2, e.y + e.h / 2)}" fill="${fill}"${stroke} stroke-linejoin="round"${rot}/>`
  } else if (isRounded(e)) {
    body = `<path d="${roundedShapeD(e, e.x + e.w / 2, e.y + e.h / 2)}" fill="${fill}"${stroke} stroke-linejoin="round"${rot}/>`
  } else if (isPolyShape(e.shape)) {
    const cx = e.x + e.w / 2
    const cy = e.y + e.h / 2
    const pts = shapeVertices(e.shape, e.w, e.h, e.sides, e.flat)
      .map((p) => `${cx + p.x},${cy + p.y}`)
      .join(' ')
    body = `<polygon points="${pts}" fill="${fill}"${stroke} stroke-linejoin="round"${rot}/>`
  } else if (e.shape === 'ellipse') {
    body = `<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="${e.h / 2}" fill="${fill}"${stroke}${rot}/>`
  } else {
    body = `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="${fill}"${stroke}${rot}/>`
  }
  return defs + body
}

// ชั้นเงาลง canvas (รูปทรง/เส้นวาดเอง/รูปภาพใช้ตัวเดียว): เบลอด้วยเงาของ canvas แบบเดียวกับเงาข้อความ (วาดเงาทึบไกลออกนอกภาพ แล้วเลื่อนเงากลับมาที่ (dx,dy)
// — shadowOffset/Blur เป็นพิกเซลจอ ไม่ตาม transform จึงแปลงเองผ่านเมทริกซ์ปัจจุบัน); ไม่เบลอ = วาดเงาทึบเยื้องตรง ๆ
function drawShapeFx2D<T extends ShapeEl | PathEl>(ctx: CanvasRenderingContext2D, e: T, s: number, paint: (el: T) => void) {
  const fx = resolveShapeFx(e)
  if (fx) withFxLayer2D(ctx, fx, s, () => paint(fxSilhouette(e, fx.color)))
}
function withFxLayer2D(ctx: CanvasRenderingContext2D, fx: ResolvedShapeFx, s: number, paint: () => void) {
  const { dx, dy } = shapeFxOffset(fx)
  ctx.save()
  ctx.globalAlpha *= fx.alpha / 100
  if (fx.blur > 0) {
    const m = ctx.getTransform()
    const det = m.a * m.d - m.b * m.c || 1
    const scale = Math.sqrt(Math.abs(det))
    const far = (ctx.canvas.width + ctx.canvas.height) * 2 + 10_000
    ctx.shadowColor = fx.color
    ctx.shadowBlur = 2 * fx.blur * s * scale // canvas: σ = shadowBlur / 2
    ctx.shadowOffsetX = m.a * dx * s + m.c * dy * s - far
    ctx.shadowOffsetY = m.b * dx * s + m.d * dy * s
    ctx.translate((m.d * far) / det, (-m.b * far) / det) // เวกเตอร์ท้องถิ่นที่ไปเป็น (far, 0) บนจอ
  } else {
    ctx.translate(dx * s, dy * s)
  }
  paint()
  ctx.restore()
}

// วงขอบนอกลง canvas (นอกสุดก่อน) — ข้อต่อมน; ตัววาดสี่เหลี่ยมไม่ตั้ง lineJoin เองจึงได้ค่านี้
function drawOutline2D<T extends ShapeEl | PathEl>(ctx: CanvasRenderingContext2D, e: T, paint: (el: T) => void) {
  const rings = outlineRings(e)
  if (!rings.length) return
  ctx.save()
  ctx.lineJoin = 'round'
  for (const r of rings) paint(silhouette(e, r.color, r.extent))
  ctx.restore()
}

// วาดรูปทรงลง canvas 2D — ctx ถูก translate ไปจุดกึ่งกลางและหมุนไว้แล้ว (เรียกจาก drawDeco2D/Viewer3D)
export function drawShape2D(ctx: CanvasRenderingContext2D, e: ShapeEl, s: number) {
  const paint = (el: ShapeEl) => drawShapeBody(ctx, el, s)
  drawShapeFx2D(ctx, e, s, paint)
  drawOutline2D(ctx, e, paint)
  if (hasPattern(e)) drawPatterned2D(ctx, e, s, (el: ShapeEl, pat) => drawShapeBody(ctx, el, s, pat))
  else drawShapeBody(ctx, e, s)
}
function drawShapeBody(ctx: CanvasRenderingContext2D, e: ShapeEl, s: number, paint?: CanvasPattern) {
  const hw = (e.w / 2) * s
  const hh = (e.h / 2) * s
  if (e.shape === 'line') {
    ctx.strokeStyle = e.stroke
    ctx.lineWidth = Math.max(0.5, e.strokeW * s)
    ctx.lineCap = 'round'
    setCanvasDash(ctx, e, s)
    ctx.beginPath()
    ctx.moveTo(-hw, 0)
    ctx.lineTo(hw, 0)
    ctx.stroke()
    ctx.setLineDash([])
    return
  }
  ctx.beginPath()
  if (hasEdge(e)) {
    edgedShapeRing(e).forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)))
    ctx.closePath()
    ctx.lineJoin = 'round'
  } else if (isRounded(e)) {
    traceRoundedShape(ctx, e, s)
    ctx.lineJoin = 'round'
  } else if (isPolyShape(e.shape)) {
    const pts = shapeVertices(e.shape, e.w, e.h, e.sides, e.flat)
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)))
    ctx.closePath()
    ctx.lineJoin = 'round'
  } else if (e.shape === 'ellipse') {
    // canvas โยน error ถ้ารัศมีติดลบ/ไม่ใช่ตัวเลข — กันไว้ (ค่าเพี้ยนจะได้ไม่ล้มการวาดทั้งผืน)
    const rx = Number.isFinite(hw) ? Math.abs(hw) : 0
    const ry = Number.isFinite(hh) ? Math.abs(hh) : 0
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  }
  else ctx.rect(-hw, -hh, hw * 2, hh * 2)
  const grad = paint ? null : shapeGradient(ctx, e, hw, hh)
  if (paint || grad || e.fill !== 'none') {
    ctx.fillStyle = paint ?? grad ?? e.fill
    ctx.fill()
  }
  if (e.stroke !== 'none' && e.strokeW > 0) {
    ctx.strokeStyle = e.stroke
    ctx.lineWidth = e.strokeW * s
    setCanvasDash(ctx, e, s)
    ctx.stroke()
    ctx.setLineDash([])
  }
}

// --- Pen tool: เส้น/รูปเวกเตอร์วาดเอง ---
// สร้าง PathEl จากจุดที่วาด (พิกัดแผ่นสัมบูรณ์) — normalize เข้ากรอบ w×h
export interface RawAnchor {
  x: number
  y: number
  ox?: number
  oy?: number
  ix?: number
  iy?: number
}
export function makePathEl(raw: RawAnchor[], closed: boolean, color?: string, strokeW = 2): PathEl | null {
  if (raw.length < 2) return null
  const xs = raw.map((a) => a.x)
  const ys = raw.map((a) => a.y)
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const w = Math.max(1, Math.max(...xs) - x0)
  const h = Math.max(1, Math.max(...ys) - y0)
  const nx = (v: number) => (v - x0) / w
  const ny = (v: number) => (v - y0) / h
  const anchors: PathAnchor[] = raw.map((a) => ({
    nx: nx(a.x),
    ny: ny(a.y),
    ...(a.ox != null && a.oy != null ? { ox: nx(a.ox), oy: ny(a.oy) } : {}),
    ...(a.ix != null && a.iy != null ? { ix: nx(a.ix), iy: ny(a.iy) } : {}),
  }))
  return {
    id: newId(),
    type: 'path',
    anchors,
    closed,
    w,
    h,
    x: x0,
    y: y0,
    rot: 0,
    fill: closed ? color ?? '#2f8a99' : 'none',
    stroke: closed ? 'none' : color ?? '#222222',
    strokeW: closed ? 0 : strokeW,
  }
}

// แก้จุดทีละจุดบน blueprint ได้ไหม — ผลรวม/หักลบรูปร่างมีหลายวงหรือจุดถี่ตามโค้ง (วงรีแบ่ง 96 ช่วง)
// มือจับทุกจุดจะทับกันเป็นแถบหนา จึงแก้ได้แค่ทั้งชิ้น (ย้าย/ย่อ/หมุน): หลายวง / เกิน 48 จุด /
// เกิน 12 จุดและช่วงระหว่างจุด (ค่ากลาง) สั้นกว่า 2% ของเส้นรอบ = จุดจากโค้งที่แบ่งย่อย ไม่ใช่จุดที่คนวาด
export const PATH_EDIT_MAX_ANCHORS = 48
export function pathPointEditable(e: PathEl): boolean {
  const a = e.anchors
  if (e.subpaths?.length || a.length > PATH_EDIT_MAX_ANCHORS) return false
  if (a.length <= 12) return true
  const n = e.closed ? a.length : a.length - 1
  const segs = Array.from({ length: n }, (_, i) => {
    const p = a[i], q = a[(i + 1) % a.length]
    return Math.hypot((q.nx - p.nx) * e.w, (q.ny - p.ny) * e.h)
  }).sort((x, y) => x - y)
  const total = segs.reduce((sum, v) => sum + v, 0)
  return segs[Math.floor(segs.length / 2)] >= total * 0.02
}

// สร้างสตริง path `d` ผ่าน mapper (nx,ny)→[X,Y] — ใช้ร่วม SVG (สัมบูรณ์) และ canvas (ท้องถิ่น)
export function pathDataString(e: PathEl, map: (nx: number, ny: number) => [number, number]): string {
  const ring = (a: PathAnchor[], closed: boolean) => {
    if (a.length === 0) return ''
    const P = (i: number) => map(a[i].nx, a[i].ny)
    const outH = (i: number) => (a[i].ox != null && a[i].oy != null ? map(a[i].ox, a[i].oy) : null)
    const inH = (i: number) => (a[i].ix != null && a[i].iy != null ? map(a[i].ix, a[i].iy) : null)
    const [sx, sy] = P(0)
    let d = `M ${sx} ${sy}`
    if (a.length === 1) return d
    const seg = (i: number, j: number) => {
      const o = outH(i)
      const n = inH(j)
      const [px, py] = P(j)
      if (o || n) {
        const [ox, oy] = o ?? P(i)
        const [ix, iy] = n ?? P(j)
        d += ` C ${ox} ${oy} ${ix} ${iy} ${px} ${py}`
      } else d += ` L ${px} ${py}`
    }
    for (let i = 1; i < a.length; i++) seg(i - 1, i)
    if (closed) {
      seg(a.length - 1, 0)
      d += ' Z'
    }
    return d
  }
  const main = ring(e.anchors, e.closed)
  if (!main || !e.closed || !e.subpaths?.length) return main
  return [main, ...e.subpaths.map((r) => ring(r, true))].filter(Boolean).join(' ')
}

// พิกัดสัมบูรณ์บนแผ่นสำหรับ SVG
export const pathAbsMap = (e: PathEl) => (nx: number, ny: number): [number, number] => [e.x + nx * e.w, e.y + ny * e.h]

export function pathSVG(e: PathEl, rot: string): string {
  if (hasUnder(e)) return `<g${rot}>${shapeUnderSVG(e)}${pathSVG({ ...e, fx: undefined, outline: undefined }, '')}</g>`
  if (hasPattern(e)) return patternedSVG(e, rot, (el: PathEl) => pathSVG(el, ''))
  const d = pathDataString(e, pathAbsMap(e))
  if (!d) return ''
  const defs = e.grad && e.closed ? `<defs>${gradientSVGString(e)}</defs>` : ''
  const fill = e.closed ? (e.grad ? `url(#${gradientId(e.id)})` : e.fill !== 'none' ? e.fill : 'none') : 'none'
  // path ใส่ stroke-linecap round อยู่แล้ว — ไม่ต้องซ้ำ attribute
  const dash = dashAttr(e).replace(' stroke-linecap="round"', '')
  const stroke =
    e.stroke !== 'none' && e.strokeW > 0 ? ` stroke="${e.stroke}" stroke-width="${e.strokeW}"${dash}` : ''
  const rule = e.closed && e.subpaths?.length ? ' fill-rule="evenodd"' : ''
  return defs + `<path d="${d}" fill="${fill}"${rule}${stroke} stroke-linejoin="round" stroke-linecap="round"${rot}/>`
}

// วาด path ลง canvas 2D — ctx ถูก translate ไปกึ่งกลาง+หมุนไว้แล้ว (พิกัดท้องถิ่นกึ่งกลาง=origin)
export function drawPath2D(ctx: CanvasRenderingContext2D, e: PathEl, s: number) {
  if (e.anchors.length < 2) return
  const paint = (el: PathEl) => drawPathBody(ctx, el, s)
  drawShapeFx2D(ctx, e, s, paint)
  drawOutline2D(ctx, e, paint)
  if (hasPattern(e)) drawPatterned2D(ctx, e, s, (el: PathEl, pat) => drawPathBody(ctx, el, s, pat))
  else drawPathBody(ctx, e, s)
}
function drawPathBody(ctx: CanvasRenderingContext2D, e: PathEl, s: number, paint?: CanvasPattern) {
  const mx = (nx: number) => (nx * e.w - e.w / 2) * s
  const my = (ny: number) => (ny * e.h - e.h / 2) * s
  const ring = (a: PathAnchor[], closed: boolean) => {
    if (a.length < 2) return
    const P = (i: number) => [mx(a[i].nx), my(a[i].ny)] as const
    const outH = (i: number) => (a[i].ox != null && a[i].oy != null ? ([mx(a[i].ox!), my(a[i].oy!)] as const) : null)
    const inH = (i: number) => (a[i].ix != null && a[i].iy != null ? ([mx(a[i].ix!), my(a[i].iy!)] as const) : null)
    const [sx, sy] = P(0)
    ctx.moveTo(sx, sy)
    const seg = (i: number, j: number) => {
      const o = outH(i)
      const n = inH(j)
      const [px, py] = P(j)
      if (o || n) {
        const [ox, oy] = o ?? P(i)
        const [ix, iy] = n ?? P(j)
        ctx.bezierCurveTo(ox, oy, ix, iy, px, py)
      } else ctx.lineTo(px, py)
    }
    for (let i = 1; i < a.length; i++) seg(i - 1, i)
    if (closed) {
      seg(a.length - 1, 0)
      ctx.closePath()
    }
  }
  ctx.beginPath()
  ring(e.anchors, e.closed)
  const multi = e.closed && !!e.subpaths?.length
  if (multi) for (const r of e.subpaths!) ring(r, true)
  const grad = paint ? null : shapeGradient(ctx, e, (e.w / 2) * s, (e.h / 2) * s)
  if (e.closed && (paint || grad || e.fill !== 'none')) {
    ctx.fillStyle = paint ?? grad ?? e.fill
    if (multi) ctx.fill('evenodd')
    else ctx.fill()
  }
  if (e.stroke !== 'none' && e.strokeW > 0) {
    ctx.strokeStyle = e.stroke
    ctx.lineWidth = e.strokeW * s
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    setCanvasDash(ctx, e, s)
    ctx.stroke()
    ctx.setLineDash([])
  }
}

// ================= ตารางข้อมูลโภชนาการ (อย.) =================
// ค่าเริ่มต้นแบบมาตรฐานไทย — ตัวเลขเป็น 0 ทั้งหมด เห็นชัดว่ายังไม่ได้กรอก (เดิมเป็นตัวเลขสมจริง เสี่ยงลืมแก้แล้วพิมพ์ผิด; U8 รายงาน Chips)
export function makeNutritionEl(dieline: Dieline): NutritionEl {
  const b = faceBounds(dieline)
  const w = Math.max(40, Math.min(70, (b.x1 - b.x0) * 0.55))
  const el: NutritionEl = {
    id: newId(),
    type: 'nutrition',
    w,
    x: 0,
    y: 0,
    rot: 0,
    serving: '1 ซอง (0 ก.)',
    servings: '1',
    energy: '0',
    energyFat: '0',
    rows: [
      { label: 'ไขมันทั้งหมด', value: '0 ก.', rdi: '0' },
      { label: 'ไขมันอิ่มตัว', value: '0 ก.', rdi: '0', indent: true },
      { label: 'โคเลสเตอรอล', value: '0 มก.', rdi: '0' },
      { label: 'โปรตีน', value: '0 ก.' },
      { label: 'คาร์โบไฮเดรตทั้งหมด', value: '0 ก.', rdi: '0' },
      { label: 'ใยอาหาร', value: '0 ก.', rdi: '0', indent: true },
      { label: 'น้ำตาล', value: '0 ก.', indent: true },
      { label: 'โซเดียม', value: '0 มก.', rdi: '0' },
    ],
    vitamins: [
      { label: 'วิตามินเอ', value: '', rdi: '0' },
      { label: 'วิตามินบี1', value: '', rdi: '0' },
      { label: 'วิตามินบี2', value: '', rdi: '0' },
      { label: 'แคลเซียม', value: '', rdi: '0' },
      { label: 'เหล็ก', value: '', rdi: '0' },
    ],
    footnote: '* ร้อยละของปริมาณสารอาหารที่แนะนำต่อวัน สำหรับพลังงาน 2,000 กิโลแคลอรี',
  }
  const fitted = fitNutrition(el, b.y1 - b.y0 - 2 * NUTRI_EDGE)
  const { x, y } = centerOnFace(dieline, fitted.w, nutritionLayout(fitted).h)
  return { ...fitted, x, y }
}

const NUTRI_EDGE = 3 // มม. ห่างขอบบน/ล่างของแผง
const NUTRI_MIN_TEXT = 1.4 // มม. ตัวอักษรเล็กสุดที่ยอมย่อให้พอดีแผง

// ตารางใหม่ไม่สูงเกินแผง (U17 รายงาน ai-pilot รอบ 3): ย่อตัวอักษรก่อน ไม่พอค่อยลดความกว้าง
// แผงเตี้ยจนต้องเล็กกว่า NUTRI_MIN_TEXT = หยุดที่ขนาดนั้น (ยังล้นได้)
function fitNutrition(el: NutritionEl, maxH: number): NutritionEl {
  const at = (w: number, scale: number): NutritionEl => ({ ...el, w, ...(scale < 1 ? { scale } : {}) })
  const fits = (e: NutritionEl) => nutritionLayout(e).h <= maxH
  if (fits(el)) return el
  const least = Math.max(0.5, Math.min(1, NUTRI_MIN_TEXT / Math.max(1.4, el.w * 0.05)))
  let last = el
  for (let s = 99; s / 100 >= least; s--) if (fits((last = at(el.w, s / 100)))) return last
  if (least > 0.5) return last
  for (let w = Math.floor(el.w); w * 0.05 * least >= NUTRI_MIN_TEXT; w--) if (fits((last = at(w, least)))) return last
  return last
}

interface NutriPrim {
  lines: { x1: number; y1: number; x2: number; y2: number; wt: number }[]
  texts: { x: number; y: number; str: string; size: number; bold: boolean; align: 'l' | 'r' | 'c' }[]
  h: number
}

// ตัดข้อความเป็นบรรทัดตามความกว้าง (รองรับไทย — ตัดทีละอักขระ)
function wrapNutri(text: string, maxW: number, size: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const ch of text) {
    if (measureText(cur + ch, size) > maxW && cur) {
      out.push(cur)
      cur = ch
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}

// เลย์เอาต์ตาราง (พิกัดมุมซ้ายบน 0..w × 0..h, มม.) — pure ใช้ร่วม canvas/SVG/จอ + คำนวณความสูง
export function nutritionLayout(e: NutritionEl): NutriPrim {
  const w = e.w
  const scale = e.scale ?? 1
  const fs = Math.max(1.4, w * 0.05) * scale
  const pad = fs * 0.7
  const lh = fs * 1.4
  const thin = Math.max(0.15, fs * 0.06)
  const thick = Math.max(0.5, fs * 0.26)
  const texts: NutriPrim['texts'] = []
  const lines: NutriPrim['lines'] = []
  let y = pad
  const T = (str: string, size: number, align: 'l' | 'r' | 'c', bold = false, x?: number) =>
    texts.push({ str, size, align, bold, x: x ?? (align === 'r' ? w - pad : align === 'c' ? w / 2 : pad), y: y + size * 0.5 })
  const rule = (wt: number) => {
    y += fs * 0.28
    lines.push({ x1: 0, y1: y, x2: w, y2: y, wt })
    y += fs * 0.28
  }
  T('ข้อมูลโภชนาการ', fs * 1.85, 'c', true)
  y += fs * 1.85 * 1.15
  rule(thin)
  T(`หนึ่งหน่วยบริโภค : ${e.serving}`, fs, 'l')
  y += lh
  T(`จำนวนหน่วยบริโภคต่อภาชนะบรรจุ : ${e.servings}`, fs, 'l')
  y += lh
  rule(thick)
  T('คุณค่าทางโภชนาการต่อหนึ่งหน่วยบริโภค', fs * 0.92, 'l')
  y += lh
  T('พลังงานทั้งหมด', fs, 'l', true)
  T(`${e.energy} กิโลแคลอรี`, fs, 'r', true)
  y += lh
  if (e.energyFat) {
    T(`(พลังงานจากไขมัน ${e.energyFat} กิโลแคลอรี)`, fs * 0.88, 'r')
    y += lh * 0.95
  }
  rule(thick)
  T('ร้อยละของปริมาณที่แนะนำต่อวัน*', fs * 0.8, 'r')
  y += lh * 0.9
  rule(thin)
  for (const r of e.rows) {
    T(`${r.label} ${r.value}`.trim(), fs, 'l', r.bold, pad + (r.indent ? fs * 1.5 : 0))
    if (r.rdi) T(`${r.rdi} %`, fs, 'r', r.bold)
    y += lh
    rule(thin)
  }
  rule(thick)
  for (const v of e.vitamins) {
    T(v.label, fs, 'l')
    if (v.rdi) T(`${v.rdi} %`, fs, 'r')
    y += lh
    rule(thin)
  }
  rule(thick)
  for (const ln of wrapNutri(e.footnote, w - pad * 2, fs * 0.78)) {
    T(ln, fs * 0.78, 'l')
    y += fs * 0.78 * 1.3
  }
  y += pad
  const h = y
  // กรอบนอกหนา
  lines.push(
    { x1: 0, y1: 0, x2: w, y2: 0, wt: thick },
    { x1: 0, y1: h, x2: w, y2: h, wt: thick },
    { x1: 0, y1: 0, x2: 0, y2: h, wt: thick },
    { x1: w, y1: 0, x2: w, y2: h, wt: thick },
  )
  return { lines, texts, h }
}

const anchorOf = (a: 'l' | 'r' | 'c') => (a === 'r' ? 'end' : a === 'c' ? 'middle' : 'start')

// เนื้อใน SVG (พิกัดสัมบูรณ์บนแผ่น) — ใช้ทั้ง export และ blueprint (ครอบด้วย <g> หมุนภายนอก)
export function nutritionInnerSVG(e: NutritionEl): string {
  const p = nutritionLayout(e)
  const ink = e.ink ?? '#111111'
  const fam = `${fontCss(undefined)}, sans-serif`
  let s = ''
  if (e.paper !== false) s += `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${p.h}" fill="#ffffff"/>`
  for (const l of p.lines)
    s += `<line x1="${e.x + l.x1}" y1="${e.y + l.y1}" x2="${e.x + l.x2}" y2="${e.y + l.y2}" stroke="${ink}" stroke-width="${l.wt}"/>`
  for (const t of p.texts)
    s += `<text x="${e.x + t.x}" y="${e.y + t.y}" font-size="${t.size}" fill="${ink}" text-anchor="${anchorOf(t.align)}" dominant-baseline="central" font-weight="${t.bold ? 700 : 400}" font-family="${fam}"${keepSpaces([t.str])}>${xmlEsc(t.str)}</text>`
  return s
}

// วาดตารางลง canvas — ctx ถูก translate ไปกึ่งกลาง+หมุนไว้แล้ว (เยื้องไปมุมซ้ายบนก่อนวาด)
export function drawNutrition2D(ctx: CanvasRenderingContext2D, e: NutritionEl, s: number) {
  const p = nutritionLayout(e)
  const ink = e.ink ?? '#111111'
  ctx.save()
  ctx.translate((-e.w / 2) * s, (-p.h / 2) * s)
  if (e.paper !== false) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, e.w * s, p.h * s)
  }
  ctx.strokeStyle = ink
  ctx.lineCap = 'butt'
  for (const l of p.lines) {
    ctx.lineWidth = Math.max(0.4, l.wt * s)
    ctx.beginPath()
    ctx.moveTo(l.x1 * s, l.y1 * s)
    ctx.lineTo(l.x2 * s, l.y2 * s)
    ctx.stroke()
  }
  ctx.fillStyle = ink
  ctx.textBaseline = 'middle'
  const fam = fontCss(undefined)
  for (const t of p.texts) {
    ctx.font = `${t.bold ? 700 : 400} ${t.size * s}px ${fam}, sans-serif`
    ctx.textAlign = t.align === 'r' ? 'right' : t.align === 'c' ? 'center' : 'left'
    ctx.fillText(t.str, t.x * s, t.y * s)
  }
  ctx.restore()
}

// transform พลิก (สะท้อนรอบจุดกึ่งกลาง) สำหรับ SVG — ต่อท้าย rotate; ว่างถ้าไม่พลิก
export function flipTransform(e: Deco): string {
  if (!e.flipX && !e.flipY) return ''
  const c = elCenter(e)
  return ` translate(${c.x} ${c.y}) scale(${e.flipX ? -1 : 1} ${e.flipY ? -1 : 1}) translate(${-c.x} ${-c.y})`
}

// สร้างเลเยอร์ <g id="artwork"> สำหรับฝังใน SVG export — vector ล้วน คุณภาพงานพิมพ์
// รูปฝังเป็น data URI (ไฟล์ standalone), ข้อความเป็น <text> แก้ไขได้ใน Illustrator
// ไม่มิเรอร์ — SVG คือเลย์เอาต์ฝั่งพิมพ์/ด้านนอก เหมือนที่เห็นบน blueprint
export function svgArtworkLayer(decos: Deco[]): string {
  const visible = decos.filter(isInked)
  if (!visible.length) return ''
  const body = visible
    .map((e) => {
      const c = elCenter(e)
      const ft = flipTransform(e)
      const rot = e.rot || ft ? ` transform="rotate(${e.rot} ${c.x} ${c.y})${ft}"` : ''
      let el: string
      if (e.type === 'image') {
        const clip = hasImageMask(e) ? ` clip-path="url(#${maskId(e.id)})"` : ''
        const filter = imageFilterUrl(e)
        const a = imageDrawAttrs(e)
        const under = imageUnderSVG(e)
        const border = imageBorderSVG(e)
        const wrap = !!under || !!border
        const img = `<image href="${e.src}" x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" preserveAspectRatio="${a.par}"${filter ? ` filter="${filter}"` : ''}${clip}${wrap ? '' : rot}/>`
        el = imageDefsSVG(e) + (wrap ? `<g${rot}>${under}${img}${border}</g>` : img)
      } else if (e.type === 'shape') {
        el = shapeSVG(e, rot)
      } else if (e.type === 'path') {
        el = pathSVG(e, rot)
      } else if (e.type === 'nutrition') {
        el = `<g${rot}>${nutritionInnerSVG(e)}</g>`
      } else {
        // ข้อความ + เอฟเฟกต์ — สตริงเดียวกับที่ blueprint แสดง (ข้อความยังเป็น <text> แก้ไขได้ใน Illustrator)
        const inner = textInnerSVG(e)
        el = rot ? `<g${rot}>${inner}</g>` : inner
      }
      // ความทึบ: ครอบด้วย <g opacity> เมื่อ < 1
      return e.opacity !== undefined && e.opacity < 1 ? `    <g opacity="${e.opacity}">${el}</g>` : `    ${el}`
    })
    .join('\n')
  return `  <g id="artwork" inkscape:groupmode="layer" inkscape:label="artwork">\n${body}\n  </g>\n`
}

// วาด deco ลง canvas 2D ในพิกัดแผ่นคลี่ (สเกล s) — ไม่มิเรอร์ (สำหรับ export/proof)
// ต่างจากตัวใน Viewer3D ที่มิเรอร์ให้ผิวนอกกล่องอ่านถูก
export function drawDeco2D(
  ctx: CanvasRenderingContext2D,
  e: Deco,
  s: number,
  imgOf: (src: string) => HTMLImageElement | undefined,
) {
  const w = elW(e)
  const h = elH(e)
  ctx.save()
  if (e.opacity !== undefined && e.opacity < 1) ctx.globalAlpha = e.opacity
  ctx.translate((e.x + w / 2) * s, (e.y + h / 2) * s)
  ctx.rotate((e.rot * Math.PI) / 180)
  if (e.flipX || e.flipY) ctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1)
  if (e.type === 'image') {
    const img = imgOf(e.src)
    if (img) drawImageFit(ctx, img, e, s)
  } else if (e.type === 'shape') {
    drawShape2D(ctx, e, s)
  } else if (e.type === 'path') {
    drawPath2D(ctx, e, s)
  } else if (e.type === 'nutrition') {
    drawNutrition2D(ctx, e, s)
  } else {
    drawText2D(ctx, e, s)
  }
  ctx.restore()
}

// เรนเดอร์ลายทั้งหมดลง canvas ขนาดเท่าแผ่นคลี่ที่ dpi กำหนด
// ใช้ฝังเป็นภาพในไฟล์ PDF — คืน null ถ้าไม่มีลาย
// พื้นขาว เพราะ JPEG ไม่มี alpha (โปร่งใสจะกลายเป็นดำ) และ PDF หน้าขาวอยู่แล้ว จึงกลืนกัน
export async function renderArtworkCanvas(
  decos: Deco[],
  sheetW: number,
  sheetH: number,
  dpi: number,
  // พื้นใต้ลาย: รูปพื้น (fillImage) หรือสีพื้น (fillColor) ครอปตามแผงจริง — ภาพลายใน PDF เป็น JPEG ทึบ
  // จึงต้อง bake สีพื้นลงภาพด้วย ไม่งั้นพื้นขาวของภาพทับเลเยอร์สีพื้นเวกเตอร์ที่อยู่ข้างใต้จนมองไม่เห็น
  base?: { dieline: Dieline; fillImage?: FillImage | null; fillColor?: string | null; fillGrad?: GradientDef | null } | null,
  // 'print' = เพลต CMYK สำหรับไฟล์ผลิต (ชิ้นฟอยล์ไม่พิมพ์หมึก → ข้าม; ฟอยล์ไปอยู่เพลต spot แยก)
  // 'preview' = ภาพดูดีไซน์ (ใบสเปก/ภาพย่อ) — ฟอยล์วาดเป็นสีโลหะ
  mode: 'print' | 'preview' = 'preview',
): Promise<HTMLCanvasElement | null> {
  const visible = decos.filter((d) => isInked(d) && (mode === 'preview' || printsCmyk(d)))
  // ไม่มีทั้งลายและรูปพื้น → ไม่ต้อง raster (สีพื้นทึบล้วนวาดเป็น vector ใน PDF เอง)
  if (!visible.length && !base?.fillImage && !base?.fillGrad) return null
  await ensureThaiFont(visible) // ให้ตัวอักษรที่ฝังลง PDF ตรงกับที่เห็นบนจอ
  const s = dpi / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sheetW * s))
  canvas.height = Math.max(1, Math.round(sheetH * s))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const srcs = [...new Set(visible.filter((d) => d.type === 'image').map((d) => (d as { src: string }).src))]
  if (base?.fillImage) srcs.push(base.fillImage.src)
  const imgs = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...new Set(srcs)].map(
      (src) =>
        new Promise<void>((res) => {
          const im = new Image()
          im.onload = () => {
            imgs.set(src, im)
            res()
          }
          im.onerror = () => res()
          im.src = src
        }),
    ),
  )
  // สีพื้น/รูปพื้นเป็นชั้นล่างสุด (ครอปตามแผงจริง) แล้วค่อยลายทับ
  if ((base?.fillColor || base?.fillGrad) && !base.fillImage) {
    ctx.save()
    ctx.fillStyle = (base.fillGrad && fillGradPaint(ctx, base.fillGrad, panelsBBox(base.dieline), s)) || base.fillColor || '#ffffff'
    ctx.beginPath()
    for (const p of base.dieline.panels) {
      if (p.outline.length < 3) continue
      ctx.moveTo(p.outline[0].x * s, p.outline[0].y * s)
      for (const q of p.outline.slice(1)) ctx.lineTo(q.x * s, q.y * s)
      ctx.closePath()
    }
    ctx.fill()
    ctx.restore()
  }
  if (base?.fillImage) {
    const img = imgs.get(base.fillImage.src)
    if (img) drawFillImage(ctx, base.dieline, img, base.fillImage, s)
  }
  for (const e of visible) drawDecoPreview(ctx, e, s, (src) => imgs.get(src))
  return canvas
}

// --- งานพิมพ์พิเศษบน canvas ---
// วาดชิ้นลงแผ่นพักขนาดเดียวกับเป้าหมาย (transform เดียวกัน) แล้วระบายทับเฉพาะพื้นที่ที่วาดด้วยสีเดียว
// = เงา (silhouette) ของชิ้น ไม่ว่าชิ้นเป็นรูป/ข้อความ/รูปทรง — ใช้ทำผิวฟอยล์และแผนที่ผิว 3D
let scratch: HTMLCanvasElement | null = null
export function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  e: Deco,
  s: number,
  imgOf: (src: string) => HTMLImageElement | undefined,
  color: string,
) {
  const { width: w, height: h } = ctx.canvas
  if (!scratch) scratch = document.createElement('canvas')
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w
    scratch.height = h
  }
  const sc = scratch.getContext('2d')
  if (!sc) return
  sc.setTransform(1, 0, 0, 1, 0, 0)
  sc.globalCompositeOperation = 'source-over'
  sc.clearRect(0, 0, w, h)
  sc.setTransform(ctx.getTransform())
  drawDeco2D(sc, { ...e, opacity: undefined }, s, imgOf)
  sc.setTransform(1, 0, 0, 1, 0, 0)
  sc.globalCompositeOperation = 'source-in'
  sc.fillStyle = color
  sc.fillRect(0, 0, w, h)
  sc.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (e.opacity !== undefined && e.opacity < 1) ctx.globalAlpha *= e.opacity
  ctx.drawImage(scratch, 0, 0)
  ctx.restore()
}

// วาดชิ้นแบบ "ที่ตาเห็นบนงานจริง": ฟอยล์ = รูปทรงชิ้นเป็นสีโลหะ (ไม่มีหมึกข้างใต้), อย่างอื่น = ตามปกติ
// (Spot UV/ปั๊ม ไม่เปลี่ยนสี — ความมัน/นูนเป็นแผนที่ผิวแยกใน 3D)
export function drawDecoPreview(
  ctx: CanvasRenderingContext2D,
  e: Deco,
  s: number,
  imgOf: (src: string) => HTMLImageElement | undefined,
) {
  const foil = finishDef(e.finish)?.foil
  if (foil) drawSilhouette(ctx, e, s, imgOf, foil.base)
  else drawDeco2D(ctx, e, s, imgOf)
}

// ย่อ/ขยายลายทั้งชุดรอบจุด (0,0) ของแผ่นด้วยตัวคูณ k — ตำแหน่ง ขนาดกรอบ ตัวอักษร เส้นขอบ มุมโค้ง
// (ตารางโภชนาการคิดขนาดตัวอักษรจากความกว้างเอง จึงคูณแค่ w) — ใช้ตอนขนาดสติกเกอร์ถูกกำหนดจากจำนวนต่อแผ่น
export function scaleDecos(decos: Deco[], k: number): Deco[] {
  return decos.map((e): Deco => {
    const base = { x: e.x * k, y: e.y * k }
    switch (e.type) {
      case 'image':
        return { ...e, ...base, ...scaleImage(e, k) }
      case 'text':
        return {
          ...e,
          ...base,
          size: e.size * k,
          w: e.w * k,
          ...(e.strokeW !== undefined ? { strokeW: e.strokeW * k } : {}),
        }
      case 'shape':
      case 'path':
        return { ...e, ...base, ...scaleCell(e, k), w: e.w * k, h: e.h * k, strokeW: e.strokeW * k }
      case 'nutrition':
        return { ...e, ...base, w: e.w * k }
    }
  })
}

// alpha ของลาย (ไม่รวมสีพื้น/รูปพื้น) สำหรับไดคัทตามรูปและตรวจไฟล์สติกเกอร์ — พื้นใส มีขอบเผื่อ pad มม.
// รอบแผ่น (เห็นสีที่เลยเส้นตัดออกไป); ใช้ตัววาดชุดเดียวกับไฟล์ส่งออก (drawDeco2D) จึงตรงกับที่พิมพ์จริง
export async function renderArtworkAlpha(
  decos: Deco[],
  sheetW: number,
  sheetH: number,
  pxPerMm: number,
  pad: number,
): Promise<{ data: Uint8ClampedArray; w: number; h: number; pxPerMm: number; origin: Vec2; lightRatio: number } | null> {
  const visible = decos.filter(isInked)
  if (!visible.length) return null
  await ensureThaiFont(visible)
  const s = pxPerMm
  const w = Math.max(1, Math.round((sheetW + 2 * pad) * s))
  const h = Math.max(1, Math.round((sheetH + 2 * pad) * s))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const srcs = [...new Set(visible.filter((d) => d.type === 'image').map((d) => (d as { src: string }).src))]
  const imgs = new Map<string, HTMLImageElement>()
  await Promise.all(
    srcs.map(
      (src) =>
        new Promise<void>((res) => {
          const im = new Image()
          im.onload = () => {
            imgs.set(src, im)
            res()
          }
          im.onerror = () => res()
          im.src = src
        }),
    ),
  )
  ctx.translate(pad * s, pad * s)
  for (const e of visible) drawDeco2D(ctx, e, s, (src) => imgs.get(src))
  const rgba = ctx.getImageData(0, 0, w, h).data
  const data = new Uint8ClampedArray(w * h)
  // สัดส่วนลายที่เป็นสีอ่อน/ขาว (ความสว่าง > 0.8) — บนสติกเกอร์ใสไม่รองขาว ส่วนนี้จะจาง/ใสจนมองไม่เห็น
  let ink = 0
  let light = 0
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3]
    data[i] = a
    if (a < 128) continue
    ink++
    const lum = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255
    if (lum > 0.8) light++
  }
  return { data, w, h, pxPerMm: s, origin: { x: -pad, y: -pad }, lightRatio: ink ? light / ink : 0 }
}

// --- persistence ---
function parsePanelAnchor(value: unknown): ArtworkPanelAnchor | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { panelId, panelW, panelH, u, v, scale } = value as Record<string, unknown>
  if (
    typeof panelId !== 'string' || panelId.length === 0 || panelId.length > 100 ||
    typeof panelW !== 'number' || !Number.isFinite(panelW) || panelW < 1e-6 || panelW > 1_000_000 ||
    typeof panelH !== 'number' || !Number.isFinite(panelH) || panelH < 1e-6 || panelH > 1_000_000 ||
    typeof u !== 'number' || !Number.isFinite(u) || u < 0 || u > 1 ||
    typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1 ||
    typeof scale !== 'number' || !Number.isFinite(scale) || scale < 1e-6 || scale > 1_000_000
  ) return undefined
  return { panelId, panelW, panelH, u, v, scale }
}

const cellFloor = (h: unknown) => (typeof h === 'number' && Number.isFinite(h) && h > 0 && h <= 1000 ? { h } : {})
function parseBase(o: Record<string, unknown>): Omit<BaseEl, 'id'> {
  // กันเหนียว: พิกัด/มุมที่เพี้ยน (NaN/Infinity/หาย) → 0 แทนที่จะทิ้งทั้งชิ้นหรือปล่อยให้เรนเดอร์พัง
  const panelAnchor = parsePanelAnchor(o.panelAnchor)
  return {
    x: finiteOr(o.x, 0),
    y: finiteOr(o.y, 0),
    rot: finiteOr(o.rot, 0),
    ...(o.hidden === true ? { hidden: true } : {}),
    ...(o.locked === true ? { locked: true } : {}),
    ...(typeof o.name === 'string' && o.name.trim() ? { name: o.name.slice(0, 40) } : {}),
    ...(typeof o.groupId === 'string' && o.groupId ? { groupId: o.groupId.slice(0, 40) } : {}),
    ...(typeof o.groupId === 'string' && o.groupId && typeof o.groupName === 'string' && o.groupName.trim() ? { groupName: o.groupName.slice(0, 40) } : {}),
    ...(o.cell && typeof o.cell === 'object' && Number.isInteger((o.cell as { r?: unknown }).r) && Number.isInteger((o.cell as { c?: unknown }).c)
      && (o.cell as { r: number }).r >= 0 && (o.cell as { c: number }).c >= 0 && (o.cell as { r: number }).r < 200 && (o.cell as { c: number }).c < 200
      ? { cell: { r: (o.cell as { r: number }).r, c: (o.cell as { c: number }).c, ...cellFloor((o.cell as { h?: unknown }).h) } } : {}),
    ...(o.flipX === true ? { flipX: true } : {}),
    ...(o.flipY === true ? { flipY: true } : {}),
    ...(Number.isFinite(Number(o.opacity)) && Number(o.opacity) < 1
      ? { opacity: Math.min(1, Math.max(0, Number(o.opacity))) }
      : {}),
    ...(isFinishKind(o.finish) ? { finish: o.finish } : {}),
    ...(panelAnchor ? { panelAnchor } : {}),
  }
}

// ไล่สี (รูปทรง/เส้น/ข้อความใช้ร่วม): ต้องมี from/to ที่เป็นสตริง; มุมไม่ใช่ตัวเลข = 90
// ขอบตราจากไฟล์/localStorage: ชนิดไม่รู้จัก = ไม่มีขอบ; จำนวน/ความลึกตัดเข้าช่วง
function parseShapeEdge(v: unknown): ShapeEdge | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  if (!SHAPE_EDGE_KINDS.includes(o.kind as ShapeEdgeKind)) return undefined
  const clamp = (x: unknown, [lo, hi]: [number, number], dflt: number) =>
    Number.isFinite(Number(x)) ? Math.min(hi, Math.max(lo, Math.round(Number(x)))) : dflt
  return { kind: o.kind as ShapeEdgeKind, n: clamp(o.n, EDGE_N_RANGE, 24), depth: clamp(o.depth, EDGE_DEPTH_RANGE, 50) }
}

export function parseGrad(v: unknown): GradientDef | undefined {
  const gr = v as Record<string, unknown> | undefined
  if (!gr || typeof gr.from !== 'string' || typeof gr.to !== 'string') return undefined
  const base: GradientDef = {
    from: gr.from,
    to: gr.to,
    angle: Number.isFinite(Number(gr.angle)) ? Number(gr.angle) : 90,
    ...(gr.radial === true ? { radial: true } : {}),
    ...(gr.kind === 'angular' || gr.kind === 'diamond' ? { kind: gr.kind } : {}),
  }
  // จุดสีหลายจุด: ตัดจุดที่ผิดรูป; เหลือ < 2 = ไล่สีสองสีแบบเดิม
  const stops = Array.isArray(gr.stops)
    ? gr.stops.flatMap((st): GradientStop[] => {
        const o = st as Record<string, unknown> | null
        const at = Number(o?.at)
        if (!o || typeof o.color !== 'string' || !Number.isFinite(at)) return []
        const alpha = Number(o.alpha)
        return [{ color: o.color, at: Math.min(1, Math.max(0, at)), ...(o.alpha !== undefined && Number.isFinite(alpha) ? { alpha: Math.min(1, Math.max(0, alpha)) } : {}) }]
      })
    : []
  return stops.length >= 2 ? gradWithStops(base, stops) : base
}

export function parseDeco(v: unknown): Deco | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const base = parseBase(o)
  const id = typeof o.id === 'string' && o.id ? o.id : newId()

  // ข้อมูลรุ่นเก่า (โลโก้ชิ้นเดียว ไม่มี type) → ตีความเป็น image
  if (o.type === 'image' || (o.type === undefined && typeof o.src === 'string')) {
    const src = typeof o.src === 'string' ? o.src : ''
    const aspect = Number(o.aspect)
    const w = Number(o.w)
    if (!src.startsWith('data:image/') || !(aspect > 0) || !(w > 0)) return null
    const h = Number(o.h) > 0 ? Number(o.h) : w / aspect // ข้อมูลเก่าไม่มี h → สัดส่วนเดิม
    const fit = o.fit === 'contain' || o.fit === 'stretch' ? o.fit : undefined
    const radius = Number(o.radius) > 0 ? Number(o.radius) : undefined
    const preset = typeof o.preset === 'string' && o.preset ? o.preset.slice(0, 40) : undefined
    const presetColor =
      typeof o.presetColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.presetColor) ? o.presetColor : undefined
    const maskShape =
      o.maskShape === 'triangle' || o.maskShape === 'polygon' || o.maskShape === 'star' ? o.maskShape : undefined
    const maskSides = Number.isFinite(Number(o.maskSides))
      ? Math.max(3, Math.min(12, Math.round(Number(o.maskSides))))
      : undefined
    const frame = isFrameId(o.frame) && o.frame !== 'none' ? o.frame : undefined
    const cropX = Number.isFinite(Number(o.cropX)) ? clampNum(Number(o.cropX), -1, 1) : undefined
    const cropY = Number.isFinite(Number(o.cropY)) ? clampNum(Number(o.cropY), -1, 1) : undefined
    const cropZoom = Number(o.cropZoom) > 1 ? clampNum(Number(o.cropZoom), 1, 6) : undefined
    const tone = parseImageTone(o.tone)
    const adjust = parseImageAdjust(o.adjust)
    const border = parseImageBorder(o.border)
    const outline = parseShapeOutline(o.outline)
    const fx = parseShapeFx(o.fx)
    return {
      id, type: 'image', src, aspect, w, h,
      ...(fit ? { fit } : {}),
      ...(radius ? { radius } : {}),
      ...(o.circle === true ? { circle: true } : {}),
      ...(maskShape ? { maskShape } : {}),
      ...(maskShape && maskSides ? { maskSides } : {}),
      ...(frame ? { frame } : {}),
      ...(cropX ? { cropX } : {}),
      ...(cropY ? { cropY } : {}),
      ...(cropZoom ? { cropZoom } : {}),
      ...(preset ? { preset } : {}),
      ...(presetColor ? { presetColor } : {}),
      ...(tone ? { tone } : {}),
      ...(adjust ? { adjust } : {}),
      ...(border ? { border } : {}),
      ...(outline ? { outline } : {}),
      ...(fx ? { fx } : {}),
      ...base,
    }
  }
  if (o.type === 'text') {
    const text = typeof o.text === 'string' ? o.text : ''
    const ls = Number(o.ls)
    const lsOk = Number.isFinite(ls) && ls !== 0 ? clampNum(ls, LETTER_SPACING_RANGE[0], LETTER_SPACING_RANGE[1]) : undefined
    const tgrad = parseGrad(o.grad)
    // กันเหนียว: ขนาดฟอนต์ที่เพี้ยน → clamp เข้าช่วงปลอดภัย (แทนที่จะปล่อยให้ NaN ทำ SVG พัง)
    const size = clampFinite(o.size, 1, 400, 20)
    const color = typeof o.color === 'string' ? o.color : '#222222'
    const font = FONTS.some((f) => f.id === o.font) ? (o.font as string) : undefined
    const weight = Number(o.weight) === 700 ? 700 : undefined
    const align = o.align === 'center' || o.align === 'right' ? o.align : undefined
    const lh = Number(o.lh) > 0 && Number(o.lh) !== LINE ? clampNum(Number(o.lh), 0.8, 3) : undefined
    const sxRaw = Number(o.sx)
    const sx = Number.isFinite(sxRaw) && sxRaw > 0 && Math.abs(sxRaw - 1) > 1e-3
      ? clampNum(sxRaw, TEXT_STRETCH_RANGE[0], TEXT_STRETCH_RANGE[1])
      : undefined
    const boxRaw = Number(o.boxW)
    const boxW = Number.isFinite(boxRaw) && boxRaw > 0 ? clampNum(boxRaw, 1, 2000) : undefined
    const wRaw = Number(o.w)
    const w = boxW ?? (Number.isFinite(wRaw) && wRaw > 0
      ? wRaw
      : finiteOr(Math.max(...text.split('\n').map((ln) => textLineWidth({ size, font, weight, italic: o.italic === true, ls: lsOk }, ln))) * (sx ?? 1), size * 4))
    const strokeColor = typeof o.strokeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.strokeColor) ? o.strokeColor : undefined
    const strokeW = strokeColor && Number(o.strokeW) > 0 ? clampNum(Number(o.strokeW), 0, 10) : undefined
    // เอฟเฟกต์: งานเก่าที่มีแค่ shadow: true → เงาค่าเริ่มต้น (หน้าตาเดิม)
    const fx = parseTextFx(o.fx) ?? (o.shadow === true ? { kind: 'drop' as const } : undefined)
    return {
      id,
      type: 'text',
      text,
      size,
      color,
      w,
      ...(font ? { font } : {}),
      ...(weight ? { weight } : {}),
      ...(o.italic === true ? { italic: true } : {}),
      ...(o.underline === true ? { underline: true } : {}),
      ...(align ? { align } : {}),
      ...(lh ? { lh } : {}),
      ...(strokeColor && strokeW ? { strokeColor, strokeW } : {}),
      ...(lsOk ? { ls: lsOk } : {}),
      ...(tgrad ? { grad: tgrad } : {}),
      ...(fx ? { fx } : {}),
      ...(Number.isFinite(Number(o.curve)) && Math.abs(Number(o.curve)) >= 1
        ? { curve: clampNum(Number(o.curve), -300, 300) }
        : {}),
      ...(boxW ? { boxW } : sx ? { sx } : {}),
      ...base,
    }
  }
  if (o.type === 'shape') {
    const KINDS: ShapeKind[] = ['rect', 'ellipse', 'line', 'triangle', 'polygon', 'star']
    const shape: ShapeKind = KINDS.includes(o.shape as ShapeKind) ? (o.shape as ShapeKind) : 'rect'
    const w = Number(o.w)
    const h = Number(o.h)
    if (!(w > 0) || !(h > 0)) return null
    const fill = typeof o.fill === 'string' ? o.fill : '#2f8a99'
    const stroke = typeof o.stroke === 'string' ? o.stroke : 'none'
    const strokeW = Number(o.strokeW) >= 0 ? Number(o.strokeW) : 0
    const grad = shape !== 'line' ? parseGrad(o.grad) : undefined
    const sides = Number.isFinite(Number(o.sides)) ? Math.max(3, Math.min(12, Math.round(Number(o.sides)))) : undefined
    const radius = hasCorners(shape) && Number(o.radius) > 0 ? Math.min(SHAPE_RADIUS_MAX, Math.round(Number(o.radius) * 10) / 10) : 0
    const edge = shape !== 'line' ? parseShapeEdge(o.edge) : undefined
    const cutout = shape !== 'line' && o.cutout === true
    const fx = parseShapeFx(o.fx)
    const outline = parseShapeOutline(o.outline)
    const pattern = shape !== 'line' ? parseShapePattern(o.pattern) : undefined
    return {
      id,
      type: 'shape',
      shape,
      w,
      h,
      fill,
      stroke,
      strokeW,
      ...(grad ? { grad } : {}),
      ...((shape === 'polygon' || shape === 'star') && sides ? { sides } : {}),
      ...(shape === 'polygon' && o.flat === true ? { flat: true } : {}),
      ...(parseStrokeDash(o.dash) ? { dash: parseStrokeDash(o.dash) } : {}),
      ...(radius > 0 ? { radius } : {}),
      ...(edge ? { edge } : {}),
      ...(cutout ? { cutout: true } : {}),
      ...(fx ? { fx } : {}),
      ...(outline ? { outline } : {}),
      ...(pattern ? { pattern } : {}),
      ...base,
    }
  }
  if (o.type === 'path') {
    const w = Number(o.w)
    const h = Number(o.h)
    if (!(w > 0) || !(h > 0) || !Array.isArray(o.anchors)) return null
    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null)
    const anchors: PathAnchor[] = []
    for (const raw of o.anchors as Record<string, unknown>[]) {
      const nx = num(raw?.nx)
      const ny = num(raw?.ny)
      if (nx === null || ny === null) continue
      const ox = num(raw.ox)
      const oy = num(raw.oy)
      const ix = num(raw.ix)
      const iy = num(raw.iy)
      anchors.push({
        nx,
        ny,
        ...(ox !== null && oy !== null ? { ox, oy } : {}),
        ...(ix !== null && iy !== null ? { ix, iy } : {}),
      })
    }
    if (anchors.length < 2) return null
    // เส้นรอบรูปเพิ่มจากรวม/หักลบรูปร่าง — วงละ ≥ 3 จุด (จุดยึดตรง ๆ ไม่มีแขนโค้ง)
    const subpaths = o.closed === true && Array.isArray(o.subpaths)
      ? (o.subpaths as unknown[]).filter(Array.isArray).map((ring) => (ring as Record<string, unknown>[]).flatMap((raw) => {
          const nx = num(raw?.nx)
          const ny = num(raw?.ny)
          return nx === null || ny === null ? [] : [{ nx, ny }]
        })).filter((ring) => ring.length >= 3)
      : []
    const fill = typeof o.fill === 'string' ? o.fill : 'none'
    const stroke = typeof o.stroke === 'string' ? o.stroke : '#222222'
    const strokeW = Number(o.strokeW) >= 0 ? Number(o.strokeW) : 2
    const grad = parseGrad(o.grad)
    return {
      id,
      type: 'path',
      anchors,
      ...(subpaths.length ? { subpaths } : {}),
      closed: o.closed === true,
      w,
      h,
      fill,
      stroke,
      strokeW,
      ...(grad ? { grad } : {}),
      ...(parseStrokeDash(o.dash) ? { dash: parseStrokeDash(o.dash) } : {}),
      ...(o.closed === true && o.cutout === true ? { cutout: true } : {}),
      ...(parseShapeFx(o.fx) ? { fx: parseShapeFx(o.fx) } : {}),
      ...(parseShapeOutline(o.outline) ? { outline: parseShapeOutline(o.outline) } : {}),
      ...(o.closed === true && parseShapePattern(o.pattern) ? { pattern: parseShapePattern(o.pattern) } : {}),
      ...base,
    }
  }
  if (o.type === 'nutrition') {
    const w = Number(o.w)
    if (!(w > 0)) return null
    const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
    const rows = Array.isArray(o.rows)
      ? (o.rows as Record<string, unknown>[]).map((r) => ({
          label: str(r.label),
          value: str(r.value),
          ...(str(r.rdi) ? { rdi: str(r.rdi) } : {}),
          ...(r.indent === true ? { indent: true } : {}),
          ...(r.bold === true ? { bold: true } : {}),
        }))
      : []
    const vitamins = Array.isArray(o.vitamins)
      ? (o.vitamins as Record<string, unknown>[]).map((r) => ({
          label: str(r.label),
          value: str(r.value),
          ...(str(r.rdi) ? { rdi: str(r.rdi) } : {}),
        }))
      : []
    const ink = typeof o.ink === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.ink) ? o.ink : undefined
    const scale = Number(o.scale) > 0 && Number(o.scale) !== 1 ? clampNum(Number(o.scale), 0.5, 3) : undefined
    return {
      id,
      type: 'nutrition',
      w,
      serving: str(o.serving),
      servings: str(o.servings),
      energy: str(o.energy),
      ...(str(o.energyFat) ? { energyFat: str(o.energyFat) } : {}),
      rows,
      vitamins,
      footnote: str(o.footnote),
      ...(ink ? { ink } : {}),
      ...(o.paper === false ? { paper: false } : {}),
      ...(scale ? { scale } : {}),
      ...base,
    }
  }
  return null
}

// รับได้ทั้งรายการใหม่ (decos: []) และของเก่า (artwork: {} ชิ้นเดียว)
export function parseDecos(v: unknown, legacyArtwork?: unknown): Deco[] {
  if (Array.isArray(v)) {
    return v.map(parseDeco).filter((d): d is Deco => d !== null)
  }
  const one = parseDeco(legacyArtwork)
  return one ? [one] : []
}

// ตรวจ/ซ่อมรูปพื้นแพ็กเกจจาก store/ไฟล์ — เก็บเฉพาะฟิลด์ที่ไม่ใช่ค่าเริ่มต้น (กัน JSON บวม)
export function parseFillImage(v: unknown): FillImage | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (typeof o.src !== 'string' || !o.src) return null
  const aspect = Number(o.aspect)
  if (!Number.isFinite(aspect) || aspect <= 0) return null
  const fit = o.fit === 'contain' || o.fit === 'stretch' ? o.fit : undefined
  const zoom = Number(o.zoom)
  const ox = Number(o.ox)
  const oy = Number(o.oy)
  const rot = Number(o.rot)
  const opacity = Number(o.opacity)
  return {
    src: o.src,
    aspect,
    ...(fit ? { fit } : {}),
    ...(Number.isFinite(zoom) && zoom !== 1 ? { zoom: clampNum(zoom, 1, 5) } : {}),
    ...(Number.isFinite(ox) && ox !== 0 ? { ox: clampNum(ox, -1, 1) } : {}),
    ...(Number.isFinite(oy) && oy !== 0 ? { oy: clampNum(oy, -1, 1) } : {}),
    ...(Number.isFinite(rot) && rot !== 0 ? { rot: clampNum(rot, -180, 180) } : {}),
    ...(Number.isFinite(opacity) && opacity < 1 ? { opacity: clampNum(opacity, 0, 1) } : {}),
  }
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
// แปลงเป็นเลขจำกัด (กัน NaN/Infinity ที่ทำให้ SVG เพี้ยน) — ตกไป fallback ถ้าไม่ถูกต้อง
const finiteOr = (v: unknown, fb: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fb
}
const clampFinite = (v: unknown, lo: number, hi: number, fb: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb
}
