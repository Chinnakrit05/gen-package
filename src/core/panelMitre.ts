import * as THREE from 'three'
import type { Panel, Vec2 } from './types'

// แผ่นหนาตัดเฉียง (mitre) ที่รอยพับ — แก้ "เส้นขอบทับกัน" ใน 3D (ผู้ใช้แจ้ง 18 ธ.ค. 2026)
//
// เดิมทุกแผงเป็น ExtrudeGeometry หนา d ตรง ๆ: พับ 90° แล้วแผงแม่กับแผงลูกซ้อนกันเป็นสี่เหลี่ยม d×d ที่มุม —
// ปลายแผงแม่ (ฝาปิดข้าง) อยู่ระนาบเดียวกับผิวนอกแผงลูก (z-fighting เป็นแถบกระพริบ) และเส้นขอบชั้นในของแผงแม่
// ถูกวาดบนผิวนอกแผงลูก เป็นเส้นคู่ห่างจากมุมเท่าความหนา (ฝั่งแผงลูกตัดทิ้งไว้แล้วด้วย dropHingeEdges)
//
// แก้แบบกรอบรูป: ผิวด้านที่อยู่ฝั่งเว้าของรอยพับร่นเข้าจากแนวพับ d·tan(φ/2) ทั้งแผงแม่และแผงลูก
// → พับครบมุม φ แล้วเนื้อสองแผงชนกันพอดีที่ระนาบแบ่งครึ่งมุม ไม่ซ้อน ไม่มีผิวร่วมระนาบ ผิวนอกยังชนกันเป็นมุมคม;
// ระหว่างพับ (มุมยังไม่ถึง) ฝั่งเว้าเป็นร่องรูปตัววีเล็ก ๆ เหมือนรอยพับกระดาษจริง; พับออกด้านนอก (ฝั่งเว้าคือ −z)
// ผิว z=d อยู่ฝั่งนูน → ยื่นออกแทน (inset ติดลบ) อุดรอยบากที่มุมนอก
// ข้ามรอยพับ ≥ 150° (ทบ 180° มีสันม้วน rollBeads), แผงที่พับซ้ำ (refold) และการประกอบชิ้น (assemble/slide)
//
// แผงลูกที่มี zOffset (ลิ้น/ปีกที่ซ้อนชั้นใน) ถูกดันตามแนวตั้งฉากของตัวเอง ปลายฝั่งบานพับจึงจมอยู่ในเนื้อผนังแม่
// และฝาปลายอยู่ระนาบเดียวกับผิวนอกผนัง (เห็นเป็นกรอบเส้นบาง ๆ บนหน้ากล่อง) → ร่น "ผิวนอก" (z=0) ของลูกเข้า d แทน
// ปลายแผงจึงเฉียงจากผิวในผนังลงมาหาแนวพับ อยู่ในเนื้อผนังทั้งหมด; แผ่นคลี่แบนเห็นเป็นร่องวีที่รอยพับ — และไม่ร่นแผงแม่

const MITRE_MAX_DEG = 150

// พิกัด geometry ของแผง = (x, −y) ของแผ่นคลี่ (เหมือน Viewer3D)
const g = (v: Vec2): [number, number] => [v.x, -v.y]

/** ระยะร่นต่อขอบ (index ขอบ i = จุด i → i+1): inner = ผิว z=depth (ติดลบ = ยื่นออก), outer = ผิว z=0 */
export interface SlabInsets {
  inner: Map<number, number>
  outer: Map<number, number>
}

