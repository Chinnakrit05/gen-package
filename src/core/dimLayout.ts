// จัดเส้นบอกขนาดบน blueprint (พรีวิวบนจอ `layoutDims` และไฟล์ส่งออก `layoutFileDims`) (pure)
// generator วางเส้นห่างแผ่นเป็นมม. (8–12) → ย่อพอดีจอแล้วเหลือไม่กี่พิกเซล ชิดแผ่น และเส้นด้านเดียวกันที่ระยะเท่ากัน
// ทับกันเป็นแนวเดียว (เช่น "D 140.8" ซ้อนบน "444.7" ของกล่องไปรษณีย์ — ผู้ใช้แจ้ง 2 ธ.ค. 2026)
// → เส้นที่อยู่นอกกรอบแผ่นจัดเป็นชั้นต่อด้าน ห่างคงที่เป็นพิกเซลบนจอ; เส้นที่ช่วง (รวมป้าย) ซ้อนกันได้คนละชั้น
import type { DimMark } from './types'

export const DIM_FIRST_LANE_PX = 28 // ชั้นแรกห่างขอบแผ่น
export const DIM_LANE_STEP_PX = 30 // ระยะระหว่างชั้น (ป้าย 16px อยู่นอกเส้น จึงต้อง > ป้าย + ช่องไฟ)
const DIM_LANE_PAD_PX = 8 // ช่องว่างตามแนวเส้นระหว่างเส้นที่ใช้ชั้นเดียวกัน

export interface LaidDim {
  dim: DimMark
  // ด้านของแผ่น (0 บน / 1 ขวา / 2 ล่าง / 3 ซ้าย) และพิกัดขอบแผ่นด้านนั้น — ไว้วาดเส้นต่อจากขอบแผ่นถึงเส้นบอกขนาด;
  // ไม่มี = เส้นอยู่ในกรอบแผ่น (ไม่ย้าย)
  side?: 0 | 1 | 2 | 3
  edge?: number
}

/**
 * @param ppm พิกเซลบนจอต่อ มม. (ตามซูมปัจจุบัน) — ระยะชั้นคงที่เป็นพิกเซล
 * @param textPx ขนาดตัวอักษรป้าย (px) ใช้ประมาณความยาวป้ายตามแนวเส้น
 */
export function layoutDims(dims: DimMark[], W: number, H: number, ppm: number, textPx = 16): LaidDim[] {
  const px = (n: number) => n / ppm
  type Item = { i: number; side: 0 | 1 | 2 | 3; dist: number; lo: number; hi: number }
  const items: Item[] = []
  dims.forEach((d, i) => {
    const vert = Math.abs(d.a.x - d.b.x) < 1e-6
    const mx = (d.a.x + d.b.x) / 2
    const my = (d.a.y + d.b.y) / 2
    let side: 0 | 1 | 2 | 3 | null = null
    let dist = 0
    if (vert && mx > W) [side, dist] = [1, mx - W]
    else if (vert && mx < 0) [side, dist] = [3, -mx]
    else if (!vert && my < 0) [side, dist] = [0, -my]
    else if (!vert && my > H) [side, dist] = [2, my - H]
    if (side === null) return
    const a = vert ? d.a.y : d.a.x
    const b = vert ? d.b.y : d.b.x
    const c = (a + b) / 2
    const half = Math.max(Math.abs(b - a) / 2, (d.label.length * 0.6 * px(textPx)) / 2) + px(DIM_LANE_PAD_PX) / 2
    items.push({ i, side, dist, lo: c - half, hi: c + half })
  })
  // ชั้นในก่อน: เส้นที่ generator วางชิดแผ่นกว่า แล้วเส้นสั้นกว่า (แบบแบบวิศวกรรม — เส้นรวมอยู่นอกสุด)
  items.sort((p, q) => p.dist - q.dist || p.hi - p.lo - (q.hi - q.lo))
  const lanes: { lo: number; hi: number }[][][] = [[], [], [], []]
  const out: LaidDim[] = dims.map((dim) => ({ dim }))
  for (const it of items) {
    const sideLanes = lanes[it.side]
    let lane = sideLanes.findIndex((l) => l.every((r) => it.hi <= r.lo || it.lo >= r.hi))
    if (lane < 0) {
      lane = sideLanes.length
      sideLanes.push([])
    }
    sideLanes[lane].push({ lo: it.lo, hi: it.hi })
    const off = px(DIM_FIRST_LANE_PX + lane * DIM_LANE_STEP_PX)
    const d = dims[it.i]
    const edge = it.side === 0 ? 0 : it.side === 1 ? W : it.side === 2 ? H : 0
    const at = it.side === 0 ? -off : it.side === 1 ? W + off : it.side === 2 ? H + off : -off
    const moved: DimMark =
      it.side === 1 || it.side === 3
        ? { ...d, a: { x: at, y: d.a.y }, b: { x: at, y: d.b.y } }
        : { ...d, a: { x: d.a.x, y: at }, b: { x: d.b.x, y: at } }
    out[it.i] = { dim: moved, side: it.side, edge }
  }
  return out
}

