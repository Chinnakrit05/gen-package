import { describe, expect, it } from 'vitest'
import { gradCss, gradVec, makePathEl, type Deco, type PathEl, type ShapeEl, type TextEl } from './artwork'
import { getMaterial } from './materials'
import { newPathWidth } from './newText'
import { filmToArc, generatePouch } from './pouch'
import { pouchZipArtIssues } from './pouchPreflight'
import { sideSnapTargets } from './snap'

// รายงานข้อผิดพลาดถุงมัทฉะ (25 ธ.ค. 2026)
const make = (zipper: boolean) =>
  generatePouch({ W: 140, D: 70, H: 200 }, getMaterial('pouch-foil'), { style: 'stand', zipper, addons: { zipAt: 23 } })
const pouch = make(true)
const text = (y: number, over: Partial<TextEl> = {}): TextEl =>
  ({ id: `t${y}`, type: 'text', text: 'ก', color: '#000000', size: 5, w: 5, x: 40, y, rot: 0, ...over })
const rect = (over: Partial<ShapeEl> = {}): ShapeEl =>
  ({ id: 'r', type: 'shape', shape: 'rect', x: 0, y: 0, w: 20, h: 20, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, ...over })

describe('ลายบนถุงตั้งใน 3D (T4)', () => {
  it('กลางหน้าเป็นขนาดจริง ขอบตรงขอบ และเดินหน้าเสมอ', () => {
    for (const arc of [40, 55, 61, 67, 80]) {
      expect(filmToArc(0, 67, arc)).toBe(0)
      expect(filmToArc(67, 67, arc)).toBeCloseTo(arc)
      expect(filmToArc(-67, 67, arc)).toBeCloseTo(-arc)
      for (let s = 1; s <= 67; s++) expect(filmToArc(s, 67, arc), `${arc}@${s}`).toBeGreaterThan(filmToArc(s - 1, 67, arc))
    }
    // ถุงในรายงาน: วงกลม 84 มม. (ครึ่ง 42) บนช่วงที่ผิวแคบลง 10% เหลือคลาด < 1.5% (เดิม 10%)
    expect(filmToArc(42, 67, 60.3) / 42).toBeGreaterThan(0.985)
  })
})

describe('ซิปพาดทับลาย (U1)', () => {
  it('เตือนข้อความใต้ซิป ไม่เตือนข้อความที่พ้นแนว รูปทรงพื้นหลัง หรือถุงไม่มีซิป', () => {
    const y = pouch.zipY!
    expect(pouchZipArtIssues(pouch, pouch.label, [text(y - 2)])).toMatchObject([{ code: 'zip-art', level: 'warn' }])
    expect(pouchZipArtIssues(pouch, pouch.label, [text(y + 20), rect({ h: 200 })])).toEqual([])
    expect(pouchZipArtIssues(make(false), pouch.label, [text(y - 2)])).toEqual([])
  })
})

describe('ปากกา (U5, U8)', () => {
  const path = (strokeW: number, over: Partial<PathEl> = {}): PathEl =>
    ({ ...makePathEl([{ x: 0, y: 0 }, { x: 10, y: 5 }], false)!, id: `p${strokeW}`, strokeW, ...over })
  it('เส้นใหม่หนาเท่าเส้นล่าสุดในงาน', () => {
    expect(newPathWidth([path(5), path(0.8), rect()])).toBe(1)
    expect(newPathWidth([path(5), rect()])).toBe(5)
    expect(newPathWidth([rect()])).toBeUndefined()
    expect(makePathEl([{ x: 0, y: 0 }, { x: 9, y: 0 }], false, undefined, 5)!.strokeW).toBe(5)
    expect(makePathEl([{ x: 0, y: 0 }, { x: 9, y: 0 }], false)!.strokeW).toBe(2)
  })
  it('ดูดเข้าชิ้นที่อยู่ด้านเดียวกันเท่านั้น เส้นไกด์ใช้ได้ทุกด้าน', () => {
    const front: Deco = rect({ id: 'f', x: 33.3, y: 61.7 })
    const back: Deco = rect({ id: 'b', x: 203.3, y: 91.7 })
    const at = sideSnapTargets(pouch.label, [front, back], [{ axis: 'y', pos: 12.3 }])
    const f = at({ x: 70, y: 120 })
    const b = at({ x: 210, y: 120 })
    expect([f.xs.includes(33.3), f.ys.includes(61.7), f.ys.includes(91.7), f.ys.includes(12.3)]).toEqual([true, true, false, true])
    expect([b.xs.includes(203.3), b.ys.includes(91.7), b.ys.includes(61.7), b.ys.includes(12.3)]).toEqual([true, true, false, true])
  })
})

describe('สีไล่บนปุ่มสี (T3)', () => {
  it('ทิศเดียวกับที่วาดบนแบบทุกมุม', () => {
    for (const angle of [0, 45, 90, 180, 270]) {
      const css = Number(/linear-gradient\((-?\d+)deg/.exec(gradCss({ from: '#ffffff', to: '#000000', angle }))![1]) * Math.PI / 180
      const v = gradVec(angle)
      const len = Math.hypot(v.x2 - v.x1, v.y2 - v.y1)
      // CSS: 0° = ขึ้น, 90° = ขวา
      expect(Math.sin(css)).toBeCloseTo((v.x2 - v.x1) / len)
      expect(-Math.cos(css)).toBeCloseTo((v.y2 - v.y1) / len)
    }
  })
})
