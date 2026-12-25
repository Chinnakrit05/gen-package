import { describe, expect, it } from 'vitest'
import { elH, elW, makeImageEl, makeNutritionEl, makeShapeEl, makeTextEl, type Deco, type ShapeEl } from './artwork'
import { makeTableGroup } from './editorElements'
import { getMaterial } from './materials'
import { avoidHoles, offsetStacked, placeInView } from './placeInView'
import { generatePouch } from './pouch'
import { TEMPLATES } from './templates'
import type { Dieline } from './types'
import { generateVessel } from './vessel'

const sheet = { width: 300, height: 200 }
const box = (x: number, y: number, w = 20, h = 10): ShapeEl =>
  ({ id: `${x}-${y}`, type: 'shape', shape: 'rect', x, y, w, h, rot: 0, fill: '#000', stroke: 'none', strokeW: 0 })

describe('placeInView', () => {
  it('ซูมอยู่: กึ่งกลางชิ้น = กึ่งกลางส่วนที่เห็น', () => {
    const [e] = placeInView(sheet, [box(140, 95)], { x0: 200, y0: 20, x1: 260, y1: 60 })
    expect([e.x + e.w / 2, e.y + e.h / 2]).toEqual([230, 40])
  })
  it('หลายชิ้น (ตาราง): ย้ายทั้งชุด ระยะระหว่างชิ้นคงเดิม', () => {
    const r = placeInView(sheet, [box(100, 100), box(120, 110)], { x0: 50, y0: 50, x1: 110, y1: 90 })
    expect([r[1].x - r[0].x, r[1].y - r[0].y]).toEqual([20, 10])
    expect([r[0].x + 20, r[0].y + 10]).toEqual([80, 70])
  })
  it('เห็นทั้งแผ่น/ไม่มี blueprint: ตำแหน่งเริ่มต้น', () => {
    for (const v of [null, { x0: -20, y0: -10, x1: 330, y1: 240 }]) {
      expect(placeInView(sheet, [box(140, 95)], v)[0]).toMatchObject({ x: 140, y: 95 })
    }
  })
  it('เลื่อนจอเลยขอบแผ่น: ชิ้นยังอยู่ในแผ่น; สูงกว่าแผ่น = ชิดบน', () => {
    expect(placeInView(sheet, [box(0, 0)], { x0: 290, y0: -100, x1: 390, y1: -20 })[0]).toMatchObject({ x: 280, y: 0 })
    expect(placeInView(sheet, [box(0, 0, 20, 260)], { x0: 40, y0: 40, x1: 80, y1: 80 })[0]).toMatchObject({ x: 50, y: 0 })
  })
})

