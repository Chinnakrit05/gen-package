import type { PaperSurface } from './types'

// ผิวประจำวัสดุแบบ "แผ่นลายปูซ้ำ" (pure): คราฟท์ = เส้นใย+จุดเยื่อ, ลูกฟูก = แนวลอนนูนผ่านกระดาษผิว + เยื่อคราฟท์
// คำนวณแผ่นจัตุรัส TILE_MM ครั้งเดียวต่อชนิด (ขอบต่อกันไร้รอยทั้งสองแกน) แล้วปูตามมม. จริงบนแผ่นคลี่ — กล่องใหญ่ไม่ช้าลง
// และลายไม่ขยายตามกล่อง; เป็นภาพ 3D เท่านั้น ไม่ลงไฟล์พิมพ์
export type TiledSurface = 'kraft' | 'flute-e' | 'flute-b'

export const TILE_MM = 120
export const TILE_PX = 1024

export const isTiled = (s: PaperSurface | undefined): s is TiledSurface => s === 'kraft' || s === 'flute-e' || s === 'flute-b'

// ลอนลูกฟูก: จำนวนลอนต่อแผ่นลาย (ลงตัวเสมอ ขอบจึงต่อกัน) — ระยะลอนจริง E ≈ 3.2 มม., B ≈ 6 มม.
// amp = ความสูงแนวลอนที่ดันกระดาษผิว (ระดับเทา 127 = 0.5 มม. ชุดเดียวกับ GRAIN_AMP), tone = ความเข้มเงาแถบลอน
const FLUTES = {
  'flute-e': { count: 37, amp: 3.2, tone: 0.045 },
  'flute-b': { count: 20, amp: 7, tone: 0.06 },
} as const

export const fluteOf = (s: PaperSurface | undefined) => (s === 'flute-e' || s === 'flute-b' ? FLUTES[s] : null)
export const flutePitch = (s: PaperSurface | undefined): number | null => {
  const f = fluteOf(s)
  return f ? TILE_MM / f.count : null
}

export interface PaperTile {
  n: number // พิกเซลต่อด้าน
  height: Float32Array // ความสูงผิว (ระดับเทา ±) → normal map
  tone: Float32Array // ความเข้มสี −1 (เข้มสุด) .. +1 (สว่างสุด) ทับบนสีวัสดุ
}

// ตัวสุ่มคงที่ (mulberry32) — ลายเดิมทุกครั้งที่เปิดงาน
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// บวก value noise แบบวนขอบ (−0.5..0.5 × gain) ลง out — nx×ny เซลล์ต่อแผ่น
function addNoise(out: Float32Array, n: number, nx: number, ny: number, gain: number, seed: number) {
  const r = rng(seed)
  const grid = Float32Array.from({ length: nx * ny }, () => (r() - 0.5) * gain)
  const col = new Int32Array(n)
  const next = new Int32Array(n)
  const wx = new Float32Array(n)
  for (let x = 0; x < n; x++) {
    const f = (x / n) * nx
    col[x] = Math.floor(f)
    next[x] = (col[x] + 1) % nx
    const t = f - col[x]
    wx[x] = t * t * (3 - 2 * t)
  }
  for (let y = 0; y < n; y++) {
    const f = (y / n) * ny
    const iy = Math.floor(f)
    const t = f - iy
    const wy = t * t * (3 - 2 * t)
    const a = iy * nx
    const b = ((iy + 1) % ny) * nx
    for (let x = 0; x < n; x++) {
      const top = grid[a + col[x]] + (grid[a + next[x]] - grid[a + col[x]]) * wx[x]
      const bot = grid[b + col[x]] + (grid[b + next[x]] - grid[b + col[x]]) * wx[x]
      out[y * n + x] += top + (bot - top) * wy
    }
  }
}

// เส้นใย/จุดเยื่อ: เส้นโค้งสั้น ๆ ปลายเรียว วนข้ามขอบแผ่น — บวก add ลงแต่ละชั้น
function strand(layers: { out: Float32Array; add: number }[], n: number, x: number, y: number, len: number, width: number, angle: number, bend: number) {
  const steps = Math.max(1, Math.ceil(len * 1.5))
  const rad = Math.max(0.6, width / 2)
  const R = Math.ceil(rad + 1)
  const hit = new Map<number, number>()
  let px = x
  let py = y
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = angle + bend * (t - 0.5)
    const taper = len > width * 2 ? Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) : 1
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const gx = Math.floor(px) + dx
        const gy = Math.floor(py) + dy
        const cover = Math.min(1, Math.max(0, rad + 0.5 - Math.hypot(gx + 0.5 - px, gy + 0.5 - py))) * taper
        if (cover <= 0) continue
        const k = (((gy % n) + n) % n) * n + (((gx % n) + n) % n)
        if (cover > (hit.get(k) ?? 0)) hit.set(k, cover)
      }
    px += (Math.cos(a) * len) / steps
    py += (Math.sin(a) * len) / steps
  }
  for (const [k, c] of hit) for (const l of layers) l.out[k] += l.add * c
}