/** ระยะร่นต่อขอบของแต่ละแผง — แผงที่ไม่มีขอบร่นไม่อยู่ใน Map */
export function hingeInsets(panels: Panel[], depth: number, tol = 1e-3): Map<string, SlabInsets> {
  const out = new Map<string, SlabInsets>()
  const byId = new Map(panels.map((p) => [p.id, p]))
  const set = (id: string, i: number, v: number, face: keyof SlabInsets = 'inner') => {
    let m = out.get(id)
    if (!m) out.set(id, (m = { inner: new Map(), outer: new Map() }))
    const cur = m[face].get(i)
    if (cur === undefined || Math.abs(v) > Math.abs(cur)) m[face].set(i, v)
  }
  for (const p of panels) {
    if (!p.hingeA || !p.hingeB || p.foldAngle === undefined || !p.parentId) continue
    if (p.refold || p.assemble || p.slide) continue
    const deg = Math.abs(p.foldAngle)
    if (deg < 1 || deg >= MITRE_MAX_DEG) continue
    const parent = byId.get(p.parentId)
    if (!parent) continue
    const [ax, ay] = g(p.hingeA)
    const [bx, by] = g(p.hingeB)
    const len = Math.hypot(bx - ax, by - ay)
    if (len < 1e-6) continue
    const ux = (bx - ax) / len
    const uy = (by - ay) / len
    const dist = (x: number, y: number) => Math.abs((x - ax) * uy - (y - ay) * ux)
    const along = (x: number, y: number) => (x - ax) * ux + (y - ay) * uy
    // ฝั่งที่แผงลูกพับไป: หมุนรอบแกน A→B ด้วยมุม foldAngle (มือขวา) — จุดของลูกที่อยู่ข้างแกนขึ้นไปทาง +z เมื่อ (u × v)·z · sinθ > 0
    const cx = p.outline.reduce((s, v) => s + v.x, 0) / p.outline.length
    const cy = -p.outline.reduce((s, v) => s + v.y, 0) / p.outline.length
    const side = ux * (cy - ay) - uy * (cx - ax)
    const inward = side * Math.sin((p.foldAngle * Math.PI) / 180) > 0
    const sunk = (p.zOffset ?? 0) > 1e-6
    if (sunk && !inward) continue
    const inset = sunk ? depth : depth * Math.tan((deg * Math.PI) / 360) * (inward ? 1 : -1)
    const mark = (panel: Panel, needCover: boolean, face: keyof SlabInsets = 'inner') => {
      const pts = panel.outline
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = g(pts[i])
        const [x1, y1] = g(pts[(i + 1) % pts.length])
        if (dist(x0, y0) > tol || dist(x1, y1) > tol) continue
        const el = Math.hypot(x1 - x0, y1 - y0)
        if (el < 1e-6) continue
        if (needCover) {
          // ขอบแม่ยาวกว่าบานพับมาก (ลูกติดแค่ช่วงสั้น ๆ) ไม่ร่นทั้งขอบ
          const lo = Math.max(Math.min(along(x0, y0), along(x1, y1)), 0)
          const hi = Math.min(Math.max(along(x0, y0), along(x1, y1)), len)
          if (hi - lo < 0.5 * el) continue
        }
        set(panel.id, i, inset, face)
      }
    }
    if (sunk) {
      mark(p, false, 'outer')
      continue
    }
    mark(p, false)
    mark(parent, true)
  }
  return out
}

const area = (pts: [number, number][]) => {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}

