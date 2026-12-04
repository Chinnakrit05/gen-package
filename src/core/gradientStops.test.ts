import { describe, expect, it } from 'vitest'
import { addGradStops, gradColorAt, gradCss, gradientSVGString, gradStops, gradWithStops, parseGrad, type GradientDef } from './artwork'
import { proofDeco } from './softProof'

const base: GradientDef = { from: '#ffffff', to: '#061fa6', angle: 90 }

describe('ไล่สีหลายจุด + ความทึบต่อจุด', () => {
  it('ไม่มี stops = สองจุด from→to ทึบ (งานเดิมไม่เปลี่ยน)', () => {
    expect(gradStops(base)).toEqual([{ color: '#ffffff', at: 0 }, { color: '#061fa6', at: 1 }])
    expect(gradientSVGString({ id: 'a', grad: base })).toContain('<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#061fa6"/>')
  })

  it('SVG เขียนทุกจุด + stop-opacity', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0, alpha: 0.5 }, { color: '#ff0000', at: 0.4 }, { color: '#061fa6', at: 1 }])
    const svg = gradientSVGString({ id: 'a', grad: g })
    expect(svg).toContain('<stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/>')
    expect(svg).toContain('<stop offset="0.4" stop-color="#ff0000"/>')
    expect(svg.match(/<stop /g)).toHaveLength(3)
  })

  it('ปลายสองข้างตาม from/to เสมอ — แก้ from แบบเดิมแล้วจุดแรกเปลี่ยนตาม', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#ff0000', at: 0.5 }, { color: '#061fa6', at: 1 }])
    expect(gradStops({ ...g, from: '#00ff00' })[0].color).toBe('#00ff00')
  })

  it('สองจุดที่ 0/1 ทึบ เก็บแบบเดิมไม่มี stops; เรียงตามตำแหน่ง', () => {
    expect(gradWithStops(base, [{ color: '#111111', at: 1 }, { color: '#222222', at: 0 }])).toEqual({ ...base, from: '#222222', to: '#111111' })
  })

  it('parse ไป-กลับได้ค่าเดิม และตัดจุดที่ผิดรูป', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#ff0000', at: 0.3, alpha: 0.2 }, { color: '#061fa6', at: 1 }])
    expect(parseGrad(JSON.parse(JSON.stringify(g)))).toEqual(g)
    expect(parseGrad({ ...base, stops: [{ color: '#fff', at: 'x' }, { at: 0.2 }] })).toEqual(base)
    expect(parseGrad({ ...base, stops: [{ color: '#ffffff', at: -1, alpha: 4 }, { color: '#061fa6', at: 2 }] })?.stops).toBeUndefined()
  })

  it('canvas ใส่ rgba ตามความทึบ; CSS ตัวอย่างมีทุกจุด', () => {
    const calls: [number, string][] = []
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0, alpha: 0.25 }, { color: '#061fa6', at: 1 }])
    addGradStops({ addColorStop: (o: number, c: string) => calls.push([o, c]) } as unknown as CanvasGradient, g)
    expect(calls).toEqual([[0, 'rgba(255, 255, 255, 0.25)'], [1, '#061fa6']])
    expect(gradCss(g)).toBe('linear-gradient(90deg, rgba(255, 255, 255, 0.25) 0%, #061fa6 100%)')
  })

  it('สีกลางทางสำหรับจุดใหม่', () => {
    expect(gradColorAt({ from: '#000000', to: '#ffffff', angle: 0 }, 0.5)).toEqual({ color: '#808080', alpha: 1 })
  })

  it('soft-proof แปลงสีทุกจุด', () => {
    const g = gradWithStops(base, [{ color: '#ffffff', at: 0 }, { color: '#00ff00', at: 0.5 }, { color: '#061fa6', at: 1 }])
    const d = proofDeco({ id: 's', type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, grad: g } as never)
    expect((d as { grad: GradientDef }).grad.stops?.[1].color).not.toBe('#00ff00')
  })
})
