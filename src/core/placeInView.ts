import { elH, elW, scaleDecos, type Deco } from './artwork'
import type { Dieline, Panel, Vec2 } from './types'

/** กรอบของแผ่นคลี่ (มม.) ที่เห็นบนจอตอนนี้ */
export type SheetRect = { x0: number; y0: number; x1: number; y1: number }

/**
 * ชิ้นที่เพิ่งเพิ่ม → ย้ายทั้งชุดมากึ่งกลางส่วนของแบบที่เห็นบนจอ (ผู้ใช้ขอ 23 ธ.ค. 2026 — ซูมอยู่แล้วชิ้นใหม่ไปโผล่นอกจอ หาไม่เจอ)
 * เห็นทั้งแผ่นอยู่แล้ว (ซูมพอดีจอ) หรือไม่มี blueprint บนจอ → คงตำแหน่งเริ่มต้นกลางหน้าโชว์
 * กึ่งกลางจอเลยแผ่นออกไป → ดึงกลับเข้าแผ่น และกรอบชุดไม่ล้นแผ่นเมื่อวางได้
 */
export function placeInView<T extends Deco>(dieline: Pick<Dieline, 'width' | 'height'>, els: readonly T[], view: SheetRect | null): T[] {
  const { width, height } = dieline
  if (!els.length || !view || (view.x0 <= 0 && view.y0 <= 0 && view.x1 >= width && view.y1 >= height)) return [...els]
  const x0 = Math.min(...els.map((e) => e.x))
  const y0 = Math.min(...els.map((e) => e.y))
  const w = Math.max(...els.map((e) => e.x + elW(e))) - x0
  const h = Math.max(...els.map((e) => e.y + elH(e))) - y0
  const fit = (mid: number, size: number, sheet: number) =>
    Math.max(0, Math.min(sheet - size, mid - size / 2)) // ชุดใหญ่กว่าแผ่น = ชิดขอบซ้าย/บน
  const dx = fit((view.x0 + view.x1) / 2, w, width) - x0
  const dy = fit((view.y0 + view.y1) / 2, h, height) - y0
  return els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }))
}

const STACK_STEP = 5 // มม. เท่าระยะเยื้องตอนวาง (Ctrl+V)
const STACK_SAME = 0.5 // มม. กึ่งกลางห่างกันไม่เกินนี้ = ทับกันพอดี
/**
 * ชิ้นใหม่ที่กึ่งกลางตรงกับชิ้นชนิดเดียวกันที่มีอยู่ (กดเพิ่มข้อความ/รูปทรงเดิมซ้ำ) → เยื้องลงขวาทีละ 5 มม. ให้เห็นว่ามีสองชิ้น
 * (U12 รายงานกระปุกโลหะ); เทียบเฉพาะชนิดเดียวกัน ข้อความชิ้นแรกบนรูปทรงจึงยังอยู่กึ่งกลางรูป และไม่เยื้องจนหลุดแผ่น
 */
export function offsetStacked<T extends Deco>(dieline: Pick<Dieline, 'width' | 'height'>, els: readonly T[], decos: readonly Deco[]): T[] {
  const kind = (d: Deco) => (d.type === 'shape' ? `shape:${d.shape}` : d.type)
  const mid = (d: Deco) => ({ x: d.x + elW(d) / 2, y: d.y + elH(d) / 2 })
  const there = decos.filter((d) => !d.hidden).map((d) => ({ kind: kind(d), ...mid(d) }))
  const stacked = (shift: number) => els.some((e) => {
    const m = mid(e)
    return there.some((o) => o.kind === kind(e) && Math.abs(o.x - m.x - shift) <= STACK_SAME && Math.abs(o.y - m.y - shift) <= STACK_SAME)
  })
  if (!els.length || !stacked(0)) return [...els]
  const x1 = Math.max(...els.map((e) => e.x + elW(e)))
  const y1 = Math.max(...els.map((e) => e.y + elH(e)))
  for (let s = STACK_STEP; x1 + s <= dieline.width && y1 + s <= dieline.height; s += STACK_STEP) {
    if (!stacked(s)) return els.map((e) => ({ ...e, x: e.x + s, y: e.y + s }))
  }
  return [...els]
}

