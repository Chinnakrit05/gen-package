import * as THREE from 'three'
import { computeMatrices } from './fold'
import type { Dieline } from './types'

// ระยะกล้องของกล่องตามจังหวะพับ (U8 รายงาน ai-pilot รอบ 3): คลี่ = เห็นทั้งแผ่นตามเดิม พับเสร็จ = กล่องเต็มพื้นที่
// เดิมใช้ระยะของแผ่นคลี่ตลอด กล่องที่พับแล้วจึงดูเล็ก — ที่นี่คิดแค่ "ระยะ" ทิศกล้อง/มุมที่ผู้ใช้หมุนไม่เกี่ยว
export interface FoldPose {
  tilt: number
  spin?: number
  depth: number
}
type Vec = [number, number, number]

const STEPS = 40
export const BOX_MARGIN = 1.3 // เผื่อขอบรอบกล่องที่มุมเปิดเริ่มต้น
const DIM_REACH = 0.24 // เส้น+ป้ายบอกขนาดยื่นซ้าย/ล่าง เทียบด้านยาวสุด (DimBadge3D: เส้น 0.13 + หัวลูกศร/ป้าย)

/** จุดมุมของทุกแผงในฉาก (transform เดียวกับ FoldedModel ใน Viewer3D) */
export function scenePoints(dieline: Dieline, fold: number, pose: FoldPose): THREE.Vector3[] {
  const front = dieline.panels[0]
  const xs = front.outline.map((p) => p.x)
  const ys = front.outline.map((p) => p.y)
  const m = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(pose.tilt * fold, 0, (pose.spin ?? 0) * fold))
    .multiply(new THREE.Matrix4().makeScale(-1, 1, 1))
    .multiply(
      new THREE.Matrix4().makeTranslation(
        -(Math.min(...xs) + Math.max(...xs)) / 2,
        (Math.min(...ys) + Math.max(...ys)) / 2,
        -pose.depth / 2,
      ),
    )
  const matrices = computeMatrices(dieline.panels, fold)
  return dieline.panels.flatMap((p) => {
    const world = m.clone().multiply(matrices.get(p.id)!)
    return p.outline.map((pt) => new THREE.Vector3(pt.x, -pt.y, 0).applyMatrix4(world))
  })
}

/** ระยะจากจุดเล็ง (0,0,0) ที่จุดทั้งหมดอยู่ในกรอบภาพพอดีเมื่อมองจากทิศ `dir` แล้วเผื่อขอบ `margin` เท่า */
export function fitDistance(pts: readonly THREE.Vector3[], dir: Vec, tanV: number, aspect: number, margin: number): number {
  const u = new THREE.Vector3(...dir).normalize()
  const r = new THREE.Vector3(0, 1, 0).cross(u).normalize()
  const v = u.clone().cross(r)
  let dist = 0
  for (const p of pts)
    dist = Math.max(dist, p.dot(u) + (margin * Math.max(Math.abs(p.dot(v)), Math.abs(p.dot(r)) / aspect)) / tanV)
  return dist
}

/** กล่องพับเท่านั้น — นามบัตร/สติกเกอร์/แบนเนอร์/โปสเตอร์ไม่มีรอยพับ ใช้ระยะเดิม */
export const isFoldable = (dieline: Dieline): boolean => dieline.panels.some((p) => p.hingeA && p.hingeB)

/** กึ่งกลางของกล่องที่พับเสร็จ (จากจุดกึ่งกลางแผงแรก) — ฉากเลื่อนกลับ ×fold ให้กล่องที่ยื่นข้างเดียว (กล่องลิ้นชัก) อยู่กลางภาพ */
export function foldedCenter(dieline: Dieline, pose: FoldPose): THREE.Vector3 {
  if (!isFoldable(dieline)) return new THREE.Vector3()
  return new THREE.Box3().setFromPoints(scenePoints(dieline, 1, pose)).getCenter(new THREE.Vector3())
}

export interface FoldTrack {
  dists: number[] // ระยะกล้องที่ fold = i/STEPS (ไม่เพิ่มขึ้นตามการพับ)
  radius: number // รัศมีกล่องที่พับเสร็จ — ใช้ตัดสินว่าขนาดเปลี่ยนมากพอจะจัดกล้องใหม่
}

