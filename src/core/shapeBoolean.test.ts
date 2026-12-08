import { describe, expect, it } from 'vitest'
import { parseDecos, pathDataString, pathPointEditable, type Deco, type PathEl, type ShapeEl } from './artwork'
import { applyShapeBoolean, canShapeBoolean, decoRings, shapeBoolean } from './shapeBoolean'

const rect = (id: string, x: number, y: number, w: number, h: number, extra: Partial<ShapeEl> = {}): ShapeEl =>
  ({ id, type: 'shape', shape: 'rect', x, y, w, h, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, ...extra })

// พื้นที่ที่เติมจริง (evenodd): วงที่อยู่ในวงอื่นเป็นรู — ผลของ polygon-clipping ไม่มีวงซ้อนเกินสองชั้น
const ringArea = (r: [number, number][]) => {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return Math.abs(a / 2)
}
const inside = (p: [number, number], r: [number, number][]) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j]
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < xi + ((xj - xi) * (p[1] - yi)) / (yj - yi)) c = !c
  }
  return c
}
const filledArea = (e: PathEl) => {
  const rings = decoRings(e)
  return rings.reduce((sum, r, i) => {
    const holes = rings.filter((o, j) => j !== i && inside(r[0], o)).length
    return sum + (holes % 2 ? -1 : 1) * ringArea(r)
  }, 0)
}