function build(surface: TiledSurface): PaperTile {
  const n = TILE_PX
  const mm = n / TILE_MM
  const height = new Float32Array(n * n)
  const tone = new Float32Array(n * n)
  const flute = fluteOf(surface)
  const r = rng(flute ? 41 : 17)

  // เนื้อเยื่อ: ด่างจาง ๆ ก้อนใหญ่ + เม็ดละเอียดตามทิศเยื่อ (แนวนอนของแผ่น) — ลูกฟูกใช้กระดาษผิวหยาบกว่าคราฟท์แผ่น
  addNoise(tone, n, 16, 20, 0.05, 1)
  addNoise(tone, n, 90, 200, flute ? 0.09 : 0.06, 2)
  addNoise(tone, n, 340, 500, flute ? 0.13 : 0.08, 3)
  addNoise(height, n, 70, 240, 5, 4)
  addNoise(height, n, 300, 480, flute ? 7 : 5, 5)

  // เส้นใยสว่าง/เข้มสั้น ๆ จำนวนมาก (จาง) → เส้นใยเข้มยาวที่มองเห็นเป็นเส้น → จุดเยื่อเข้ม
  const dir = () => (r() - 0.5) * (r() < 0.25 ? Math.PI : 0.9)
  for (let i = 0; i < 2600; i++) {
    const up = r() < 0.5
    strand([{ out: tone, add: (up ? 1 : -1) * (0.04 + r() * 0.06) }, { out: height, add: 1.5 + r() * 2 }], n, r() * n, r() * n, (0.6 + r() * 1.8) * mm, 0.12 * mm, dir(), (r() - 0.5) * 1.2)
  }
  for (let i = 0; i < (flute ? 200 : 330); i++)
    strand([{ out: tone, add: -(0.12 + r() * 0.2) }], n, r() * n, r() * n, (0.8 + r() * r() * 3) * mm, 0.1 * mm, dir(), (r() - 0.5) * 2)
  for (let i = 0; i < (flute ? 420 : 130); i++)
    strand([{ out: tone, add: -(0.2 + r() * 0.4) }], n, r() * n, r() * n, r() * 0.35 * mm, (0.12 + r() * r() * 0.38) * mm, r() * Math.PI, 0)

  if (flute) {
    // แนวลอนตั้งตามแกน y ของแผ่น: สันกลม แต่ละแนวคดเล็กน้อยและชัดไม่เท่ากัน (กาวยึดไม่สม่ำเสมอ)
    const shift = new Float32Array(n * n)
    const gain = new Float32Array(n * n)
    addNoise(shift, n, 6, 5, 0.16, 7)
    addNoise(gain, n, flute.count, 4, 0.7, 8)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        const p = 2 * Math.PI * ((x / n) * flute.count + shift[i])
        const g = 1 + gain[i]
        height[i] += flute.amp * g * Math.cos(p)
        // เงาข้างสันเดียว: ค่อย ๆ เข้มแล้วตัดกลับสว่าง (ลักษณะแถบลอนในภาพอ้างอิง)
        tone[i] += flute.tone * g * (Math.sin(p) + 0.45 * Math.sin(2 * p))
      }
  }
  return { n, height, tone }
}

const cache = new Map<string, PaperTile>()

// across = true: ลอน/เยื่อหมุน 90° (แผ่นคลี่ที่ template หมุนผังไว้ เช่น FEFCO 0427 — ใน 3D ลอนจึงตั้งเหมือนกล่องอื่น)
export function paperTile(surface: TiledSurface, across = false): PaperTile {
  const key = `${surface}|${across}`
  let t = cache.get(key)
  if (!t) {
    if (across) {
      const s = paperTile(surface)
      const turn = (a: Float32Array) => {
        const o = new Float32Array(a.length)
        for (let y = 0; y < s.n; y++) for (let x = 0; x < s.n; x++) o[x * s.n + y] = a[y * s.n + x]
        return o
      }
      t = { n: s.n, height: turn(s.height), tone: turn(s.tone) }
    } else t = build(surface)
    cache.set(key, t)
  }
  return t
}

// ความเข้ม → RGBA ทับบนสีวัสดุ/หมึก: ส่วนเข้ม = น้ำตาลไหม้โปร่ง, ส่วนสว่าง = ครีมโปร่ง
export function toneRGBA(tone: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(tone.length * 4)
  for (let i = 0; i < tone.length; i++) {
    const v = tone[i]
    const dark = v < 0
    out[i * 4] = dark ? 58 : 255
    out[i * 4 + 1] = dark ? 32 : 240
    out[i * 4 + 2] = dark ? 12 : 212
    out[i * 4 + 3] = Math.min(0.85, Math.abs(v)) * 255
  }
  return out
}

// ความสูงผิวของทั้งแผ่น w×h ที่ s px/มม. จากแผ่นลาย (ใช้เมื่อต้องรวมกับปั๊มนูน/จมในแผนที่เดียว)
export function tileHeights(surface: TiledSurface, w: number, h: number, s: number, across = false): Float32Array {
  const t = paperTile(surface, across)
  const k = t.n / TILE_MM / s
  const out = new Float32Array(w * h)
  const cx = Int32Array.from({ length: w }, (_, x) => Math.floor((x + 0.5) * k) % t.n)
  for (let y = 0; y < h; y++) {
    const row = (Math.floor((y + 0.5) * k) % t.n) * t.n
    for (let x = 0; x < w; x++) out[y * w + x] = t.height[row + cx[x]]
  }
  return out
}
