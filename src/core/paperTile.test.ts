import { describe, expect, it } from 'vitest'
import { TILE_MM, TILE_PX, flutePitch, isTiled, paperTile, tileHeights, toneRGBA } from './paperTile'
import { getMaterial } from './materials'

const N = TILE_PX
const SURFACES = ['kraft', 'flute-e', 'flute-b'] as const

// ผลต่างเฉลี่ยระหว่างคอลัมน์/แถวสองเส้น
const lineDiff = (a: Float32Array, i: number, j: number, axis: 'x' | 'y') => {
  let s = 0
  for (let k = 0; k < N; k++) s += axis === 'x' ? Math.abs(a[k * N + i] - a[k * N + j]) : Math.abs(a[i * N + k] - a[j * N + k])
  return s / N
}
// ค่าเฉลี่ยต่อคอลัมน์ (เฉลี่ยเนื้อเยื่อทิ้ง เหลือแนวลอน) → ขนาดของความถี่ c รอบต่อแผ่น
const wave = (a: Float32Array, c: number, axis: 'x' | 'y') => {
  let re = 0
  let im = 0
  for (let y = 0; y < N; y += 4)
    for (let x = 0; x < N; x += 4) {
      const p = (2 * Math.PI * c * (axis === 'x' ? x : y)) / N
      re += a[y * N + x] * Math.cos(p)
      im += a[y * N + x] * Math.sin(p)
    }
  return (Math.hypot(re, im) * 2) / (N / 4) ** 2
}

describe('paperTile: ผิวประจำวัสดุแบบแผ่นลายปูซ้ำ', () => {
  it.each(SURFACES)('%s: ขอบต่อกันไร้รอยทั้งสองแกน (ต่างกันไม่เกินพิกเซลข้างเคียงในแผ่น)', (s) => {
    const t = paperTile(s)
    for (const a of [t.height, t.tone])
      for (const axis of ['x', 'y'] as const) {
        const inside = Math.max(...[100, 300, 500, 700].map((i) => lineDiff(a, i, i + 1, axis)))
        expect(lineDiff(a, N - 1, 0, axis)).toBeLessThan(inside * 1.5)
      }
  })

  it.each(SURFACES)('%s: สีเฉลี่ยยังเป็นสีวัสดุ และจางพอไม่กลบลาย (จุดเยื่อเข้มเป็นส่วนน้อย)', (s) => {
    const { tone } = paperTile(s)
    let sum = 0
    let strong = 0
    for (const v of tone) {
      sum += v
      if (Math.abs(v) > 0.25) strong++
    }
    expect(Math.abs(sum / tone.length)).toBeLessThan(0.02)
    expect(strong / tone.length).toBeGreaterThan(0)
    expect(strong / tone.length).toBeLessThan(0.02)
  })

  it('ลูกฟูก: แนวลอนตามระยะจริง (E ≈ 3.2 มม., B ≈ 6 มม.) ลอนตั้งตามแกน y, B นูนกว่า E, คราฟท์ไม่มีลอน', () => {
    expect(flutePitch('flute-e')).toBeCloseTo(3.24, 1)
    expect(flutePitch('flute-b')).toBeCloseTo(6, 5)
    expect(flutePitch('kraft')).toBeNull()
    const cE = TILE_MM / flutePitch('flute-e')!
    const cB = TILE_MM / flutePitch('flute-b')!
    const e = wave(paperTile('flute-e').height, cE, 'x')
    const b = wave(paperTile('flute-b').height, cB, 'x')
    expect(e).toBeGreaterThan(1.5)
    expect(b).toBeGreaterThan(e * 1.5)
    expect(wave(paperTile('flute-b').height, cB, 'y')).toBeLessThan(b / 10)
    expect(wave(paperTile('kraft').height, cB, 'x')).toBeLessThan(b / 10)
  })

  it('across = หมุนแนวลอนเป็นแนวนอน (ผังที่ template หมุนไว้)', () => {
    const a = paperTile('flute-b', true)
    const s = paperTile('flute-b')
    expect(a.height[30 * N + 7]).toBe(s.height[7 * N + 30])
    expect(wave(a.height, 20, 'y')).toBeGreaterThan(wave(a.height, 20, 'x') * 10)
  })

  it('tileHeights ปูตามมม. จริงที่ทุกความละเอียด — จุดเดียวกันห่างหนึ่งแผ่นลายได้ค่าเดิม', () => {
    const s = 2
    const w = (TILE_MM + 20) * s
    const h = tileHeights('flute-b', w, 8, s)
    for (let x = 0; x < 20 * s; x++) expect(h[3 * w + x]).toBe(h[3 * w + x + TILE_MM * s])
  })

  it('toneRGBA: เรียบ = โปร่งใส, เข้ม = น้ำตาล, สว่าง = ครีม', () => {
    const c = toneRGBA(Float32Array.from([0, -0.5, 0.5]))
    expect(c[3]).toBe(0)
    expect(c[4]).toBeLessThan(80)
    expect(c[8]).toBe(255)
    expect(c[7]).toBe(c[11])
  })

  it('วัสดุคราฟท์/ลูกฟูกผูกผิวตรงชนิด', () => {
    expect(getMaterial('kraft-350').surface).toBe('kraft')
    expect(getMaterial('corrugated-e').surface).toBe('flute-e')
    expect(getMaterial('corrugated-b').surface).toBe('flute-b')
    expect(isTiled(getMaterial('carton-300').surface)).toBe(false)
  })
})
