// จัดเส้นบอกขนาดบน blueprint (พรีวิวบนจอเท่านั้น — ไฟล์ส่งออกใช้ตำแหน่งเดิมของ generator) (pure)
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
