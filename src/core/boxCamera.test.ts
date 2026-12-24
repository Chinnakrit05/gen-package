import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { foldedCenter, foldTrack, isFoldable, scenePoints, trackDistance } from './boxCamera'
import { getMaterial } from './materials'
import { TEMPLATES } from './templates'

const tanV = Math.tan(Math.PI / 10)
const FLAT = 3000
const boxes = TEMPLATES.flatMap((t) => {
  const mat = getMaterial('corrugated-b')
  const dieline = t.generate(t.defaults, mat)
  return isFoldable(dieline) ? [{ id: t.id, dieline, pose: { tilt: t.tilt, spin: t.spin, depth: t.foldDepth(t.defaults, mat) } }] : []
})

// จุดบนจอ (−1..1) ผ่านกล้องจริงของ three
function project(p: THREE.Vector3, dir: THREE.Vector3, dist: number, aspect: number) {
  const cam = new THREE.PerspectiveCamera(36, aspect, 1, 8000)
  cam.position.copy(dir).normalize().multiplyScalar(dist)
  cam.lookAt(0, 0, 0)
  cam.updateMatrixWorld()
  return p.clone().project(cam)
}

describe('ระยะกล้องตามจังหวะพับ (U8 รายงาน ai-pilot รอบ 3)', () => {
  it('แผ่นแบน/นามบัตรไม่ใช้ระยะนี้', () => {
    expect(TEMPLATES.filter((t) => !isFoldable(t.generate(t.defaults, getMaterial('carton-300')))).map((t) => t.id).sort()).toEqual(['banner', 'card', 'poster', 'sticker'])
  })

  for (const side of [1, -1] as const) for (const aspect of [0.6, 1.1, 1.7])
    it(`ทุกกล่อง (ฝั่ง ${side} จอ ${aspect}): เข้าใกล้เรื่อย ๆ ไม่ล้นจอ และพับเสร็จเต็มพื้นที่`, () => {
      const dir: [number, number, number] = [0.5 * side, 0.42, side]
      for (const { id, dieline, pose } of boxes) {
        const track = foldTrack(dieline, pose, { dir, tanV, aspect, flat: FLAT })
        const c = foldedCenter(dieline, pose)
        expect(track.dists[0], id).toBeGreaterThanOrEqual(FLAT) // ไม่ใกล้กว่าระยะเดิมของแผ่น
        for (let i = 1; i < track.dists.length; i++) expect(track.dists[i], id).toBeLessThanOrEqual(track.dists[i - 1])
        for (const f of [0, 0.25, 0.5, 0.72, 0.9, 0.97, 1]) {
          const m = Math.max(...scenePoints(dieline, f, pose).map((p) => {
            const s = project(p.addScaledVector(c, -f), new THREE.Vector3(...dir), trackDistance(track, f), aspect)
            return Math.max(Math.abs(s.x), Math.abs(s.y))
          }))
          expect(m, `${id} ${f}`).toBeLessThan(1)
          if (f === 1) expect(m, id).toBeGreaterThan(0.5)
        }
        // หมุนดูรอบตัวแล้วไม่ล้น
        for (let a = 0; a < 6; a++) for (const y of [-1, 0, 1]) for (const p of scenePoints(dieline, 1, pose)) {
          const s = project(p.addScaledVector(c, -1), new THREE.Vector3(Math.cos(a), y, Math.sin(a)), trackDistance(track, 1), aspect)
          expect(Math.max(Math.abs(s.x), Math.abs(s.y)), id).toBeLessThanOrEqual(1 + 1e-6)
        }
      }
    })

  it('เปิดเส้นบอกขนาด = ถอยให้มีที่วางป้าย ไม่เกินระยะเดิม', () => {
    for (const { id, dieline, pose } of boxes) {
      const v = { dir: [0.5, 0.42, 1] as [number, number, number], tanV, aspect: 1.5, flat: 700 }
      const off = foldTrack(dieline, pose, v).dists.at(-1)!
      const track = foldTrack(dieline, pose, { ...v, dims: true })
      const on = track.dists.at(-1)!
      expect(on, id).toBeGreaterThanOrEqual(off)
      expect(on, id).toBeLessThanOrEqual(track.dists[0])
    }
  })
})