// ---- ไฟล์ส่งออก (PDF/AI/SVG หน่วยมม.) — T24 รายงาน ai-pilot รอบ 3: ป้ายซีลทับกัน/ล้นหน้ากระดาษ ----
// คงระยะที่ generator วางไว้ ดันออกเฉพาะเส้นที่ป้ายหรือเส้นจะทับกัน (เส้นสั้นอยู่ชั้นใน) แล้วคืนขอบกระดาษที่พอดีป้าย
export const FILE_DIM_PAD = 26 // มม. ขอบกระดาษรอบแผ่นตามปกติ (ขยายเมื่อป้ายยื่นเลย)
export const fileDimTick = (fs: number) => fs * 0.3 // ครึ่งขีดปลายเส้น — สั้นกว่าช่องไฟใต้ป้าย ขีดจึงไม่แทงตัวอักษร
export const fileDimGap = (fs: number) => fs / 3 // เส้นถึง baseline ของป้าย
const ASCENT = 1.05 // เท่าของขนาดตัวอักษร (รวมวรรณยุกต์ไทย)

/** ความกว้างป้ายโดยประมาณ (มม.) — สระบน/ล่างและวรรณยุกต์ไม่กินความกว้าง */
export const dimLabelWidth = (label: string, fs: number) => label.replace(/\p{M}/gu, '').length * 0.6 * fs

export interface Box { x0: number; y0: number; x1: number; y1: number }
/** กรอบของเส้น + ขีดปลาย + ป้าย (ป้ายอยู่เหนือเส้นนอน / ซ้ายของเส้นตั้ง ทั้ง PDF และ SVG); shift = ป้ายเลื่อนตามแนวเส้นจากกึ่งกลาง */
export function fileDimBox(d: DimMark, fs: number, labelW: number, shift = 0): Box {
  const vert = Math.abs(d.a.x - d.b.x) < 1e-3
  const tk = fileDimTick(fs)
  const up = fileDimGap(fs) + ASCENT * fs
  const c = vert ? (d.a.y + d.b.y) / 2 : (d.a.x + d.b.x) / 2
  const span = Math.abs(vert ? d.b.y - d.a.y : d.b.x - d.a.x) / 2
  const lo = Math.min(c - span, c + shift - labelW / 2)
  const hi = Math.max(c + span, c + shift + labelW / 2)
  return vert ? { x0: d.a.x - up, x1: d.a.x + tk, y0: lo, y1: hi } : { x0: lo, x1: hi, y0: d.a.y - up, y1: d.a.y + tk }
}

export interface FileDims {
  dims: DimMark[] // ลำดับเดิม
  ext: { a: { x: number; y: number }; b: { x: number; y: number } }[] // เส้นต่อจากขอบแผ่นถึงเส้นที่ถูกดันออก
  pad: number // ขอบกระดาษรอบแผ่น (มม.)
  // ป้ายเลื่อนจากกึ่งกลางเส้นตามแนวเส้น (มม.) — ช่วงแคบกว่าป้าย วางป้ายไว้ข้างเส้น ไม่ให้เส้นต่อพาดทับ (T6 รายงาน Chips)
  shift: number[]
}

