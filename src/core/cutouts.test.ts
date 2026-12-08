import { describe, expect, it } from 'vitest'
import { getTemplate } from './templates'
import { getMaterial } from './materials'
import { applyCutouts, CUTOUT_MARGIN, cutoutRings } from './cutouts'
import { isCutout, isInked, parseDecos, type Deco, type ShapeEl } from './artwork'
import type { Panel, Vec2 } from './types'

// รูปทรงเจาะทะลุ: กลายเป็น Panel.holes + เส้นตัดเฉพาะเมื่อผลิตได้ (อยู่ในแผงเดียว ห่างขอบ/รอยพับ/รูอื่น ≥ 3 มม.)

const mat = getMaterial('card-art-matte')
const base = getTemplate('tuck-end').generate({ W: 80, D: 50, H: 120, handle: false }, mat)

const bbox = (o: Vec2[]) => ({
  x0: Math.min(...o.map((p) => p.x)),
  y0: Math.min(...o.map((p) => p.y)),
  x1: Math.max(...o.map((p) => p.x)),
  y1: Math.max(...o.map((p) => p.y)),
})
// แผงใหญ่สุด (ผนังหน้า/หลัง) ใช้วางรู
const big: Panel = [...base.panels].sort((a, b) => {
  const A = bbox(a.outline), B = bbox(b.outline)
  return (B.x1 - B.x0) * (B.y1 - B.y0) - (A.x1 - A.x0) * (A.y1 - A.y0)
})[0]
const bb = bbox(big.outline)
const cx = (bb.x0 + bb.x1) / 2
const cy = (bb.y0 + bb.y1) / 2

const circle = (id: string, x: number, y: number, size: number, extra: Partial<ShapeEl> = {}): ShapeEl => ({
  id, type: 'shape', shape: 'ellipse', x: x - size / 2, y: y - size / 2, w: size, h: size, rot: 0,
  fill: '#ff0000', stroke: 'none', strokeW: 0, cutout: true, ...extra,
})

describe('applyCutouts', () => {
  it('รูกลางแผง → เพิ่ม holes ในแผงนั้น + เส้นตัด', () => {
    const { dieline, results } = applyCutouts(base, [circle('a', cx, cy, 30)])
    expect(results).toEqual([{ id: 'a', status: 'ok', panelId: big.id }])
    const p = dieline.panels.find((q) => q.id === big.id)!
    expect(p.holes?.length).toBe((big.holes?.length ?? 0) + 1)
    expect(dieline.segments.length).toBe(base.segments.length + 1)
    expect(dieline.segments.at(-1)!.kind).toBe('cut')
    // แผงอื่นไม่ถูกแตะ
    for (const q of dieline.panels) if (q.id !== big.id) expect(q).toBe(base.panels.find((o) => o.id === q.id))
  })

  it('คร่อมขอบแผง → cross ไม่เจาะ', () => {
    const { dieline, results } = applyCutouts(base, [circle('a', bb.x0, cy, 20)])
    expect(results[0].status).toBe('cross')
    expect(dieline).toBe(base)
  })

  it('ชิดขอบต่ำกว่าระยะขั้นต่ำ → edge', () => {
    const size = 20
    const { results } = applyCutouts(base, [circle('a', bb.x0 + size / 2 + CUTOUT_MARGIN / 2, cy, size)])
    expect(results[0].status).toBe('edge')
  })

  it('ทับหรือชิดรูอื่น → overlap (ชิ้นแรกยังเจาะ)', () => {
    const { dieline, results } = applyCutouts(base, [circle('a', cx, cy, 20), circle('b', cx + 21, cy, 20)])
    expect(results.map((r) => r.status)).toEqual(['ok', 'overlap'])
    expect(dieline.segments.length).toBe(base.segments.length + 1)
  })

  it('เล็กเกินไป → small', () => {
    expect(applyCutouts(base, [circle('a', cx, cy, 2)]).results[0].status).toBe('small')
  })

  it('หมุน/ซ่อน: ชิ้นที่ซ่อนไม่เจาะ และรูตามมุมหมุนของชิ้น', () => {
    expect(applyCutouts(base, [circle('a', cx, cy, 20, { hidden: true })]).results).toEqual([])
    const rect: ShapeEl = { ...circle('r', cx, cy, 10), shape: 'rect', w: 40, h: 10, x: cx - 20, y: cy - 5, rot: 90 }
    const r = bbox(cutoutRings(rect)[0])
    expect(r.x1 - r.x0).toBeCloseTo(10, 1)
    expect(r.y1 - r.y0).toBeCloseTo(40, 1)
  })
})

describe('isCutout / isInked / parse', () => {
  it('รูเจาะไม่พิมพ์หมึก; เส้นตรงและ path เปิดเจาะไม่ได้', () => {
    const c = circle('a', 0, 0, 10)
    expect(isCutout(c)).toBe(true)
    expect(isInked(c)).toBe(false)
    expect(isInked({ ...c, cutout: undefined })).toBe(true)
    expect(isCutout({ ...c, shape: 'line' })).toBe(false)
  })

  it('parse เก็บ cutout เฉพาะรูปทรงที่มีพื้นที่ / path ปิด', () => {
    const raw = [
      circle('a', 50, 50, 10),
      { ...circle('b', 50, 50, 10), shape: 'line' },
      { id: 'p', type: 'path', x: 0, y: 0, w: 10, h: 10, rot: 0, closed: false, cutout: true, stroke: '#000', strokeW: 1, fill: 'none',
        anchors: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] },
    ]
    const out = parseDecos(raw) as Deco[]
    const byId = (id: string) => out.find((d) => d.id === id) as Deco & { cutout?: boolean }
    expect(byId('a').cutout).toBe(true)
    expect(byId('b').cutout).toBeUndefined()
    expect(byId('p')?.cutout).toBeUndefined()
  })
})
