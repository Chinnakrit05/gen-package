import { describe, expect, it } from 'vitest'
import type { PathAnchor, RawAnchor } from './artwork'
import { insertPathAnchor, isPenDoubleClick, penAlignPoints, penHit, penSnapCollapses } from './penTool'

const P = (x: number, y: number, o: Partial<RawAnchor> = {}): RawAnchor => ({ x, y, ...o })

describe('ปากกา: คลิกแล้วได้อะไร', () => {
  it('จุดชิดกัน 3–7 px ยังเป็นจุดใหม่ทุกจุด', () => {
    for (const step of [3, 5, 7, 12])
      for (const px of [0.1, 0.5]) {
        const pts: RawAnchor[] = []
        for (let i = 0; i < 12; i++) {
          const p = P(i * step * px, 0)
          expect(penHit(pts, p, px), `${step}px จุดที่ ${i + 1}`).toBe('place')
          pts.push(p)
        }
      }
  })
  it('คลิกจุดแรก = ปิดรูป (ตั้งแต่สองจุด) แต่ไม่ใช่เมื่อใกล้จุดล่าสุดกว่า', () => {
    const tri = [P(0, 0), P(80, 0), P(80, 60)]
    expect(penHit(tri, P(6, 4), 1)).toBe('close')
    expect(penHit(tri.slice(0, 2), P(2, 0), 1)).toBe('close')
    expect(penHit([P(0, 0), P(3, 0), P(6, 0)], P(9, 0), 1)).toBe('place')
  })
  it('คลิกจุดล่าสุดที่มีแขน = ตัดแขน; ไม่มีแขน = ไม่วางจุดซ้อน; นิ้วแตะกว้างกว่า', () => {
    const arm = [P(0, 0), P(50, 0, { ox: 70, oy: 10, ix: 30, iy: -10 })]
    expect(penHit(arm, P(52, 1), 1)).toBe('cut')
    expect(penHit(arm, P(56, 0), 1)).toBe('place')
    expect(penHit(arm, P(56, 0), 1, true)).toBe('cut')
    expect(penHit([P(0, 0), P(50, 0)], P(50.5, 0), 1)).toBe('same')
  })
  it('ดับเบิลคลิก: กดซ้ำที่เดิมเท่านั้น จุดห่าง 5 px ที่คลิกเร็วไม่นับ', () => {
    const a = { t: 1000, x: 10, y: 10 }
    expect(isPenDoubleClick(a, { t: 1200, x: 11, y: 10 })).toBe(true)
    expect(isPenDoubleClick(a, { t: 1100, x: 15, y: 10 })).toBe(false)
    expect(isPenDoubleClick(a, { t: 1100, x: 15, y: 10 }, true)).toBe(true)
    expect(isPenDoubleClick(a, { t: 1500, x: 10, y: 10 })).toBe(false)
    expect(isPenDoubleClick(null, a)).toBe(false)
  })
  it('จุดใกล้ ๆ ไม่เป็นแนวดูด และดูดแล้วไม่ทับจุดเดิม', () => {
    const pts = [P(0, 0), P(100, 0)]
    expect(penAlignPoints(pts, P(105, 0), 1)).toEqual([pts[0]])
    expect(penSnapCollapses(pts, P(100, 0.5), 1)).toBe(true)
    expect(penSnapCollapses(pts, P(100, 5), 1)).toBe(false)
  })
})

describe('แทรกจุดบนเส้นโดยรูปไม่เปลี่ยน', () => {
  const W = 40, H = 25
  // ไล่จุดบนเส้นรอบรูปเป็นมม.
  const trace = (as: readonly PathAnchor[], closed: boolean) => {
    const out: { x: number; y: number }[] = []
    for (let i = 0; i < (closed ? as.length : as.length - 1); i++) {
      const a = as[i], b = as[(i + 1) % as.length]
      const c = [[a.nx, a.ny], [a.ox ?? a.nx, a.oy ?? a.ny], [b.ix ?? b.nx, b.iy ?? b.ny], [b.nx, b.ny]]
      for (let k = 0; k <= 200; k++) {
        const t = k / 200, u = 1 - t
        const f = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
        out.push({ x: f.reduce((s, q, m) => s + q * c[m][0], 0) * W, y: f.reduce((s, q, m) => s + q * c[m][1], 0) * H })
      }
    }
    return out
  }
  const gap = (a: { x: number; y: number }[], b: { x: number; y: number }[]) =>
    Math.max(...a.map((p) => Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))))
  const blob: PathAnchor[] = [
    { nx: 0.5, ny: 0, ox: 0.8, oy: -0.1, ix: 0.2, iy: 0.1 },
    { nx: 1, ny: 0.5 }, // มุม: ช่วงเข้ามีแขนข้างเดียว ช่วงออกมีแขนข้างเดียว
    { nx: 0.5, ny: 1, ox: 0.1, oy: 1, ix: 0.9, iy: 1.1 },
    { nx: 0.1, ny: 0.7 },
    { nx: 0, ny: 0.3 }, // ช่วงตรง
  ]
  it('ทุกช่วง (โค้งสองแขน/แขนเดียว/ตรง/ช่วงปิด) รูปเดิมเป๊ะ จุดเพิ่มหนึ่ง และอยู่ตรงที่คลิก', () => {
    for (const closed of [true, false]) {
      const before = trace(blob, closed)
      for (let s = 40; s < before.length; s += 77) {
        const p = before[s]
        const r = insertPathAnchor(blob, closed, W, H, p.x / W, p.y / H)!
        expect(r.anchors).toHaveLength(blob.length + 1)
        expect(Math.hypot(r.anchors[r.index].nx * W - p.x, r.anchors[r.index].ny * H - p.y)).toBeLessThan(0.05)
        const after = trace(r.anchors, closed)
        expect(gap(after, before)).toBeLessThan(0.2) // ระยะระหว่างจุดตัวอย่าง ไม่ใช่ความเพี้ยน
        expect(gap(before, after)).toBeLessThan(0.2)
      }
    }
  })
  it('ช่วงตรงได้จุดมุมไม่มีแขน และไม่แก้ค่าเดิม', () => {
    const copy = structuredClone(blob)
    const r = insertPathAnchor(blob, true, W, H, 0.05, 0.5)!
    expect(r.index).toBe(4)
    expect(Object.keys(r.anchors[4]).sort()).toEqual(['nx', 'ny'])
    expect(blob).toEqual(copy)
  })
})
