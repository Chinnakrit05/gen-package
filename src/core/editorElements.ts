import { makePathEl, makeShapeEl, type RawAnchor } from './artwork'
import type { Dieline } from './types'

// Native paths keep these library shapes editable and supported by every existing export.
export function makeLibraryShape(dieline: Dieline, kind: 'heart' | 'cross' | 'arrow' | 'ribbon') {
  // กรอบจัตุรัสจาก makeShapeEl (หัวใจ/กากบาท/ลูกศรสมส่วน 1:1); ริบบิ้นเป็นแถบกว้าง 2.5:1 กึ่งกลางเดิม
  const sq = makeShapeEl(dieline, 'rect')
  const box = kind === 'ribbon'
    ? { x: sq.x + sq.w / 2 - sq.w * 0.75, y: sq.y + sq.h / 2 - sq.w * 0.3, w: sq.w * 1.5, h: sq.w * 0.6 }
    : sq
  if (kind === 'heart') {
    // ร่องบน/ปลายล่างเป็นมุมแหลม (อนุพันธ์ = 0) — ไม่ใส่แขนความยาวศูนย์ ไม่งั้นมือจับแขนซ้อนทับจุด
    const arm = (a: { x: number; y: number }, hx: number, hy: number) =>
      Math.hypot(hx - a.x, hy - a.y) > 1e-6 ? { x: box.x + hx * box.w, y: box.y + hy * box.h } : null
    const path = makePathEl(heartAnchors().map((a) => {
      const i = arm(a, a.ix, a.iy)
      const o = arm(a, a.ox, a.oy)
      return {
        x: box.x + a.x * box.w, y: box.y + a.y * box.h,
        ...(i ? { ix: i.x, iy: i.y } : {}),
        ...(o ? { ox: o.x, oy: o.y } : {}),
      }
    }), true)
    return path ? { ...path, fill: '#00a896', stroke: 'none', strokeW: 0 } : null
  }
  const points = LIBRARY_POLYGONS[kind]
  const path = makePathEl(points.map(([x, y]) => ({ x: box.x + x * box.w, y: box.y + y * box.h })) as RawAnchor[], true)
  return path ? { ...path, fill: '#00a896', stroke: 'none', strokeW: 0 } : null
}

// จุดของรูปทรงในกรอบหน่วย [0,1]² — ใช้ทั้งตอนสร้างชิ้นและไอคอนในคลังองค์ประกอบ (หน้าตาตรงกับชิ้นที่ได้)
export const LIBRARY_POLYGONS: Record<'cross' | 'arrow' | 'ribbon', [number, number][]> = {
  cross: [[.35, 0], [.65, 0], [.65, .35], [1, .35], [1, .65], [.65, .65], [.65, 1], [.35, 1], [.35, .65], [0, .65], [0, .35], [.35, .35]],
  arrow: [[.5, 0], [1, .5], [.68, .5], [.68, 1], [.32, 1], [.32, .5], [0, .5]],
  ribbon: [[0, .25], [.2, .25], [.2, .15], [.8, .15], [.8, .25], [1, .25], [.9, .5], [1, .75],
    [.8, .75], [.8, .85], [.2, .85], [.2, .75], [0, .75], [.1, .5]],
}

// หัวใจ = เส้นโค้งเบซิเยร์ 10 จุดบนเส้นโค้งหัวใจพาราเมตริก (x = 16 sin³a, y = 13cos a − 5cos 2a − 2cos 3a − cos 4a)
// แขนจับ = อนุพันธ์ × ช่วงพารามิเตอร์/3 (Hermite → เบซิเยร์) — คลาดจากเส้นจริง ≤ 0.7% ของขนาด
// เดิมเป็นเส้นตรง 64 ช่วง ขยายใหญ่แล้วเห็นเป็นเหลี่ยม (ผู้ใช้แจ้ง 7 ธ.ค. 2026); จุดที่ 52° = ยอดพู (บนสุด) ให้กรอบชิ้นพอดีเส้นโค้ง
const HEART_PARAMS = [0, 25, 52, 90, 135, 180, 225, 270, 308, 335]
export function heartAnchors() {
  const X = (a: number) => (16 * Math.sin(a) ** 3 + 16) / 32
  const Y = (a: number) => (13 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 30
  const dX = (a: number) => (48 * Math.sin(a) ** 2 * Math.cos(a)) / 32
  const dY = (a: number) => (13 * Math.sin(a) - 10 * Math.sin(2 * a) - 6 * Math.sin(3 * a) - 4 * Math.sin(4 * a)) / 30
  const as = HEART_PARAMS.map((d) => (d * Math.PI) / 180)
  const n = as.length
  const gap = (from: number, to: number) => (((to - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  return as.map((a, i) => {
    const hin = gap(as[(i - 1 + n) % n], a) / 3
    const hout = gap(a, as[(i + 1) % n]) / 3
    return {
      x: X(a), y: Y(a),
      ix: X(a) - dX(a) * hin, iy: Y(a) - dY(a) * hin,
      ox: X(a) + dX(a) * hout, oy: Y(a) + dY(a) * hout,
    }
  })
}