/** ระยะกล้องตลอดการพับ: `flat` = ระยะเดิมที่เห็นทั้งแผ่น → ใกล้เข้าจนกล่องเต็มพื้นที่ โดยไม่มีจังหวะไหนที่แผงล้นจอ */
export function foldTrack(
  dieline: Dieline,
  pose: FoldPose,
  view: { dir: Vec; tanV: number; aspect: number; flat: number; dims?: boolean },
): FoldTrack {
  const { dir, tanV, aspect } = view
  const center = foldedCenter(dieline, pose)
  const at = (f: number) => scenePoints(dieline, f, pose).map((p) => p.addScaledVector(center, -f))
  // ระยะเดิมคิดจากแผ่นที่มองตรง ๆ — มุมเฉียงขยายฝั่งใกล้กล้อง แผ่นกว้างบางแบบ (tuck-end, 0202) ขอบล่างเคยถูกตัด
  const flat = Math.max(view.flat, fitDistance(at(0), dir, tanV, aspect, 1.05))
  const done = at(1)
  const radius = Math.max(...done.map((p) => p.length()))
  // หมุนกล่องไปทางไหนก็ไม่ล้น: อย่างน้อยเท่าทรงกลมที่ครอบกล่อง
  let end = Math.max(fitDistance(done, dir, tanV, aspect, BOX_MARGIN), radius / Math.sin(Math.atan(tanV * Math.min(1, aspect))))
  if (view.dims) {
    const b = new THREE.Box3().setFromPoints(done)
    const s = b.getSize(new THREE.Vector3())
    const reach = Math.max(18, Math.max(s.x, s.y, s.z) * DIM_REACH)
    const left = dir[2] < 0 ? b.max.x + reach : b.min.x - reach // กล้องอยู่ฝั่ง −Z: ซ้ายของภาพคือ +x
    const marks = [b.min.z, b.max.z].flatMap((z) => [
      new THREE.Vector3(left, b.min.y, z), new THREE.Vector3(left, b.max.y, z),
      new THREE.Vector3(b.min.x, b.min.y - reach, z), new THREE.Vector3(b.max.x, b.min.y - reach, z),
    ])
    end = Math.max(end, fitDistance(marks, dir, tanV, aspect, 1.15))
  }
  end = Math.min(end, flat)
  const dists = new Array<number>(STEPS + 1)
  let need = end
  for (let i = STEPS; i >= 0; i--) {
    const f = i / STEPS
    if (i < STEPS) need = Math.max(need, Math.min(flat, fitDistance(at(f), dir, tanV, aspect, 1.05)))
    dists[i] = Math.max(need, flat + (end - flat) * f)
  }
  return { dists, radius }
}

export function trackDistance(track: FoldTrack, fold: number): number {
  const x = Math.min(1, Math.max(0, fold)) * STEPS
  const i = Math.min(STEPS - 1, Math.floor(x))
  return track.dists[i] + (track.dists[i + 1] - track.dists[i]) * (x - i)
}

/** แผงของชิ้นที่ใช้วัดขนาด: ชิ้นซ้ายสุดในฉากเมื่อกล่องมีหลายชิ้นที่ไม่ได้ต่อกัน (กล่องลิ้นชัก) ไม่งั้น = ทุกแผง */
export function measuredPiece(dieline: Dieline, pose: FoldPose): Set<string> {
  const parent = new Map(dieline.panels.map((p) => [p.id, p.parentId]))
  const rootOf = (id: string): string => {
    const up = parent.get(id)
    return up ? rootOf(up) : id
  }
  const pts = scenePoints(dieline, 1, pose)
  const left = new Map<string, number>()
  let k = 0
  for (const p of dieline.panels) {
    const root = rootOf(p.id)
    for (const _ of p.outline) left.set(root, Math.min(left.get(root) ?? Infinity, pts[k++].x))
  }
  const first = [...left].sort((a, b) => a[1] - b[1])[0][0]
  return new Set(dieline.panels.filter((p) => rootOf(p.id) === first).map((p) => p.id))
}