/** เส้นรอบรูปผิว z = depth: ขอบที่มี inset เลื่อนเข้าด้านใน (ค่าติดลบ = ยื่นออก) จุดยอด = จุดตัดของเส้นที่เลื่อนแล้ว */
export function insetRing(pts: [number, number][], insets: Map<number, number>): [number, number][] | null {
  const n = pts.length
  const ccw = area(pts) > 0
  const edge = (i: number) => {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % n]
    const l = Math.hypot(x1 - x0, y1 - y0) || 1
    const dx = (x1 - x0) / l
    const dy = (y1 - y0) / l
    // ด้านในของรูป: CCW = ซ้ายของทิศขอบ
    const nx = ccw ? -dy : dy
    const ny = ccw ? dx : -dx
    return { dx, dy, nx, ny, o: insets.get(i) ?? 0 }
  }
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const e1 = edge((i - 1 + n) % n)
    const e2 = edge(i)
    const [px, py] = pts[i]
    if (!e1.o && !e2.o) {
      out.push([px, py])
      continue
    }
    const cr = e1.dx * e2.dy - e1.dy * e2.dx
    if (Math.abs(cr) < 1e-6) {
      const e = e1.o ? e1 : e2
      out.push([px + e.nx * e.o, py + e.ny * e.o])
      continue
    }
    // p + n1·o1 + t·d1 = p + n2·o2 + s·d2
    const rx = e2.nx * e2.o - e1.nx * e1.o
    const ry = e2.ny * e2.o - e1.ny * e1.o
    const t = (rx * e2.dy - ry * e2.dx) / cr
    let qx = e1.nx * e1.o + t * e1.dx
    let qy = e1.ny * e1.o + t * e1.dy
    const lim = 4 * Math.max(Math.abs(e1.o), Math.abs(e2.o))
    const ql = Math.hypot(qx, qy)
    if (ql > lim) {
      qx *= lim / ql
      qy *= lim / ql
    }
    out.push([px + qx, py + qy])
  }
  const a0 = area(pts)
  const a1 = area(out)
  if (Math.sign(a0) !== Math.sign(a1) || Math.abs(a1) < 0.2 * Math.abs(a0)) return null
  return out
}

/**
 * แผ่นหนา depth จากเส้นรอบรูป (พิกัด geometry) — ผิว z=0 / z=depth ร่นตาม insets.outer / insets.inner (non-indexed เหมือน
 * ExtrudeGeometry: assignOuterFaceGroups/EdgesGeometry ใช้ต่อได้เลย) — ร่นแล้วรูปเพี้ยน = null (ใช้ ExtrudeGeometry แทน)
 */
export function mitredSlabGeometry(outline: Vec2[], holes: Vec2[][], depth: number, insets: SlabInsets): THREE.BufferGeometry | null {
  const base = outline.map(g)
  const outer = insets.outer.size ? insetRing(base, insets.outer) : base
  const inner = insets.inner.size ? insetRing(base, insets.inner) : base
  if (!outer || !inner) return null
  const holeRings = holes.map((h) => h.map(g))
  const pos: number[] = []
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => pos.push(...a, ...b, ...c)
  const face = (ring: [number, number][], z: number, up: boolean) => {
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y))
    const hs = holeRings.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)))
    const faces = THREE.ShapeUtils.triangulateShape(contour, hs) // ตัดจุดปลายซ้ำออกจาก array เดิม → รวมจุดหลังเรียก
    const all = [...contour, ...hs.flat()]
    for (const [i, j, k] of faces) {
      const a = all[i], b = all[j], c = all[k]
      const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0
      const [p, q] = ccw === up ? [b, c] : [c, b]
      tri([a.x, a.y, z], [p.x, p.y, z], [q.x, q.y, z])
    }
  }
  face(outer, 0, false) // ผิวนอก หันไป −z
  face(inner, depth, true) // ผิวใน หันไป +z
  // ผนังรอบแผ่น: normal ชี้ออกจากเนื้อวัสดุ (ขอบนอกออกนอกรูป, ขอบรูเข้าไปในรู)
  const sides = (r0: [number, number][], r1: [number, number][], isHole: boolean) => {
    const flip = (area(r0) > 0) === isHole
    for (let i = 0; i < r0.length; i++) {
      const j = (i + 1) % r0.length
      const a: [number, number, number] = [r0[i][0], r0[i][1], 0]
      const b: [number, number, number] = [r0[j][0], r0[j][1], 0]
      const c: [number, number, number] = [r1[j][0], r1[j][1], depth]
      const d: [number, number, number] = [r1[i][0], r1[i][1], depth]
      if (flip) {
        tri(a, c, b)
        tri(a, d, c)
      } else {
        tri(a, b, c)
        tri(a, c, d)
      }
    }
  }
  sides(outer, inner, false)
  for (const h of holeRings) sides(h, h, true)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}