type Rect = SheetRect
const HOLE_GAP = 3 // มม. ห่างช่องเจาะและขอบแผง
const MIN_SHORT = 8 // มม. ชิ้นเดี่ยวย่อแล้วด้านสั้นเล็กกว่านี้ = ไปแผงอื่นดีกว่า
const ringBox = (ring: readonly Vec2[]): Rect => ({
  x0: Math.min(...ring.map((p) => p.x)), y0: Math.min(...ring.map((p) => p.y)),
  x1: Math.max(...ring.map((p) => p.x)), y1: Math.max(...ring.map((p) => p.y)),
})
const area = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0)
const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-6 && a.x1 > b.x0 + 1e-6 && a.y0 < b.y1 - 1e-6 && a.y1 > b.y0 + 1e-6
function inside(p: Vec2, ring: readonly Vec2[]): boolean {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

// ที่ว่างบนแผงซึ่งวางกรอบ w×h ได้โดยไม่ทับช่องเจาะ ใกล้จุด `at` ที่สุด (เท่ากัน = ด้านบน/ซ้ายก่อน)
function freeSpot(panel: Panel, w: number, h: number, at: Vec2): Vec2 | null {
  const r = ringBox(panel.outline)
  const lo = { x: r.x0 + HOLE_GAP, y: r.y0 + HOLE_GAP }
  const hi = { x: r.x1 - HOLE_GAP - w, y: r.y1 - HOLE_GAP - h }
  if (hi.x < lo.x - 1e-6 || hi.y < lo.y - 1e-6) return null
  const holes = (panel.holes ?? []).map(ringBox).map((o) => ({ x0: o.x0 - HOLE_GAP, y0: o.y0 - HOLE_GAP, x1: o.x1 + HOLE_GAP, y1: o.y1 + HOLE_GAP }))
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  const xs = [at.x - w / 2, lo.x, hi.x, ...holes.flatMap((o) => [o.x0 - w, o.x1])].map((v) => clamp(v, lo.x, hi.x))
  const ys = [at.y - h / 2, lo.y, hi.y, ...holes.flatMap((o) => [o.y0 - h, o.y1])].map((v) => clamp(v, lo.y, hi.y))
  let best: Vec2 | null = null
  let far = Infinity
  for (const y of ys) for (const x of xs) {
    const box = { x0: x, y0: y, x1: x + w, y1: y + h }
    if (holes.some((o) => overlaps(box, o))) continue
    if (![[x, y], [x + w, y], [x, y + h], [x + w, y + h]].every(([px, py]) => inside({ x: px, y: py }, panel.outline))) continue
    const d = Math.hypot(x + w / 2 - at.x, y + h / 2 - at.y)
    if (d < far - 1e-6 || (d < far + 1e-6 && best && (y < best.y - 1e-6 || (y < best.y + 1e-6 && x < best.x)))) { far = d; best = { x, y } }
  }
  return best
}

/**
 * ชิ้นใหม่ที่ตกทับช่องเจาะ (หน้าต่าง/ช่องขวด/รูหิ้ว/รูปที่ผู้ใช้เจาะเอง) มองไม่เห็นใน 3D → ย้ายไปเนื้อแผงที่ใกล้สุด (U3 รายงาน ai-pilot รอบ 3):
 * แผงเดิมก่อน ย่อเท่าที่จำเป็น — ชิ้นเดี่ยวย่อจนเล็กเกิน หรือตาราง/ข้อมูลโภชนาการที่ย่อแล้วอ่านไม่ออก = ไปแผงใหญ่แผงอื่นที่วางได้ใหญ่สุด
 */
export function avoidHoles<T extends Deco>(dieline: Pick<Dieline, 'panels'>, els: readonly T[]): T[] {
  if (!els.length || !dieline.panels.some((p) => p.holes?.length)) return [...els]
  const x0 = Math.min(...els.map((e) => e.x))
  const y0 = Math.min(...els.map((e) => e.y))
  const w = Math.max(...els.map((e) => e.x + elW(e))) - x0
  const h = Math.max(...els.map((e) => e.y + elH(e))) - y0
  const box = { x0, y0, x1: x0 + w, y1: y0 + h }
  const at = { x: x0 + w / 2, y: y0 + h / 2 }
  const hit = dieline.panels.filter((p) => p.holes?.some((o) => overlaps(box, ringBox(o))))
  if (!hit.length) return [...els]
  const own = hit.find((p) => inside(at, p.outline)) ?? hit[0]
  const fit = (panel: Panel): { k: number; pos: Vec2 } | null => {
    for (let k = 1; k >= 0.1; k -= 0.01) {
      const pos = freeSpot(panel, w * k, h * k, at)
      if (pos) return { k, pos }
    }
    return null
  }
  const here = fit(own)
  const table = els.length > 1 || els[0].type === 'nutrition'
  const good = here && (here.k > 0.995 || (table ? here.k >= 0.8 : Math.min(w, h) * here.k >= MIN_SHORT))
  const size = area(ringBox(own.outline))
  const others = good ? [] : dieline.panels
    .filter((p) => p !== own && !p.id.includes('glue') && area(ringBox(p.outline)) >= size * 0.4)
    .flatMap((p) => { const f = fit(p); return f ? [{ ...f, d: Math.hypot(f.pos.x + (w * f.k) / 2 - at.x, f.pos.y + (h * f.k) / 2 - at.y) }] : [] })
    .sort((a, b) => b.k - a.k || a.d - b.d)
  const to = good ? here : others[0] && (!here || others[0].k > here.k) ? others[0] : here
  if (!to) return [...els]
  // ขนาดตัวอักษรลงตัวทศนิยมเดียวในช่องขนาด
  const one = els[0]
  const k = to.k < 0.995 && els.length === 1 && one.type === 'text' ? Math.floor(one.size * to.k * 10) / 10 / one.size : to.k
  const moved = k > 0.995 ? [...els] : (scaleDecos([...els], k) as T[]).map((e) => (e.type === 'text' && e.boxW ? { ...e, boxW: e.boxW * k } : e))
  const nx = to.pos.x + (w * (to.k - k)) / 2 - x0 * (k > 0.995 ? 1 : k)
  const ny = to.pos.y + (h * (to.k - k)) / 2 - y0 * (k > 0.995 ? 1 : k)
  return moved.map((e) => ({ ...e, x: e.x + nx, y: e.y + ny }))
}
