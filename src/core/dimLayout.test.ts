import { describe, expect, it } from 'vitest'
import { DIM_FIRST_LANE_PX, FILE_DIM_PAD, dimLabelWidth, fileDimBox, layoutDims, layoutFileDims, type Box } from './dimLayout'
import { TEMPLATES } from './templates'
import { getMaterial } from './materials'
import { generatePouch, POUCH_STYLES } from './pouch'
import { dimTextSize } from './templates/shared'
import { localizeDieline } from './dimLabelI18n'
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
    const d = generatePouch({ W: 140, D: 80, H: 215 }, getMaterial('pouch-foil'), { style: 'stand', addons: { valve: true } }).label
    const laid = layoutDims(d.dims, d.width, d.height, PPM)
    laid.forEach((l, i) => {
      if (l.side === undefined) expect(l.dim).toBe(d.dims[i])
    })
  })
})

// ถุงทุกรูปแบบ × ตัวเลือกเสริม × ขนาด
function pouches(): [string, Dieline][] {
  const mat = getMaterial('pouch-foil')
  const sizes = [{ W: 140, D: 80, H: 215 }, { W: 80, D: 60, H: 210 }, { W: 100, D: 30, H: 150 }, { W: 200, D: 100, H: 300 }, { W: 60, D: 30, H: 90 }]
  const opts = [
    {},
    { zipper: true },
    { zipper: true, addons: { hangHole: true, valve: true, tinTie: true } },
    { addons: { tear: 'notch' as const } },
    { addons: { tear: 'zigzag' as const, hangHole: true } },
    { zipper: true, addons: { tear: 'zigzag' as const, valve: true } },
    { addons: { spoutAt: 'left' as const } },
  ]
  return POUCH_STYLES.flatMap((st) => sizes.flatMap((z) => opts.map((o, k): [string, Dieline] => [`${st.id} ${z.W}×${z.H} ตัวเลือก ${k}`, generatePouch(z, mat, { style: st.id, ...o }).label])))
}

describe('layoutFileDims — เส้นบอกขนาดในไฟล์ PDF/SVG (T24)', () => {
  const problems = (d: Dieline): string[] => {
    const fs = dimTextSize(d.width, d.height)
    const f = layoutFileDims(d.dims, d.width, d.height, fs)
    const boxes = f.dims.map((m, i): Box => fileDimBox(m, fs, dimLabelWidth(m.label, fs), f.shift[i]))
    const out: string[] = []
    for (const e of f.ext) {
      const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }
      const i = boxes.findIndex((b) => mid.x > b.x0 + 0.1 && mid.x < b.x1 - 0.1 && mid.y > b.y0 + 0.1 && mid.y < b.y1 - 0.1)
      if (i >= 0 && f.dims[i].a.x !== e.b.x && f.dims[i].a.y !== e.b.y) out.push(`เส้นต่อพาดป้าย: ${f.dims[i].label}`)
    }
    boxes.forEach((b, i) => {
      if (Math.min(b.x0, b.y0) < -f.pad || b.x1 > d.width + f.pad || b.y1 > d.height + f.pad) out.push(`ล้น: ${f.dims[i].label}`)
      for (let j = i + 1; j < boxes.length; j++) {
        const q = boxes[j]
        if (b.x0 < q.x1 - 0.1 && q.x0 < b.x1 - 0.1 && b.y0 < q.y1 - 0.1 && q.y0 < b.y1 - 0.1) out.push(`ทับ: ${f.dims[i].label} / ${f.dims[j].label}`)
      }
    })
    return out
  }

  it('ถุงทุกแบบทุกตัวเลือก: ป้าย/เส้นไม่ทับกันและไม่ล้นหน้ากระดาษ ทั้งไทยและอังกฤษ', () => {
    const bad = pouches().flatMap(([id, d]) => [...problems(d), ...problems(localizeDieline(d, 'en'))].map((p) => `${id} → ${p}`))
    expect(bad).toEqual([])
  })

  it.each(dielines())('%s: ป้ายไม่ล้นหน้ากระดาษ และค่าที่วัดไม่เปลี่ยน', (_id, d) => {
    expect(problems(d).filter((p) => p.startsWith('ล้น'))).toEqual([])
    const f = layoutFileDims(d.dims, d.width, d.height, dimTextSize(d.width, d.height))
    expect(f.pad).toBeGreaterThanOrEqual(FILE_DIM_PAD)
    f.dims.forEach((m, i) => {
      const o = d.dims[i]
      expect(m.label).toBe(o.label)
      expect(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y)).toBeCloseTo(Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y), 6)
    })
  })
})

describe('เส้นต่อไม่พาดทับป้าย (T6 รายงาน Chips)', () => {
  it('ทุกรูปแบบถุง × รอยฉีก × ขนาด', () => {
    for (const { id } of POUCH_STYLES) for (const tear of ['none', 'notch', 'zigzag'] as const) for (const W of [80, 150]) {
      const d = generatePouch({ W, D: 40, H: 160, handle: false }, getMaterial('pouch-foil'), { style: id, addons: { tear } }).label
      const fs = dimTextSize(d.width, d.height)
      const f = layoutFileDims(d.dims, d.width, d.height, fs)
      f.dims.forEach((m, i) => {
        const vert = Math.abs(m.a.x - m.b.x) < 1e-3
        const half = dimLabelWidth(m.label, fs) / 2
        const c = (vert ? m.a.y + m.b.y : m.a.x + m.b.x) / 2 + f.shift[i]
        const at = vert ? m.a.x : m.a.y
        for (const e of f.ext) {
          const evert = Math.abs(e.a.x - e.b.x) < 1e-3
          if (evert === vert) continue
          const t = evert ? e.a.x : e.a.y
          const [lo, hi] = [evert ? e.a.y : e.a.x, evert ? e.b.y : e.b.x].sort((p, q) => p - q)
          const crosses = t > c - half && t < c + half && hi > at - fs && lo < at - fs / 3
          expect(crosses, `${id} ${tear} W${W} ${m.label}`).toBe(false)
        }
      })
    }
  })
})
