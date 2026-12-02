import { describe, expect, it } from 'vitest'
import { DIM_FIRST_LANE_PX, layoutDims } from './dimLayout'
import { TEMPLATES } from './templates'
import { getMaterial } from './materials'
import { generatePouch, POUCH_STYLES } from './pouch'
import type { Dieline } from './types'

const PPM = 1.6 // ~ซูมพอดีจอของแผ่นใหญ่

function dielines(): [string, Dieline][] {
  const out: [string, Dieline][] = TEMPLATES.map((tp) => {
    const mat = tp.id === 'card' ? getMaterial('card-art-matte') : tp.id === 'sticker' ? getMaterial('sticker-vinyl') : getMaterial('carton-300')
    return [tp.id, tp.generate(tp.defaults, mat)]
  })
  for (const st of POUCH_STYLES) out.push([`pouch-${st.id}`, generatePouch({ W: 140, D: 80, H: 215 }, getMaterial('pouch-foil'), { style: st.id }).label])
  return out
}

describe('layoutDims — เส้นบอกขนาดบน blueprint', () => {
  it('กล่องไปรษณีย์: "D" กับความสูงรวมด้านเดียวกันไม่ซ้อนแนวเดียวกันอีก', () => {
    const d = TEMPLATES.find((tp) => tp.id === 'mailer')!.generate({ W: 200, D: 140, H: 60, handle: false }, getMaterial('carton-300'))
    const right = layoutDims(d.dims, d.width, d.height, PPM).filter((l) => l.side === 1).map((l) => l.dim.a.x)
    expect(right.length).toBeGreaterThanOrEqual(2)
    expect(new Set(right.map((x) => x.toFixed(3))).size).toBe(right.length)
  })

  it.each(dielines())('%s: เส้นนอกแผ่นห่างขอบ ≥ ชั้นแรก และเส้นที่ซ้อนแนวเดียวกันไม่ทับกัน', (_id, d) => {
    const laid = layoutDims(d.dims, d.width, d.height, PPM)
    for (const l of laid) {
      if (l.side === undefined) continue
      const { a, b } = l.dim
      const dist = l.side === 0 ? -a.y : l.side === 1 ? a.x - d.width : l.side === 2 ? a.y - d.height : -a.x
      expect(dist * PPM).toBeGreaterThanOrEqual(DIM_FIRST_LANE_PX - 1e-6)
      expect(l.side === 1 || l.side === 3 ? a.x === b.x : a.y === b.y).toBe(true)
    }
    // เส้นด้านเดียวกันที่อยู่แนวเดียวกัน (พิกัดตั้งฉากเท่ากัน) ช่วงต้องไม่ซ้อน
    const moved = laid.filter((l) => l.side !== undefined)
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) {
        const p = moved[i], q = moved[j]
        if (p.side !== q.side) continue
        const vert = p.side === 1 || p.side === 3
        const lineP = vert ? p.dim.a.x : p.dim.a.y
        const lineQ = vert ? q.dim.a.x : q.dim.a.y
        if (Math.abs(lineP - lineQ) > 1e-6) continue
        const [p0, p1] = vert ? [p.dim.a.y, p.dim.b.y] : [p.dim.a.x, p.dim.b.x]
        const [q0, q1] = vert ? [q.dim.a.y, q.dim.b.y] : [q.dim.a.x, q.dim.b.x]
        const overlap = Math.min(Math.max(p0, p1), Math.max(q0, q1)) - Math.max(Math.min(p0, p1), Math.min(q0, q1))
        expect(overlap).toBeLessThanOrEqual(1e-6)
      }
    }
  })

  it('เส้นในกรอบแผ่นไม่ย้าย', () => {
    const d = generatePouch({ W: 140, D: 80, H: 215 }, getMaterial('pouch-foil'), { style: 'stand', zipper: true }).label
    const laid = layoutDims(d.dims, d.width, d.height, PPM)
    laid.forEach((l, i) => {
      if (l.side === undefined) expect(l.dim).toBe(d.dims[i])
    })
  })
})
