import { describe, expect, it } from 'vitest'
import { edgedShapeRing, parseDeco, shapeBaseRing, shapeSVG, type ShapeEl } from './artwork'
import { edgeDepthMm, edgeProfile, edgeRing, ringPerimeter, SHAPE_EDGE_KINDS, type ShapeEdge } from './shapeEdge'
import { shapeBoolean } from './shapeBoolean'

const shape = (over: Partial<ShapeEl> = {}): ShapeEl =>
  ({ id: 's', type: 'shape', shape: 'ellipse', x: 0, y: 0, w: 40, h: 40, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, ...over }) as ShapeEl
const edge = (kind: ShapeEdge['kind'], n = 24, depth = 50): ShapeEdge => ({ kind, n, depth })
// จำนวนยอดลอน = จุดที่ระยะจากกึ่งกลางสูงกว่าเพื่อนบ้านทั้งสองข้าง (ลอนครึ่งวงมียอดแบนสองจุดเท่ากัน → นับแบบ ≥ ซ้าย > ขวา)
const peaks = (ring: { x: number; y: number }[]) => {
  const r = ring.map((p) => Math.hypot(p.x, p.y))
  return r.filter((v, i) => v >= r[(i + r.length - 1) % r.length] && v > r[(i + 1) % r.length] + 1e-9).length
}
const area = (ring: { x: number; y: number }[]) =>
  Math.abs(ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p.x * q.y - q.x * p.y }, 0) / 2)

describe('ขอบตรา ShapeEl.edge', () => {
  it('profile ทุกชนิดเป็น 0 ที่ปลายฟัน และ 1 ที่กลางฟัน — รอยต่อฟันอยู่บนเส้นฐานเสมอ', () => {
    for (const k of SHAPE_EDGE_KINDS) {
      expect(edgeProfile(k, 0)).toBeCloseTo(0, 9)
      expect(edgeProfile(k, 1)).toBeCloseTo(0, 9)
      expect(edgeProfile(k, 0.5)).toBeCloseTo(1, 9)
    }
  })

  it('วงกลม: จำนวนลอนตามที่ตั้ง ยอดแตะกรอบเดิม ไม่ล้นกรอบ', () => {
    for (const k of SHAPE_EDGE_KINDS) {
      const ring = edgedShapeRing({ ...shape(), edge: edge(k, 18) })
      expect(peaks(ring)).toBe(18)
      const maxR = Math.max(...ring.map((p) => Math.hypot(p.x, p.y)))
      expect(maxR).toBeLessThanOrEqual(20 + 1e-6)
      expect(maxR).toBeGreaterThan(19.9)
    }
  })

  it('สี่เหลี่ยม: ฟันจบที่มุมพอดี (มุมของฐานที่หดเข้าอยู่ในเส้น) ยอดแตะกรอบ ไม่ล้นกรอบ', () => {
    const e = { ...shape({ shape: 'rect', w: 60, h: 30 }), edge: edge('zigzag', 18) }
    const ring = edgedShapeRing(e)
    for (const p of ring) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(30 + 1e-6)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(15 + 1e-6)
    }
    expect(Math.min(...ring.map((p) => p.x))).toBeCloseTo(-30, 6)
    expect(Math.min(...ring.map((p) => p.y))).toBeCloseTo(-15, 6)
    const d = edgeDepthMm(e.edge, ringPerimeter(shapeBaseRing(e)), 60, 30)
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = { x: sx * (30 - d), y: sy * (15 - d) }
      expect(ring.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1e-6)).toBe(true)
    }
  })

  it('ความลึก 100% ของลอน = ครึ่งวงกลม (สูง = ครึ่งระยะฟัน)', () => {
    const base = shapeBaseRing({ shape: 'ellipse', w: 40, h: 40 })
    const ring = edgeRing(base, edge('scallop', 20, 100), 2)
    const maxR = Math.max(...ring.map((p) => Math.hypot(p.x, p.y)))
    expect(maxR).toBeCloseTo(22, 1)
    expect(ringPerimeter(base)).toBeGreaterThan(125)
  })

  it('ไฟล์ SVG ใช้ path เส้นเดียวกัน; parse เก็บค่า/ตัดเข้าช่วง/ทิ้งชนิดที่ไม่รู้จัก', () => {
    const e = shape({ edge: edge('wave', 30, 70) })
    expect(shapeSVG(e, '')).toMatch(/^<path d="M[^"]+ Z" fill="#ff0000"/)
    const back = parseDeco(JSON.parse(JSON.stringify(e))) as ShapeEl
    expect(back.edge).toEqual({ kind: 'wave', n: 30, depth: 70 })
    expect((parseDeco({ ...e, edge: { kind: 'wave', n: 999, depth: -5 } }) as ShapeEl).edge).toEqual({ kind: 'wave', n: 80, depth: 10 })
    expect((parseDeco({ ...e, edge: { kind: 'flower', n: 10, depth: 50 } }) as ShapeEl).edge).toBeUndefined()
    expect((parseDeco({ ...e, shape: 'line', h: 1, edge: { kind: 'wave', n: 10, depth: 50 } }) as ShapeEl).edge).toBeUndefined()
  })

  it('รวมรูปร่างใช้เส้นรอบรูปหยัก: ผนวกกับตัวเองได้พื้นที่เท่ารูปหยัก', () => {
    const a = shape({ id: 'a', edge: edge('scallop', 16, 80) })
    const b = shape({ id: 'b', edge: edge('scallop', 16, 80) })
    const r = shapeBoolean([a, b], ['a', 'b'], 'union')!
    const ringA = edgedShapeRing({ ...a, edge: a.edge! })
    expect(r.w * r.h).toBeGreaterThan(0)
    const pts = r.anchors.map((p) => ({ x: p.nx * r.w, y: p.ny * r.h }))
    expect(area(pts)).toBeCloseTo(area(ringA), 0)
  })
})
