// ขอบตรา (badge edge) ของรูปทรง — pure, ไม่พึ่ง artwork.ts (artwork เรียกใช้ตอนวาด จึงห้าม import กลับ)
// ลอน (scallop) = โค้งครึ่งวงต่อกันเป็นหยัก, ฟันเลื่อย (zigzag) = ฟันสามเหลี่ยม, คลื่น (wave) = ลอนเรียบไม่มีมุมหัก
// ผู้ใช้ขอ 8 ธ.ค. 2026 — ตรา "ใหม่!" / "ลด 20%" / "Organic" บนหน้ากล่อง/ฉลาก
//
// หลัก: รับเส้นรอบรูปฐาน (หดเข้าแล้วเท่าความลึก d) → แบ่งเป็นช่วงระหว่าง "มุม" (หักเลี้ยว > CORNER_DEG) แต่ละช่วงได้ฟัน
// จำนวนเต็มตามความยาว (ฟันจึงจบที่มุมพอดี ไม่ขี่มุม) → ดันจุดออกตามแนวตั้งฉากด้านนอก d·profile(t) ภายในฟัน (t 0..1)
// profile ทุกชนิดเป็น 0 ที่ปลายฟัน → รอยต่อระหว่างฟัน/ที่มุมอยู่บนเส้นฐาน เส้นจึงต่อเนื่อง

export type ShapeEdgeKind = 'scallop' | 'zigzag' | 'wave'
export interface ShapeEdge {
  kind: ShapeEdgeKind
  /** จำนวนลอน/ฟันโดยประมาณรอบรูป (แต่ละช่วงระหว่างมุมปัดเป็นจำนวนเต็ม) */
  n: number
  /** ความลึก % — 100 = ครึ่งระยะฟัน (ลอนเป็นครึ่งวงกลมพอดี) */
  depth: number
}
export const SHAPE_EDGE_KINDS: ShapeEdgeKind[] = ['scallop', 'zigzag', 'wave']
export const EDGE_N_RANGE: [number, number] = [6, 80]
export const EDGE_DEPTH_RANGE: [number, number] = [10, 100]
export const DEFAULT_EDGE: Omit<ShapeEdge, 'kind'> = { n: 24, depth: 50 }

type P = { x: number; y: number }
const CORNER_DEG = 35
// จุดต่อฟัน — ลอนชันมากที่ปลาย (ครึ่งวงกลม) จึงละเอียดกว่า; ฟันเลื่อยต้องการแค่ปลาย+ยอด
const SAMPLES: Record<ShapeEdgeKind, number> = { scallop: 16, zigzag: 2, wave: 12 }

export function edgeProfile(kind: ShapeEdgeKind, t: number): number {
  if (kind === 'zigzag') return 1 - Math.abs(2 * t - 1)
  if (kind === 'wave') return (1 - Math.cos(2 * Math.PI * t)) / 2
  const u = 2 * t - 1
  return Math.sqrt(Math.max(0, 1 - u * u))
}

export function ringPerimeter(ring: P[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]
    s += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return s
}

/** ความลึกเป็นมม. จากเส้นรอบรูปเต็ม (ก่อนหด) — ไม่เกินครึ่งระยะฟัน และไม่เกิน ¼ ด้านสั้น (รูปเล็กไม่กลืนตัวเอง) */
export function edgeDepthMm(edge: ShapeEdge, perimeter: number, w: number, h: number): number {
  const pitch = perimeter / Math.max(1, edge.n)
  return Math.max(0, Math.min((pitch / 2) * (edge.depth / 100), Math.min(w, h) / 4))
}

/** เส้นรอบรูปหยักจากเส้นรอบรูปฐาน `ring` (ปิด, ไม่ซ้ำจุดแรกท้าย) — ดันออก d มม. */
export function edgeRing(ring: P[], edge: ShapeEdge, d: number): P[] {
  // ตัดจุดซ้ำติดกัน (ฐานจากโค้งอาจมีจุดทับกันที่รอยต่อ)
  const pts: P[] = []
  for (const p of ring) {
    const q = pts[pts.length - 1]
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 1e-9) pts.push(p)
  }
  if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-9) pts.pop()
  const N = pts.length
  if (N < 3 || !(d > 0)) return pts
  let area = 0
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[(i + 1) % N]
    area += a.x * b.y - b.x * a.y
  }
  const sgn = area >= 0 ? 1 : -1
  // ทิศ/แนวตั้งฉากด้านนอกของแต่ละขอบ i: pts[i] → pts[i+1]
  const seg = pts.map((a, i) => {
    const b = pts[(i + 1) % N]
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9
    const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len
    return { len, dx, dy, nx: dy * sgn, ny: -dx * sgn }
  })
  const corner = pts.map((_, i) => {
    const s0 = seg[(i + N - 1) % N], s1 = seg[i]
    const turn = Math.atan2(s0.dx * s1.dy - s0.dy * s1.dx, s0.dx * s1.dx + s0.dy * s1.dy)
    return Math.abs(turn) > (CORNER_DEG * Math.PI) / 180
  })
  const per = seg.reduce((a, s) => a + s.len, 0)
  const pitch = per / Math.max(1, edge.n)
  const starts = corner.some(Boolean) ? corner.flatMap((c, i) => (c ? [i] : [])) : [0]
  const S = SAMPLES[edge.kind]
  const out: P[] = []
  starts.forEach((st, r) => {
    const end = starts.length === 1 ? st + N : starts[(r + 1) % starts.length] + (starts[(r + 1) % starts.length] <= st ? N : 0)
    // จุด/แนวตั้งฉากตามช่วง: ปลายช่วง (มุม) ใช้แนวของขอบฝั่งตัวเอง, กลางช่วงเฉลี่ยสองขอบ (โค้งเรียบ)
    const vs: P[] = [], ns: P[] = [], cum: number[] = [0]
    for (let k = st; k <= end; k++) {
      const i = k % N
      vs.push(pts[i])
      const prev = seg[(i + N - 1) % N], next = seg[i]
      let nx: number, ny: number
      if (k === st && starts.length > 1) { nx = next.nx; ny = next.ny }
      else if (k === end && starts.length > 1) { nx = prev.nx; ny = prev.ny }
      else { nx = prev.nx + next.nx; ny = prev.ny + next.ny }
      const l = Math.hypot(nx, ny) || 1
      ns.push({ x: nx / l, y: ny / l })
      if (k > st) cum.push(cum[cum.length - 1] + seg[(k - 1) % N].len)
    }
    const L = cum[cum.length - 1]
    const teeth = Math.max(1, Math.round(L / pitch))
    let j = 0
    const at = (s: number) => {
      while (j < cum.length - 2 && cum[j + 1] < s) j++
      const f = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0
      const a = vs[j], b = vs[j + 1], na = ns[j], nb = ns[j + 1]
      const nx = na.x + (nb.x - na.x) * f, ny = na.y + (nb.y - na.y) * f
      const l = Math.hypot(nx, ny) || 1
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: nx / l, ny: ny / l }
    }
    for (let t = 0; t < teeth; t++) {
      for (let q = 0; q < S; q++) {
        const u = q / S
        const p = at(((t + u) / teeth) * L)
        const o = d * edgeProfile(edge.kind, u)
        out.push({ x: p.x + p.nx * o, y: p.y + p.ny * o })
      }
    }
  })
  return out
}
