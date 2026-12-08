// รูปทรงเป็นหน้าต่าง/รูเจาะ (ShapeEl/PathEl.cutout) — pure
// ผู้ใช้วาดรูปทรง (วงกลม/หัวใจ/ขอบตรา/ผลรวมรูปร่าง ฯลฯ) แล้วสั่ง "เจาะทะลุ" → เส้นรอบรูปกลายเป็นเส้นตัดจริงในแผ่นคลี่:
// Panel.holes (3D เห็นเป็นรู) + segment 'cut' (blueprint/ไฟล์ผลิต PDF/DXF/SVG) — post-process แบบเดียวกับรูระบายอากาศ (vents.ts)
// ชิ้นนี้ไม่พิมพ์หมึก (isInked ใน artwork.ts) ผู้ใช้ขอ 8 ธ.ค. 2026
//
// เจาะได้เฉพาะเมื่อผลิตได้จริง: ทั้งรูอยู่ในแผงเดียว (ไม่คร่อมรอยพับ/ขอบ), ห่างเส้นรอบแผง (ขอบตัด+รอยพับ) และรูอื่น ≥ CUTOUT_MARGIN,
// ขนาดอย่างน้อย CUTOUT_MIN — ไม่ผ่าน = ไม่เจาะ (คืนสถานะให้ UI เตือน) แทนการสร้างไฟล์ที่ผลิตไม่ได้
import type { Dieline, Panel, Segment, Vec2 } from './types'
import { isCutout, type Deco, type PathEl, type ShapeEl } from './artwork'
import { decoRings } from './shapeBoolean'

export const CUTOUT_MARGIN = 3 // มม. — ห่างรอยพับ/ขอบตัด/รูอื่น (เท่าระยะปลอดภัยของงานพิมพ์)
export const CUTOUT_MIN = 3 // มม. — ด้านสั้นของกรอบรู

export type CutoutStatus = 'ok' | 'cross' | 'edge' | 'overlap' | 'small'
export interface CutoutResult {
  id: string
  status: CutoutStatus
  panelId?: string
}

const pointInPoly = (p: Vec2, poly: Vec2[]) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y)) c = !c
  }
  return c
}
const segDist = (p: Vec2, a: Vec2, b: Vec2) => {
  const dx = b.x - a.x, dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
}
const ringToRingDist = (r: Vec2[], s: Vec2[]) => {
  let m = Infinity
  const edges = (poly: Vec2[], f: (a: Vec2, b: Vec2) => void) => poly.forEach((a, i) => f(a, poly[(i + 1) % poly.length]))
  for (const p of r) edges(s, (a, b) => { m = Math.min(m, segDist(p, a, b)) })
  for (const p of s) edges(r, (a, b) => { m = Math.min(m, segDist(p, a, b)) })
  return m
}

/** เส้นรอบรูปพิกัดแผ่นของชิ้นเจาะ — เฉพาะวงนอกสุด (เกาะในรูของผลรวมรูปร่างจะหลุดร่วงจึงไม่ตัด) */
export function cutoutRings(d: ShapeEl | PathEl): Vec2[][] {
  const rings = decoRings(d).map((r) => r.map(([x, y]) => ({ x, y })))
  return rings.filter((r, i) => !rings.some((o, j) => j !== i && pointInPoly(r[0], o)))
}

const ringPath = (r: Vec2[]) => r.map((p, i) => `${i ? 'L' : 'M'}${Math.round(p.x * 1000) / 1000} ${Math.round(p.y * 1000) / 1000}`).join(' ') + ' Z'

/** เจาะรูจากชิ้นที่ตั้ง cutout ลงแผ่นคลี่ — คืนแผ่นใหม่ (หรือแผ่นเดิมถ้าไม่มีรูที่ผ่าน) + สถานะต่อชิ้น */
export function applyCutouts(d: Dieline, decos: Deco[]): { dieline: Dieline; results: CutoutResult[] } {
  const results: CutoutResult[] = []
  const added = new Map<string, Vec2[][]>()
  const segs: Segment[] = []
  for (const deco of decos) {
    if (deco.hidden || !isCutout(deco)) continue
    const rings = cutoutRings(deco as ShapeEl | PathEl)
    if (!rings.length) continue
    let status: CutoutStatus = 'ok'
    let host: Panel | undefined
    for (const r of rings) {
      const xs = r.map((p) => p.x), ys = r.map((p) => p.y)
      if (Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < CUTOUT_MIN) { status = 'small'; break }
      const panel = d.panels.find((p) => r.every((q) => pointInPoly(q, p.outline)))
      if (!panel || (host && host !== panel)) { status = 'cross'; break }
      host = panel
      if (ringToRingDist(r, panel.outline) < CUTOUT_MARGIN) { status = 'edge'; break }
      const others = [...(panel.holes ?? []), ...(added.get(panel.id) ?? [])]
      if (others.some((h) => ringToRingDist(r, h) < CUTOUT_MARGIN || pointInPoly(r[0], h) || pointInPoly(h[0], r))) { status = 'overlap'; break }
    }
    results.push({ id: deco.id, status, ...(host ? { panelId: host.id } : {}) })
    if (status !== 'ok' || !host) continue
    added.set(host.id, [...(added.get(host.id) ?? []), ...rings])
    for (const r of rings) segs.push({ kind: 'cut', d: ringPath(r) })
  }
  if (!added.size) return { dieline: d, results }
  return {
    dieline: {
      ...d,
      panels: d.panels.map((p) => (added.has(p.id) ? { ...p, holes: [...(p.holes ?? []), ...added.get(p.id)!] } : p)),
      segments: [...d.segments, ...segs],
    },
    results,
  }
}
