// รวม/หักลบ/ซ้อนทับ/ตัดส่วนซ้อนรูปร่าง (Union / Difference / Intersection / Exclude) — pure
// แปลงรูปทรง/เส้นวาดเองแบบปิดเป็นเส้นรอบรูปพิกัดแผ่น (หมุน+พลิกแล้ว, โค้งแบ่งเป็นช่วงสั้น) → polygon-clipping
// → PathEl เดียว (เส้นรอบรูปแรก = anchors, ที่เหลือ = subpaths เติมแบบ evenodd ได้ทั้งรูและหลายเกาะ)
// ลำดับตามเลเยอร์: ชิ้นล่างสุดเป็นฐาน — หักลบ = ฐานลบด้วยชิ้นที่อยู่บน; ผลใช้สี/เส้น/ความทึบ/งานพิมพ์พิเศษของฐาน
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping'
import {
  edgedShapeRing, elCenter, hasEdge, isPolyShape, isRounded, newId, shapeVertices, traceRoundedShape,
  type Deco, type PathAnchor, type PathEl, type ShapeEl,
} from './artwork'

// exclude = xor: เก็บส่วนที่ไม่ซ้อน ตัดส่วนที่ซ้อนทับออก (ซ้อนคี่ชั้นยังเก็บ แบบ Figma) — ผู้ใช้ขอ 8 ธ.ค. 2026
export type ShapeBooleanOp = 'union' | 'difference' | 'intersection' | 'exclude'
export const SHAPE_BOOLEAN_OPS: ShapeBooleanOp[] = ['union', 'difference', 'intersection', 'exclude']

type Pt = [number, number]
const CURVE_STEPS = 16
const ELLIPSE_STEPS = 96

/** ชิ้นที่ใช้รวม/หักลบได้: รูปทรงที่มีพื้นที่ (ไม่ใช่เส้นตรง) และเส้นวาดเองแบบปิด */
export const isBooleanable = (d: Deco): d is ShapeEl | PathEl =>
  (d.type === 'shape' && d.shape !== 'line' && d.w > 0 && d.h > 0) || (d.type === 'path' && d.closed && d.anchors.length >= 3)

/** ตัวเลือกชุดนี้ใช้คำสั่งรวม/หักลบได้ไหม: ≥ 2 ชิ้น ทุกชิ้นเป็นรูปร่าง และไม่ล็อก */
export function canShapeBoolean(decos: Deco[], ids: string[]): boolean {
  const picked = decos.filter((d) => ids.includes(d.id))
  return picked.length >= 2 && picked.every((d) => isBooleanable(d) && !d.locked)
}

// ตัวรับคำสั่งวาด (แบบ canvas) ที่เก็บเป็นเส้นรอบรูป — โค้งเบซิเยร์แบ่งเป็นช่วงตรง
function ringSink() {
  const rings: Pt[][] = []
  let cur: Pt[] = []
  const last = (): Pt => cur[cur.length - 1] ?? [0, 0]
  return {
    rings,
    moveTo(x: number, y: number) { if (cur.length) rings.push(cur); cur = [[x, y]] },
    lineTo(x: number, y: number) { cur.push([x, y]) },
    bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
      const [sx, sy] = last()
      for (let i = 1; i <= CURVE_STEPS; i++) {
        const t = i / CURVE_STEPS, u = 1 - t
        cur.push([
          u * u * u * sx + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x,
          u * u * u * sy + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y,
        ])
      }
    },
    closePath() { if (cur.length) rings.push(cur); cur = [] },
    done() { if (cur.length) rings.push(cur); cur = []; return rings },
  }
}