/** @param widths ความกว้างป้ายจริง (มม.) ตามลำดับ — ไม่มี = ประมาณจากตัวอักษร */
export function layoutFileDims(dims: DimMark[], W: number, H: number, fs: number, widths?: (number | null | undefined)[]): FileDims {
  const wOf = (i: number) => widths?.[i] ?? dimLabelWidth(dims[i].label, fs)
  const up = fileDimGap(fs) + ASCENT * fs
  type Item = { i: number; side: 0 | 1 | 2 | 3; dist: number; len: number }
  const items: Item[] = []
  const placed: { box: Box; side: number }[] = [] // side −1 = ในแผ่น
  const boxes: Box[] = []
  dims.forEach((d, i) => {
    const vert = Math.abs(d.a.x - d.b.x) < 1e-3
    const x = d.a.x
    const y = d.a.y
    const side = vert ? (x >= W ? 1 : x <= 0 ? 3 : null) : y <= 0 ? 0 : y >= H ? 2 : null
    if (side === null) {
      const b = fileDimBox(d, fs, wOf(i)) // เส้นในแผ่น (ซิป/วาล์ว) อยู่ที่เดิม เส้นนอกแผ่นหลบให้
      placed.push({ box: b, side: -1 })
      boxes.push(b)
      return
    }
    // ป้ายฝั่งขวา/ล่างอยู่ระหว่างเส้นกับแผ่น จึงต้องห่างพอให้ป้ายไม่เกยขอบแผ่น
    const min = side === 1 || side === 2 ? up + 1 : fileDimTick(fs) + 1
    const dist = side === 0 ? -y : side === 1 ? x - W : side === 2 ? y - H : -x
    items.push({ i, side, dist: Math.max(min, dist), len: Math.max(Math.abs(d.b.x - d.a.x) + Math.abs(d.b.y - d.a.y), wOf(i)) })
  })
  items.sort((p, q) => p.dist - q.dist || p.len - q.len)
  const out = [...dims]
  const ext: FileDims['ext'] = []
  const shift = dims.map(() => 0)
  // ด้านเดียวกันต่อปลายชนกันได้ (โซ่ W|D|W|D) คนละด้าน (มุมแผ่น) เว้น 1 มม.
  const hit = (p: Box, q: Box, gap: number) => p.x0 < q.x1 + gap && q.x0 < p.x1 + gap && p.y0 < q.y1 + gap && q.y0 < p.y1 + gap
  for (const it of items) {
    const d = dims[it.i]
    const at = (off: number): DimMark => {
      const v = it.side === 0 || it.side === 3 ? -off : it.side === 1 ? W + off : H + off
      return it.side === 1 || it.side === 3 ? { ...d, a: { x: v, y: d.a.y }, b: { x: v, y: d.b.y } } : { ...d, a: { x: d.a.x, y: v }, b: { x: d.b.x, y: v } }
    }
    const blocked = (b: Box) => placed.some((p) => hit(p.box, b, p.side === it.side ? -0.05 : 1))
    let off = it.dist
    let m = at(off)
    let sh = 0
    let box = fileDimBox(m, fs, wOf(it.i))
    // ฝั่งขวา/ล่าง ป้ายอยู่ระหว่างเส้นกับแผ่น: ถูกดันออกจนมีเส้นต่อ และป้ายยาวกว่าช่วง → ป้ายไปอยู่ข้างเส้น (ฝั่งห่างกลางแผ่น)
    const onSide = it.side === 1 || it.side === 2
    const vertical = it.side === 1
    const span = Math.abs(vertical ? d.b.y - d.a.y : d.b.x - d.a.x)
    if (onSide && wOf(it.i) > span && blocked(box)) {
      const mid = vertical ? (d.a.y + d.b.y) / 2 : (d.a.x + d.b.x) / 2
      sh = (mid >= (vertical ? H : W) / 2 ? 1 : -1) * (span / 2 + fileDimGap(fs) + wOf(it.i) / 2)
      box = fileDimBox(m, fs, wOf(it.i), sh)
    }
    while (blocked(box)) {
      off += 0.5
      m = at(off)
      box = fileDimBox(m, fs, wOf(it.i), sh)
    }
    shift[it.i] = sh
    boxes.push(box)
    out[it.i] = m
    if (off > it.dist) {
      // เส้นต่อเริ่มที่ขอบแผ่น หรือพ้นป้ายชั้นในที่ขวางอยู่ (ไม่พาดทับตัวอักษร)
      const vert = it.side === 1 || it.side === 3
      for (const end of ['a', 'b'] as const) {
        const t = vert ? m[end].y : m[end].x
        let from = 1
        for (const p of placed) {
          if (p.side !== it.side || !(vert ? t > p.box.y0 && t < p.box.y1 : t > p.box.x0 && t < p.box.x1)) continue
          from = Math.max(from, it.side === 0 ? -p.box.y0 : it.side === 1 ? p.box.x1 - W : it.side === 2 ? p.box.y1 - H : -p.box.x0)
        }
        if (from < off) ext.push({ a: at(from)[end], b: m[end] })
      }
    }
    placed.push({ box, side: it.side })
  }
  const over = Math.max(0, ...boxes.flatMap((b) => [-b.x0, -b.y0, b.x1 - W, b.y1 - H]))
  return { dims: out, ext, shift, pad: Math.max(FILE_DIM_PAD, Math.ceil(over + 3)) }
}