describe('ชิ้นใหม่เลี่ยงช่องเจาะ (U3 รายงาน ai-pilot รอบ 3)', () => {
  const mat = getMaterial('carton-300')
  const box = (ds: readonly Deco[]) => ({
    x0: Math.min(...ds.map((e) => e.x)), y0: Math.min(...ds.map((e) => e.y)),
    x1: Math.max(...ds.map((e) => e.x + elW(e))), y1: Math.max(...ds.map((e) => e.y + elH(e))),
  })
  const ring = (r: { x: number; y: number }[]) => ({ x0: Math.min(...r.map((p) => p.x)), y0: Math.min(...r.map((p) => p.y)), x1: Math.max(...r.map((p) => p.x)), y1: Math.max(...r.map((p) => p.y)) })
  const onHole = (d: Dieline, ds: readonly Deco[]) => {
    const b = box(ds)
    return d.panels.some((p) => p.holes?.some((o) => { const h = ring(o); return b.x0 < h.x1 && b.x1 > h.x0 && b.y0 < h.y1 && b.y1 > h.y0 }))
  }
  const labels = { head: (i: number) => `หัว ${i}`, cell: 'ข้อความ' }
  const makers: [string, (d: Dieline) => Deco[]][] = [
    ['วงกลม', (d) => [makeShapeEl(d, 'ellipse')]], ['เส้น', (d) => [makeShapeEl(d, 'line')]], ['ข้อความ', (d) => [makeTextEl(d, 'ข้อความ')]],
    ['รูปแนวนอน', (d) => [makeImageEl(d, 'data:,', 1.6)]], ['โภชนาการ', (d) => [makeNutritionEl(d)]], ['ตาราง', (d) => makeTableGroup(d, 3, 4, labels)],
  ]
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: ทุกชนิดชิ้นไม่ทับช่องเจาะ อยู่ในแผ่น และไม่ขยับเมื่อไม่ชน', (_, t) => {
    for (const handle of t.supportsHandle ? [false, true] : [false]) {
      const d = t.generate({ ...t.defaults, handle }, mat)
      for (const [name, make] of makers) {
        const from = make(d)
        const to = avoidHoles(d, from)
        expect(onHole(d, to), `${name} ทับช่องเจาะ`).toBe(false)
        if (!onHole(d, from)) { expect(to, name).toEqual(from); continue }
        const b = box(to)
        const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
        const p = d.panels.map((q) => ring(q.outline)).find((r) => c.x > r.x0 && c.x < r.x1 && c.y > r.y0 && c.y < r.y1)!
        expect(b.x0 >= p.x0 && b.x1 <= p.x1 && b.y0 >= p.y0 && b.y1 <= p.y1, `${name} ล้นแผง`).toBe(true)
        expect(b.x1 - b.x0, name).toBeGreaterThan(8)
      }
    }
  })
  it('กล่องหน้าต่าง: วงกลมยังอยู่แผงหน้าและกลมเท่าเดิม ตารางย้ายไปแผงที่วางได้เต็มขนาด', () => {
    const t = TEMPLATES.find((q) => q.id === 'display-box')!
    const d = t.generate(t.defaults, mat)
    const [e] = avoidHoles(d, [makeShapeEl(d, 'ellipse')]) as ShapeEl[]
    const front = ring(d.panels.find((p) => p.id === 'front')!.outline)
    expect(e.x).toBeGreaterThan(front.x0)
    expect(e.x + e.w).toBeLessThan(front.x1)
    expect(e.w).toBeCloseTo(e.h, 6)
    const table = makeTableGroup(d, 3, 4, labels)
    const moved = avoidHoles(d, table)
    expect(box(moved).x1 - box(moved).x0).toBeCloseTo(box(table).x1 - box(table).x0, 6)
  })
})

describe('ขนาดชิ้นใหม่คิดจากด้านหน้าที่มองเห็น (U2 รายงาน ai-pilot รอบ 3)', () => {
  it('ขวดทุกวัสดุ/ทรง: วงกลมใหม่แคบกว่าครึ่งขวด และอยู่กลางด้านหน้า', () => {
    for (const id of ['glass', 'pet-bottle', 'aluminum']) for (const W of [40, 76, 110]) {
      const v = generateVessel({ W, D: 28, H: 200 }, getMaterial(id))
      const e = makeShapeEl(v.label, 'ellipse')
      expect(e.w, `${id} ${W}`).toBeLessThan(W / 2)
      expect(e.x + e.w / 2).toBeCloseTo(v.circ / 2, 6)
    }
  })
  it('ซองหลังกลาง: อิงด้านหน้า ไม่ใช่ทั้งแผ่นที่พันไปด้านหลัง', () => {
    const d = generatePouch({ W: 110, D: 50, H: 180 }, getMaterial('pouch-foil'), { style: 'pillow' }).label
    expect(makeShapeEl(d, 'ellipse').w).toBeCloseTo(44, 6)
  })
})

describe('offsetStacked (U12 รายงานกระปุกโลหะ)', () => {
  it('กดเพิ่มชนิดเดิมซ้ำ ๆ → เยื้องทีละ 5 มม. ไม่ทับกันพอดี', () => {
    const work: Deco[] = [box(100, 80)]
    for (let i = 1; i <= 3; i++) {
      const [e] = offsetStacked(sheet, [{ ...box(100, 80), id: `n${i}` }], work)
      expect([e.x, e.y]).toEqual([100 + 5 * i, 80 + 5 * i])
      work.push(e)
    }
  })
  it('ชนิดต่างกัน (ข้อความกลางกรอบ) หรือชิ้นซ่อน = อยู่กึ่งกลางตามเดิม และไม่เยื้องจนหลุดแผ่น', () => {
    const circle: ShapeEl = { ...box(100, 80), shape: 'ellipse' }
    expect(offsetStacked(sheet, [circle], [box(100, 80)])[0].x).toBe(100)
    expect(offsetStacked(sheet, [box(100, 80)], [{ ...box(100, 80), hidden: true }])[0].x).toBe(100)
    expect(offsetStacked(sheet, [box(278, 188)], [box(278, 188)])[0]).toMatchObject({ x: 278, y: 188 })
  })
})
