import type { PathAnchor, RawAnchor } from './artwork'

// ตรรกะเครื่องมือปากกาที่ไม่ผูกกับหน้าจอ (pure; T3–T5 รายงานกระปุกโลหะ ai-pilot 25 ธ.ค. 2026)

export const PEN_CLOSE_PX = 10 // คลิกใกล้จุดแรก = ปิดรูป
const PEN_CUT_PX = 4 // คลิกจุดล่าสุดที่มีแขน = ตัดแขนออก
const PEN_SAME_PX = 1.5 // ใกล้กว่านี้ = คลิกซ้ำที่เดิม ไม่ใช่จุดใหม่
const PEN_ALIGN_FREE_PX = 12 // จุดที่วาดไว้ใกล้กว่านี้ไม่เป็นแนวดูด (ไม่งั้นรายละเอียดถี่ ๆ ถูกดูดมาซ้อนกัน)

export type PenHit = 'close' | 'cut' | 'same' | 'place'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/** คลิกครั้งนี้ทำอะไรกับเส้นที่วาดอยู่; px = ความยาว 1 พิกเซลจอในหน่วยแผ่น, touch = นิ้ว (พื้นที่แตะจุดล่าสุดกว้างขึ้น) */
export function penHit(pts: readonly RawAnchor[], p: { x: number; y: number }, px: number, touch = false): PenHit {
  if (!pts.length) return 'place'
  const last = pts[pts.length - 1]
  const dl = dist(p, last)
  const df = dist(p, pts[0])
  // ใกล้จุดล่าสุดกว่าจุดแรก = กำลังวาดรายละเอียดต่อ ไม่ใช่ปิดรูป
  if (pts.length >= 2 && df <= PEN_CLOSE_PX * px && df < dl) return 'close'
  if (last.ox != null && dl <= (touch ? 2 : 1) * PEN_CUT_PX * px) return 'cut'
  return dl < PEN_SAME_PX * px ? 'same' : 'place'
}

/** กดซ้ำที่เดิมเร็ว ๆ = ดับเบิลคลิก (หน่วยจอ: มิลลิวินาที/พิกเซล) — เมาส์ใช้ระยะแคบ จุดที่ตั้งใจวางชิดกันจึงไม่จบเส้น */
export function isPenDoubleClick(prev: { t: number; x: number; y: number } | null, now: { t: number; x: number; y: number }, touch = false): boolean {
  return !!prev && now.t - prev.t < 400 && dist(prev, now) < (touch ? 6 : 3)
}

/** จุดที่วาดไว้ซึ่งใช้เป็นแนวดูดของตำแหน่ง p */
export const penAlignPoints = (pts: readonly RawAnchor[], p: { x: number; y: number }, px: number): RawAnchor[] =>
  pts.filter((a) => dist(a, p) >= PEN_ALIGN_FREE_PX * px)

/** ดูดเข้าแนวแล้วไปซ้อนจุดที่วาดไว้ = ใช้ตำแหน่งเมาส์จริงแทน */
export const penSnapCollapses = (pts: readonly RawAnchor[], snapped: { x: number; y: number }, px: number): boolean =>
  pts.some((a) => dist(a, snapped) < PEN_SAME_PX * px)

type Pt = { x: number; y: number }
const mix = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const cubic = (c: readonly Pt[], t: number): Pt => {
  const a = mix(c[0], c[1], t), b = mix(c[1], c[2], t), d = mix(c[2], c[3], t)
  return mix(mix(a, b, t), mix(b, d, t), t)
}

/**
 * แทรกจุดบนเส้นตรงตำแหน่งที่ใกล้ (nx, ny) ที่สุด โดยรูปไม่เปลี่ยน: ช่วงโค้งแบ่งด้วย de Casteljau (ได้แขนครบสองข้าง
 * และย่อแขนของจุดข้างเคียงให้พอดี) ช่วงตรงได้จุดมุม — w/h = ขนาดกรอบเป็นมม. ให้ระยะไม่เพี้ยนตามสัดส่วนกรอบ
 */
export function insertPathAnchor(anchors: readonly PathAnchor[], closed: boolean, w: number, h: number, nx: number, ny: number): { anchors: PathAnchor[]; index: number } | null {
  const n = anchors.length
  if (n < 2) return null
  const target = { x: nx * w, y: ny * h }
  const at = (x: number, y: number): Pt => ({ x: x * w, y: y * h })
  let best: { i: number; t: number; d: number; c: Pt[]; curve: boolean } | null = null
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = anchors[i]
    const b = anchors[(i + 1) % n]
    const p0 = at(a.nx, a.ny)
    const p3 = at(b.nx, b.ny)
    const curve = a.ox != null || b.ix != null
    let t: number
    let c: Pt[]
    if (!curve) {
      c = [p0, p0, p3, p3]
      const dx = p3.x - p0.x
      const dy = p3.y - p0.y
      t = Math.max(0, Math.min(1, ((target.x - p0.x) * dx + (target.y - p0.y) * dy) / (dx * dx + dy * dy || 1)))
      const d = dist(mix(p0, p3, t), target)
      if (!best || d < best.d) best = { i, t, d, c, curve }
      continue
    }
    c = [p0, a.ox != null && a.oy != null ? at(a.ox, a.oy) : p0, b.ix != null && b.iy != null ? at(b.ix, b.iy) : p3, p3]
    // หยาบ 48 ช่วง แล้วบีบรอบค่าที่ดีสุด
    t = 0
    let d = Infinity
    for (let k = 0; k <= 48; k++) {
      const q = dist(cubic(c, k / 48), target)
      if (q < d) { d = q; t = k / 48 }
    }
    for (let step = 1 / 96; step > 1e-5; step /= 2)
      for (const u of [t - step, t + step]) {
        if (u < 0 || u > 1) continue
        const q = dist(cubic(c, u), target)
        if (q < d) { d = q; t = u }
      }
    if (!best || d < best.d) best = { i, t, d, c, curve }
  }
  if (!best) return null
  const { i, c, curve } = best
  const t = Math.max(0.001, Math.min(0.999, best.t)) // ไม่ซ้อนจุดปลายช่วง
  const j = (i + 1) % n
  const out = anchors.map((a) => ({ ...a }))
  const N = (p: Pt) => [p.x / w, p.y / h] as const
  if (!curve) {
    const [x, y] = N(mix(c[0], c[3], t))
    out.splice(i + 1, 0, { nx: x, ny: y })
    return { anchors: out, index: i + 1 }
  }
  const q0 = mix(c[0], c[1], t), q1 = mix(c[1], c[2], t), q2 = mix(c[2], c[3], t)
  const r0 = mix(q0, q1, t), r1 = mix(q1, q2, t)
  const [x, y] = N(mix(r0, r1, t))
  const [ix, iy] = N(r0)
  const [ox, oy] = N(r1)
  // แขนที่ไม่มีอยู่เดิม (= ทับจุดตัวเอง) ไม่ต้องสร้างขึ้นมา
  if (out[i].ox != null) [out[i].ox, out[i].oy] = N(q0)
  if (out[j].ix != null) [out[j].ix, out[j].iy] = N(q2)
  out.splice(i + 1, 0, { nx: x, ny: y, ox, oy, ix, iy })
  return { anchors: out, index: i + 1 }
}