describe('shapeBoolean', () => {
  const a = rect('a', 0, 0, 20, 10)
  const b = rect('b', 10, 0, 20, 10, { fill: '#0000ff' })

  it('union of overlapping rects = one outline with the bottom shape style', () => {
    const r = shapeBoolean([a, b], ['a', 'b'], 'union')!
    expect(r.type).toBe('path')
    expect(r.closed).toBe(true)
    expect(r.subpaths).toBeUndefined()
    expect(r.fill).toBe('#ff0000')
    expect([r.x, r.y, r.w, r.h]).toEqual([0, 0, 30, 10])
    expect(filledArea(r)).toBeCloseTo(300, 3)
  })

  it('difference cuts the upper shapes out of the bottom one (hole = subpath)', () => {
    const outer = rect('o', 0, 0, 30, 30)
    const inner = rect('i', 10, 10, 10, 10)
    const r = shapeBoolean([outer, inner], ['o', 'i'], 'difference')!
    expect(r.subpaths?.length).toBe(1)
    expect(filledArea(r)).toBeCloseTo(800, 3)
    expect(pathDataString(r, (x, y) => [x, y]).match(/M /g)?.length).toBe(2)
  })

  it('difference follows layer order, not selection order', () => {
    const r = shapeBoolean([a, b], ['b', 'a'], 'difference')!
    expect([r.x, r.w]).toEqual([0, 10])
  })

  it('intersection keeps only the overlap; disjoint shapes give null', () => {
    const r = shapeBoolean([a, b], ['a', 'b'], 'intersection')!
    expect([r.x, r.y, r.w, r.h]).toEqual([10, 0, 10, 10])
    expect(filledArea(r)).toBeCloseTo(100, 3)
    expect(shapeBoolean([a, rect('c', 50, 50, 5, 5)], ['a', 'c'], 'intersection')).toBeNull()
  })

  it('exclude keeps what does not overlap: two islands, the overlap is gone', () => {
    const r = shapeBoolean([a, b], ['a', 'b'], 'exclude')!
    expect([r.x, r.y, r.w, r.h]).toEqual([0, 0, 30, 10])
    expect(r.subpaths).toHaveLength(1) // ซ้าย 0–10 และขวา 20–30
    expect(filledArea(r)).toBeCloseTo(200, 3)
    expect(r.fill).toBe('#ff0000') // สีของชิ้นล่างสุด
    // ชิ้นเล็กอยู่ในชิ้นใหญ่ = เจาะเป็นรู; ไม่ซ้อนกันเลย = เหมือนผนวกรวม
    const ring = shapeBoolean([rect('big', 0, 0, 20, 20), rect('in', 5, 5, 10, 10)], ['big', 'in'], 'exclude')!
    expect(filledArea(ring)).toBeCloseTo(300, 3)
    expect(filledArea(shapeBoolean([a, rect('c', 50, 50, 5, 5)], ['a', 'c'], 'exclude')!)).toBeCloseTo(225, 3)
    // ซ้อนกันพอดีทั้งชิ้น = ไม่เหลือพื้นที่
    expect(shapeBoolean([a, rect('d', 0, 0, 20, 10)], ['a', 'd'], 'exclude')).toBeNull()
  })

  it('union of disjoint shapes keeps both islands', () => {
    const r = shapeBoolean([a, rect('c', 50, 50, 5, 5)], ['a', 'c'], 'union')!
    expect(r.subpaths?.length).toBe(1)
    expect(filledArea(r)).toBeCloseTo(225, 3)
  })

  it('respects rotation and flip of the inputs', () => {
    const sq = rect('s', 0, 0, 10, 10, { rot: 45 })
    const r = shapeBoolean([sq, rect('t', -50, -50, 200, 200)], ['s', 't'], 'intersection')!
    expect(r.w).toBeCloseTo(10 * Math.SQRT2, 3)
    expect(r.h).toBeCloseTo(10 * Math.SQRT2, 3)
    const tri: ShapeEl = { ...rect('tri', 0, 0, 10, 10), shape: 'triangle', flipY: true }
    const big = rect('big', -5, 5, 20, 20)
    // สามเหลี่ยมพลิกคว่ำ = ปลายแหลมชี้ลง ฐานอยู่บน y=0 — ส่วนที่ซ้อนกับ y ≥ 5 คือครึ่งล่าง = 1/4 ของพื้นที่
    const i = shapeBoolean([tri, big], ['tri', 'big'], 'intersection')!
    expect(filledArea(i)).toBeCloseTo(50 / 4, 4)
  })

  it('ellipse and rounded shapes are flattened to their outline', () => {
    const e: ShapeEl = { ...rect('e', 0, 0, 20, 20), shape: 'ellipse' }
    const r = shapeBoolean([e, rect('z', 100, 0, 1, 1)], ['e', 'z'], 'union')!
    expect(filledArea(r) - 1).toBeCloseTo(Math.PI * 100, 0)
    const rr = shapeBoolean([rect('r', 0, 0, 20, 20, { radius: 5 }), rect('z', 100, 0, 1, 1)], ['r', 'z'], 'union')!
    expect(filledArea(rr) - 1).toBeCloseTo(400 - (4 - Math.PI) * 25, 0)
  })

  it('a path with subpaths feeds back in with evenodd meaning (holes stay holes)', () => {
    const ring = shapeBoolean([rect('o', 0, 0, 30, 30), rect('i', 10, 10, 10, 10)], ['o', 'i'], 'difference')!
    const filler = rect('f', 10, 10, 10, 10)
    const again = shapeBoolean([ring, filler], [ring.id, 'f'], 'intersection')
    expect(again).toBeNull()
    const whole = shapeBoolean([ring, filler], [ring.id, 'f'], 'union')!
    expect(whole.subpaths).toBeUndefined()
    expect(filledArea(whole)).toBeCloseTo(900, 3)
  })

  it('canShapeBoolean needs ≥ 2 unlocked area shapes', () => {
    const line: ShapeEl = { ...rect('l', 0, 0, 10, 1), shape: 'line' }
    const text = { id: 't', type: 'text', text: 'x', color: '#000', size: 5, w: 5, x: 0, y: 0, rot: 0 } as Deco
    expect(canShapeBoolean([a, b], ['a', 'b'])).toBe(true)
    expect(canShapeBoolean([a, b], ['a'])).toBe(false)
    expect(canShapeBoolean([a, line], ['a', 'l'])).toBe(false)
    expect(canShapeBoolean([a, text], ['a', 't'])).toBe(false)
    expect(canShapeBoolean([a, { ...b, locked: true }], ['a', 'b'])).toBe(false)
  })

  it('applyShapeBoolean replaces the picked shapes at the bottom shape layer', () => {
    const c = rect('c', 100, 100, 5, 5)
    const res = applyShapeBoolean([c, a, rect('m', 60, 60, 2, 2), b], ['a', 'b'], 'union')!
    expect(res.decos.map((d) => d.id)).toEqual(['c', res.id, 'm'])
  })

  it('results with flattened curves or holes hide point editing; straight results keep it', () => {
    expect(pathPointEditable(shapeBoolean([a, b], ['a', 'b'], 'union')!)).toBe(true)
    const e: ShapeEl = { ...rect('e', 10, 0, 20, 20), shape: 'ellipse' }
    expect(pathPointEditable(shapeBoolean([rect('s', 0, 0, 20, 20), e], ['s', 'e'], 'difference')!)).toBe(false)
    expect(pathPointEditable(shapeBoolean([rect('o', 0, 0, 30, 30), rect('i', 10, 10, 10, 10)], ['o', 'i'], 'difference')!)).toBe(false)
  })

  it('subpaths survive the project parser', () => {
    const r = shapeBoolean([rect('o', 0, 0, 30, 30), rect('i', 10, 10, 10, 10)], ['o', 'i'], 'difference')!
    const [back] = parseDecos(JSON.parse(JSON.stringify([r])))
    expect((back as PathEl).subpaths).toEqual(r.subpaths)
  })
})
