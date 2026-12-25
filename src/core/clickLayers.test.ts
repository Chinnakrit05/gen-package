import { describe, expect, it } from 'vitest'
import type { Deco } from './artwork'
import { clickLayers, isSeeThrough, nextLayer } from './clickLayers'

const shape = (id: string, o: Record<string, unknown> = {}) =>
  ({ id, type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10, rot: 0, fill: 'none', stroke: '#000000', strokeW: 1, ...o }) as unknown as Deco
const text = (id: string) => ({ id, type: 'text', text: 'ก', x: 0, y: 0, rot: 0, size: 5, color: '#000000' }) as unknown as Deco

describe('คลิกซ้ำผ่านชิ้นโปร่ง', () => {
  it('โปร่ง = รูปทรง/เส้นปิดที่ไม่มีสีพื้น ไล่สี หรือลายพื้น และไม่ใช่รูเจาะ', () => {
    expect(isSeeThrough(shape('a'))).toBe(true)
    expect(isSeeThrough(shape('a', { fill: '#ffffff' }))).toBe(false)
    expect(isSeeThrough(shape('a', { grad: { from: '#000000', to: '#ffffff', angle: 0 } }))).toBe(false)
    expect(isSeeThrough(shape('a', { pattern: { kind: 'dots', color: '#000000', size: 4, angle: 0 } }))).toBe(false)
    expect(isSeeThrough(shape('a', { cutout: true }))).toBe(false)
    expect(isSeeThrough(shape('a', { shape: 'line' }))).toBe(false)
    expect(isSeeThrough(text('t'))).toBe(false)
    expect(isSeeThrough({ type: 'nutrition', paper: false } as unknown as Deco)).toBe(true)
    expect(isSeeThrough({ type: 'nutrition' } as unknown as Deco)).toBe(false)
  })

  it('หยุดที่ชิ้นทึบชิ้นแรก — ไม่เลือกชิ้นที่ถูกบังจนมองไม่เห็น', () => {
    const ids = (l: Deco[]) => l.map((d) => d.id)
    expect(ids(clickLayers([shape('f'), text('t'), shape('bg', { fill: '#ffffff' })]))).toEqual(['f', 't'])
    expect(ids(clickLayers([shape('solid', { fill: '#ffffff' }), text('t')]))).toEqual(['solid'])
    expect(ids(clickLayers([shape('f1'), shape('f2')]))).toEqual(['f1', 'f2'])
  })

  it('วนจากบนลงล่างแล้วกลับบน; ชิ้นเดียว = ไม่เปลี่ยน', () => {
    const l = [shape('f1'), shape('f2'), shape('bg', { fill: '#ffffff' })]
    expect(nextLayer(l, 'f1')?.id).toBe('f2')
    expect(nextLayer(l, 'bg')?.id).toBe('f1')
    expect(nextLayer([l[0]], 'f1')).toBeNull()
    expect(nextLayer(l, 'x')).toBeNull()
  })
})
