import * as THREE from 'three'
import { computeMatrices } from './fold'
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

/** จุดหนึ่งบนเส้นตัดของระนาบ n1·x = c1 กับ n2·x = c2 (n ยาว 1) */
function planesPoint(n1: THREE.Vector3, c1: number, n2: THREE.Vector3, c2: number): THREE.Vector3 {
  const k = n1.dot(n2)
  const den = 1 - k * k
  return n1.clone().multiplyScalar((c1 - c2 * k) / den).addScaledVector(n2, (c2 - c1 * k) / den)
}

/**
 * รอยต่อ "วางบนขอบ" ในสภาพพับเสร็จ: ฝา/ลิ้นนอกสุด (A) วางทับปลายผนัง (B) ที่เตี้ยลงเท่าความหนา ขอบ A เสมอผิวนอก B
 * (ฝาเสียบ/0202/mailer/0427 — 18 ธ.ค. 2026) เดิมเป็นรอยต่อชนตรง: มองจากนอกเห็นขอบบนฝา + ขอบล่างฝา/ปลายผนังเป็นเส้นคู่ห่างกัน d
 * (ผู้ใช้แจ้ง 19 ธ.ค. 2026) → ตัดเฉียงแบบรอยพับ: ผิวนอก B ยื่นขึ้น d ถึงระนาบผิวนอก A, ผิวใน A ร่นเข้า d
 * → ชนกันที่ระนาบ 45° มุมนอกเหลือเส้นเดียว (เรขาคณิตคงที่ทุกจังหวะพับ ระหว่างพับเป็นแค่ขอบเฉียงเล็ก ๆ);
 * ปลาย B ที่ทะลุความหนา A ถึงผิวนอก (ขอบแผงสุดท้ายของท่อชนผนังที่มีปีกกาว) ซ้อนเนื้อเป็นสี่เหลี่ยม d×d และปลาย B ร่วมระนาบผิวนอก A
 * เป็นแถบกระพริบ → ร่นผิวใน B แทน (เหมือนรอยพับ 90°)
 */