// เส้นรอบรูปพิกัดท้องถิ่น (กึ่งกลางชิ้น = 0,0) ก่อนพลิก/หมุน
function localRings(d: ShapeEl | PathEl): Pt[][] {
  if (d.type === 'shape') {
    if (hasEdge(d)) return [edgedShapeRing(d).map((p): Pt => [p.x, p.y])]
    if (isRounded(d)) {
      const sink = ringSink()
      traceRoundedShape(sink, d)
      return sink.done()
    }
    if (isPolyShape(d.shape)) return [shapeVertices(d.shape, d.w, d.h, d.sides, d.flat).map((p): Pt => [p.x, p.y])]
    const hw = d.w / 2, hh = d.h / 2
    if (d.shape === 'ellipse') {
      return [Array.from({ length: ELLIPSE_STEPS }, (_, i): Pt => {
        const a = (i / ELLIPSE_STEPS) * Math.PI * 2
        return [hw * Math.cos(a), hh * Math.sin(a)]
      })]
    }
    return [[[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]]
  }
  const mx = (nx: number) => nx * d.w - d.w / 2
  const my = (ny: number) => ny * d.h - d.h / 2
  const sink = ringSink()
  for (const a of [d.anchors, ...(d.subpaths ?? [])]) {
    if (a.length < 2) continue
    sink.moveTo(mx(a[0].nx), my(a[0].ny))
    const seg = (i: number, j: number) => {
      const o = a[i].ox != null && a[i].oy != null ? [mx(a[i].ox!), my(a[i].oy!)] : null
      const n = a[j].ix != null && a[j].iy != null ? [mx(a[j].ix!), my(a[j].iy!)] : null
      const p: Pt = [mx(a[j].nx), my(a[j].ny)]
      if (o || n) {
        const [ox, oy] = o ?? [mx(a[i].nx), my(a[i].ny)]
        const [ix, iy] = n ?? p
        sink.bezierCurveTo(ox, oy, ix, iy, p[0], p[1])
      } else sink.lineTo(p[0], p[1])
    }
    for (let i = 1; i < a.length; i++) seg(i - 1, i)
    seg(a.length - 1, 0)
    sink.closePath()
  }
  return sink.done()
}

/** เส้นรอบรูปของชิ้นบนพิกัดแผ่น (พลิกรอบกึ่งกลางก่อน แล้วหมุนตามเข็ม — ลำดับเดียวกับ transform ของ SVG) */
export function decoRings(d: ShapeEl | PathEl): Pt[][] {
  const c = elCenter(d)
  const rad = (d.rot * Math.PI) / 180
  const cos = Math.cos(rad), sin = Math.sin(rad)
  const fx = d.flipX ? -1 : 1, fy = d.flipY ? -1 : 1
  return localRings(d)
    .map((ring) => ring.map(([x, y]): Pt => {
      const px = x * fx, py = y * fy
      return [c.x + px * cos - py * sin, c.y + px * sin + py * cos]
    }))
    .filter((ring) => ring.length >= 3)
}

// รูปของชิ้นเป็น MultiPolygon — หลายเส้นรอบรูป (path ที่มี subpaths) รวมแบบ evenodd ด้วย xor ให้ตรงกับที่วาด
// ปัดพิกัดเข้าตาราง SNAP มม. ก่อนคำนวณ — ผลที่เก็บเป็นสัดส่วนในกรอบคลาดได้เศษเล็กมาก นำมารวมซ้ำแล้วขอบที่ควรทับกันพอดี
// จะเหลื่อมเป็นวงบางจิ๋ว (เทสต์ "feeds back in")
const SNAP = 1e-3
const snap = (v: number) => Math.round(v / SNAP) * SNAP
function decoGeom(d: ShapeEl | PathEl): MultiPolygon {
  const rings = decoRings(d).map((r): Polygon => [r.map(([x, y]): Pt => [snap(x), snap(y)]) as Ring])
  if (rings.length <= 1) return rings
  return polygonClipping.xor(rings[0], ...rings.slice(1))
}

const ringArea = (r: Pt[]) => {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return a / 2
}

/** คำนวณผล: คืน PathEl ใหม่ (id ใหม่) หรือ null เมื่อไม่มีพื้นที่เหลือ/ชุดที่เลือกใช้ไม่ได้ */
export function shapeBoolean(decos: Deco[], ids: string[], op: ShapeBooleanOp): PathEl | null {
  const picked = decos.filter((d): d is ShapeEl | PathEl => ids.includes(d.id) && isBooleanable(d))
  if (picked.length < 2 || picked.length !== ids.length) return null
  const base = picked[0]
  const geoms = picked.map(decoGeom)
  const out = op === 'union' ? polygonClipping.union(geoms[0], ...geoms.slice(1))
    : op === 'difference' ? polygonClipping.difference(geoms[0], ...geoms.slice(1))
      : op === 'intersection' ? polygonClipping.intersection(geoms[0], ...geoms.slice(1))
        : polygonClipping.xor(geoms[0], ...geoms.slice(1))
  // ตัดจุดปิดซ้ำท้ายวง และวงเล็กจิ๋ว (เศษจากขอบที่แตะกันพอดี)
  const rings = out.flat().map((r) => r.slice(0, -1) as Pt[]).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) > 0.01)
  if (!rings.length) return null
  const xs = rings.flat().map((p) => p[0])
  const ys = rings.flat().map((p) => p[1])
  const x0 = Math.min(...xs), y0 = Math.min(...ys)
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  if (!(w > 0.05) || !(h > 0.05)) return null
  const r8 = (v: number) => Math.round(v * 1e8) / 1e8
  const norm = (r: Pt[]): PathAnchor[] => r.map(([x, y]) => ({ nx: r8((x - x0) / w), ny: r8((y - y0) / h) }))
  const [first, ...others] = rings
  const style = { fill: base.fill, stroke: base.stroke, strokeW: base.strokeW, ...(base.grad ? { grad: base.grad } : {}), ...(base.dash ? { dash: base.dash } : {}), ...(base.fx ? { fx: base.fx } : {}), ...(base.outline ? { outline: base.outline } : {}), ...(base.pattern ? { pattern: base.pattern } : {}) }
  return {
    id: newId(),
    type: 'path',
    anchors: norm(first),
    ...(others.length ? { subpaths: others.map(norm) } : {}),
    closed: true,
    x: x0,
    y: y0,
    w,
    h,
    rot: 0,
    ...style,
    ...(base.opacity !== undefined ? { opacity: base.opacity } : {}),
    ...(base.finish ? { finish: base.finish } : {}),
    ...(base.cutout ? { cutout: true } : {}), // ฐานเป็นรูเจาะ → ผลยังเป็นรูเจาะ
    ...(base.groupId ? { groupId: base.groupId } : {}),
  }
}

/** แทนชิ้นที่เลือกด้วยผลลัพธ์ ณ ตำแหน่งเลเยอร์ของฐาน (ชิ้นล่างสุด) — ไม่ได้ผล = คืน null (ไม่แตะงาน) */
export function applyShapeBoolean(decos: Deco[], ids: string[], op: ShapeBooleanOp): { decos: Deco[]; id: string } | null {
  const result = shapeBoolean(decos, ids, op)
  if (!result) return null
  const at = decos.findIndex((d) => ids.includes(d.id))
  const kept = decos.filter((d) => !ids.includes(d.id))
  const insertAt = decos.slice(0, at).filter((d) => !ids.includes(d.id)).length
  return { decos: [...kept.slice(0, insertAt), result, ...kept.slice(insertAt)], id: result.id }
}