export function restInsets(panels: Panel[], depth: number, tol = 0.02): Map<string, SlabInsets> {
  const out = new Map<string, SlabInsets>()
  const set = (id: string, i: number, v: number, face: keyof SlabInsets) => {
    let m = out.get(id)
    if (!m) out.set(id, (m = { inner: new Map(), outer: new Map() }))
    m[face].set(i, v)
  }
  const mats = computeMatrices(panels, 1)
  const related = (a: Panel, b: Panel) => a.parentId === b.id || b.parentId === a.id
  // ขอบแต่ละเส้นในโลก: จุดปลายบนผิวนอก, ทิศขอบ, ทิศออกจากเนื้อแผงในระนาบแผง; แผง: ทิศผิวใน (+z ท้องถิ่น)
  type WEdge = { i: number; a: THREE.Vector3; b: THREE.Vector3; dir: THREE.Vector3; outN: THREE.Vector3; len: number }
  const info = new Map<string, { inN: THREE.Vector3; o: THREE.Vector3; edges: WEdge[] }>()
  for (const p of panels) {
    const m = mats.get(p.id)
    if (!m || p.outline.length < 3) continue
    const ring = p.outline.map(g)
    const ccw = area(ring) > 0
    const o = new THREE.Vector3(0, 0, 0).applyMatrix4(m)
    const inN = new THREE.Vector3(0, 0, 1).transformDirection(m)
    const edges: WEdge[] = []
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i]
      const [x1, y1] = ring[(i + 1) % ring.length]
      const len = Math.hypot(x1 - x0, y1 - y0)
      if (len < 1) continue
      const dx = (x1 - x0) / len
      const dy = (y1 - y0) / len
      edges.push({
        i, len,
        a: new THREE.Vector3(x0, y0, 0).applyMatrix4(m),
        b: new THREE.Vector3(x1, y1, 0).applyMatrix4(m),
        dir: new THREE.Vector3(dx, dy, 0).transformDirection(m),
        outN: new THREE.Vector3(ccw ? dy : -dy, ccw ? -dx : dx, 0).transformDirection(m),
      })
    }
    info.set(p.id, { inN, o, edges })
  }
  for (const pb of panels) {
    const B = info.get(pb.id)
    if (!B) continue
    for (const pa of panels) {
      if (pa === pb || related(pa, pb)) continue
      const A = info.get(pa.id)
      if (!A) continue
      for (const eb of B.edges) {
        // A วางขวางปลาย B: ผิวใน A หันเข้าหาเนื้อ B (ผนังเอียงได้ เช่นข้างกล่องชาทรงสอบ) และปลาย B แตะระนาบผิวใน A
        // (วางบนขอบ) หรือผิวนอก A (ปลาย B ทะลุความหนา A ถึงผิวนอก เช่นผนังข้างที่ขอบแผงหลังติดปีกกาว)
        if (A.inN.dot(eb.outN) > -0.5) continue
        const lineDir = A.inN.clone().cross(B.inN)
        if (lineDir.length() < 0.5 || Math.abs(lineDir.normalize().dot(eb.dir)) < 0.999) continue
        const ebIn = [eb.a, eb.b].map((v) => v.clone().addScaledVector(B.inN, depth))
        const sA = (v: THREE.Vector3) => v.clone().sub(A.o).dot(A.inN)
        const touches = (pts: THREE.Vector3[]) =>
          pts.every((v) => Math.abs(sA(v) - depth) < tol) || pts.every((v) => Math.abs(sA(v)) < tol)
        if (!touches([eb.a, eb.b]) && !touches(ebIn)) continue
        // เส้นมุมนอก = ผิวนอก A ∩ ผิวนอก B, เส้นมุมใน = ผิวใน A ∩ ผิวใน B — ทุกผิวร่น/ยื่นไปจบที่เส้นของตัวเอง → ระนาบรอยต่อผ่านสองเส้นนี้
        const cA = A.o.dot(A.inN)
        const cB = B.o.dot(B.inN)
        const outerPt = planesPoint(A.inN, cA, B.inN, cB)
        const innerPt = planesPoint(A.inN, cA + depth, B.inN, cB + depth)
        const bOuter = eb.a.clone().sub(outerPt).dot(eb.outN)
        const bInner = ebIn[0].clone().sub(innerPt).dot(eb.outN)
        for (const ea of A.edges) {
          if (Math.abs(ea.dir.dot(eb.dir)) < 0.999 || ea.outN.dot(B.inN) > -0.5) continue
          // ขอบ A ต้องอยู่บนเส้นมุมนอกพอดี (ฝาคลุมถึงผิวนอก B)
          const aOuter = ea.a.clone().sub(outerPt).dot(ea.outN)
          if (Math.abs(aOuter) > tol || ea.b.clone().sub(outerPt).cross(lineDir).length() > tol) continue
          const aInner = ea.a.clone().addScaledVector(A.inN, depth).sub(innerPt).dot(ea.outN)
          const lim = 1.5 * depth + tol
          if (Math.abs(bOuter) > lim || Math.abs(bInner) > lim || Math.abs(aInner) > lim) continue
          // ช่วงที่ทับกันตามแนวขอบ — ต้องคลุมขอบ B เกือบทั้งเส้น (ไม่งั้นส่วนที่ยื่นขึ้นโผล่เป็นสันเหนือขอบ) และครึ่งหนึ่งของขอบ A
          const t = (v: THREE.Vector3) => v.clone().sub(eb.a).dot(eb.dir)
          const lo = Math.max(0, Math.min(t(ea.a), t(ea.b)))
          const hi = Math.min(eb.len, Math.max(t(ea.a), t(ea.b)))
          if (hi - lo < 0.9 * eb.len || hi - lo < 0.5 * ea.len) continue
          // วางบนขอบตั้งฉาก: ผิวนอก B ยื่น d, ผิวใน A ร่น d / ทะลุ: ผิวใน B ร่น d, ผิวใน A ร่น d
          if (Math.abs(bOuter) > tol) set(pb.id, eb.i, bOuter, 'outer')
          if (Math.abs(bInner) > tol) set(pb.id, eb.i, bInner, 'inner')
          if (Math.abs(aInner) > tol) set(pa.id, ea.i, aInner, 'inner')
        }
      }
    }
  }
  return out
}

/** ระยะร่นทั้งหมดของแผ่นหนา = รอยพับ (hingeInsets) + รอยต่อวางบนขอบ (restInsets) — ค่าที่ |มาก| กว่าชนะต่อขอบ */
export function slabInsets(panels: Panel[], depth: number): Map<string, SlabInsets> {
  const out = hingeInsets(panels, depth)
  for (const [id, r] of restInsets(panels, depth)) {
    let m = out.get(id)
    if (!m) out.set(id, (m = { inner: new Map(), outer: new Map() }))
    for (const face of ['inner', 'outer'] as const) {
      for (const [i, v] of r[face]) {
        const cur = m[face].get(i)
        if (cur === undefined || Math.abs(v) > Math.abs(cur)) m[face].set(i, v)
      }
    }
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
